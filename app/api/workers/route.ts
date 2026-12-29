import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const queryStr = searchParams.get("query") || "";
    const neighborhood = searchParams.get("neighborhood") || "";
    const category = searchParams.get("category") || "";
    const userLat = parseFloat(searchParams.get("lat") || "");
    const userLng = parseFloat(searchParams.get("lng") || "");
    const maxDist = parseFloat(searchParams.get("maxDistance") || "100");
    const minRating = parseFloat(searchParams.get("minRating") || "0");
    const availableOnly = searchParams.get("availableOnly") === "true" || searchParams.get("availableOnly") === "1";

    const hasCoords = !isNaN(userLat) && !isNaN(userLng);
    const params: (string | number | null)[] = [];
    
    let distanceSql = "NULL";
    if (hasCoords) {
      params.push(userLat, userLng);
      // Robust spherical distance calculation handling fallback Dire Dawa coordinates (9.5931, 41.8661)
      distanceSql = `(
        6371 * ACOS(
          GREATEST(-1.0, LEAST(1.0, 
            COS(RADIANS($1)) * COS(RADIANS(COALESCE(wp.latitude, 9.5931))) * COS(RADIANS(COALESCE(wp.longitude, 41.8661)) - RADIANS($2)) + 
            SIN(RADIANS($1)) * SIN(RADIANS(COALESCE(wp.latitude, 9.5931)))
          ))
        )
      )`;
    }

    let query = `
      WITH worker_ratings AS (
        SELECT 
          rated_id, 
          AVG(score) as avg_rating, 
          COUNT(id) as total_ratings 
        FROM ratings 
        WHERE COALESCE(is_hidden, false) = false
        GROUP BY rated_id
      )
      SELECT
        u.id,
        wp.full_name,
        wp.bio,
        wp.skills,
        wp.district,
        CASE WHEN u.id = $VIEWER_ID$ OR EXISTS (
          SELECT 1 FROM jobs location_job
          WHERE location_job.worker_id = u.id
            AND location_job.client_id = $VIEWER_ID$
            AND location_job.status IN ('accepted', 'active', 'in_progress', 'completion_requested', 'completed', 'payment_pending', 'paid', 'closed')
        ) THEN COALESCE(wp.latitude, 9.5931)
        ELSE ROUND(COALESCE(wp.latitude, 9.5931)::numeric, 2)::double precision END as latitude,
        CASE WHEN u.id = $VIEWER_ID$ OR EXISTS (
          SELECT 1 FROM jobs location_job
          WHERE location_job.worker_id = u.id
            AND location_job.client_id = $VIEWER_ID$
            AND location_job.status IN ('accepted', 'active', 'in_progress', 'completion_requested', 'completed', 'payment_pending', 'paid', 'closed')
        ) THEN COALESCE(wp.longitude, 41.8661)
        ELSE ROUND(COALESCE(wp.longitude, 41.8661)::numeric, 2)::double precision END as longitude,
        wp.hourly_rate,
        __WORKER_AVATAR_VISIBILITY__,
        wp.is_verified,
        COALESCE(wp.availability, 'available') as availability,
        CASE
          WHEN COALESCE(wr.total_ratings, 0) > 0 THEN wr.avg_rating
          WHEN EXISTS (SELECT 1 FROM worker_training_certificates wc WHERE wc.worker_user_id = u.id) THEN 5.0
          ELSE 3.5
        END as avg_rating,
        COALESCE(wr.total_ratings, 0) as total_ratings,
        EXISTS (SELECT 1 FROM worker_training_certificates wc WHERE wc.worker_user_id = u.id) as has_certificates,
        ${distanceSql} as distance
      FROM users u
      JOIN worker_profiles wp ON u.id = wp.user_id
      LEFT JOIN worker_ratings wr ON u.id = wr.rated_id
      WHERE u.role = 'worker'
        AND u.is_suspended = false
        AND wp.is_verified = true
        AND wp.verification_status = 'approved'
        AND wp.fayda_doc_url IS NOT NULL
        AND length(wp.fayda_doc_url) > 0
        AND wp.fin_last4 IS NOT NULL
        AND length(wp.fin_last4) = 4
        AND wp.fin_encrypted IS NOT NULL
        AND length(wp.fin_encrypted) > 0
    `;

    // Query filtering (Name, Skill, District/Kebele, or Bio)
    if (queryStr && queryStr.trim() !== "") {
      const normalized = queryStr.trim().toLowerCase();
      let skillStem = normalized;
      if (normalized.includes("electr") || normalized.includes("ኤሌክትሪ")) skillStem = "electr";
      else if (normalized.includes("plumb") || normalized.includes("ቧንቧ") || normalized.includes("ujummoo")) skillStem = "plumb";
      else if (normalized.includes("paint") || normalized.includes("ቀለም") || normalized.includes("halluu")) skillStem = "paint";
      else if (normalized.includes("carpent") || normalized.includes("wood") || normalized.includes("አናጺ")) skillStem = "carpent";
      else if (normalized.includes("finish") || normalized.includes("ማጠናቀቂያ") || normalized.includes("xumura")) skillStem = "finish";
      else if (normalized.includes("dish") || normalized.includes("satellite")) skillStem = "dish";

      const rawIdx = params.push(`%${normalized}%`);
      const stemIdx = params.push(`%${skillStem}%`);
      query += ` AND (
        LOWER(wp.full_name) LIKE $${rawIdx}
        OR LOWER(COALESCE(wp.district, '')) LIKE $${rawIdx}
        OR LOWER(COALESCE(wp.bio, '')) LIKE $${rawIdx}
        OR EXISTS (
          SELECT 1 FROM unnest(wp.skills) s 
          WHERE LOWER(s) LIKE $${rawIdx} OR LOWER(s) LIKE $${stemIdx}
        )
      )`;
    }

    // Kebele / Neighborhood filtering
    if (neighborhood && neighborhood.trim() !== "" && neighborhood.trim().toLowerCase() !== "all dire dawa") {
      params.push(`%${neighborhood.trim().toLowerCase()}%`);
      query += ` AND (
        LOWER(COALESCE(wp.district, '')) LIKE $${params.length}
        OR LOWER(COALESCE(wp.bio, '')) LIKE $${params.length}
      )`;
    }

    // Category filtering (Skill specific with flexible trade matching)
    if (category && category.trim() !== "" && category !== "All") {
      const cleanCat = category.toLowerCase().replace(/_/g, " ").trim();
      let term = cleanCat;
      if (cleanCat.includes("electr")) term = "electr";
      else if (cleanCat.includes("plumb")) term = "plumb";
      else if (cleanCat.includes("paint")) term = "paint";
      else if (cleanCat.includes("dish") || cleanCat.includes("satellite")) term = "dish";
      else if (cleanCat.includes("finish")) term = "finish";

      params.push(`%${term}%`);
      query += ` AND EXISTS (
        SELECT 1 FROM unnest(wp.skills) s 
        WHERE LOWER(s) LIKE $${params.length}
      )`;
    }

    // Distance filtering: only apply distance threshold if distance filter is explicitly < 50
    if (hasCoords && maxDist < 50) {
      params.push(maxDist);
      query += ` AND ${distanceSql} <= $${params.length}`;
    }

    // Rating filter
    if (!isNaN(minRating) && minRating > 0) {
      params.push(minRating);
      query += ` AND COALESCE(
        wr.avg_rating,
        CASE WHEN EXISTS (SELECT 1 FROM worker_training_certificates wc WHERE wc.worker_user_id = u.id) THEN 5.0 ELSE 3.5 END
      ) >= $${params.length}`;
    }

    if (availableOnly) {
      query += ` AND COALESCE(wp.availability, 'available') <> 'offline'`;
    }

    const viewerIdParam = params.push(session?.user?.id ?? null);
    query = query.replaceAll("$VIEWER_ID$", `$${viewerIdParam}`);
    query = query.replace(
      "__WORKER_AVATAR_VISIBILITY__",
      `CASE WHEN u.id = $${viewerIdParam} OR EXISTS (
        SELECT 1 FROM jobs accepted_job
        WHERE accepted_job.worker_id = u.id
          AND accepted_job.client_id = $${viewerIdParam}
          AND accepted_job.status IN ('accepted', 'active', 'in_progress', 'completion_requested', 'completed', 'payment_pending', 'paid', 'closed')
      ) THEN wp.avatar_url ELSE NULL END AS avatar_url`,
    );

    // Sorting: online artisans first, then distance/rating
    const availabilityRank = `CASE WHEN COALESCE(wp.availability, 'available') = 'offline' THEN 1 ELSE 0 END ASC`;
    if (hasCoords) {
      query += ` ORDER BY ${availabilityRank}, distance ASC NULLS LAST, avg_rating DESC LIMIT 50`;
    } else {
      query += ` ORDER BY ${availabilityRank}, avg_rating DESC LIMIT 50`;
    }

    const workers = typeof sql.query === "function" 
      ? await sql.query(query, params) 
      : await sql(query, params);

    return NextResponse.json({ workers }, { headers: { "Cache-Control": "no-store" } });
  } catch (error: any) {
    console.error("[WORKERS_GET_CRITICAL_ERROR]", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Unable to load workers." }, { status: 500 });
  }
}
