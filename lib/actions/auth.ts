"use server";

import { sql } from "@/lib/db";

const MAX_ATTEMPTS = 5;
const MAX_PUBLIC_IP_ATTEMPTS = 25;

function normalizeIp(ipAddress: string) {
  const trimmed = (ipAddress || "").trim();
  return trimmed.startsWith("::ffff:") ? trimmed.slice(7) : trimmed;
}

export async function checkLoginAttempts(email: string, ipAddress: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanIp = normalizeIp(ipAddress);
  const isLoopback =
    !cleanIp ||
    cleanIp === "127.0.0.1" ||
    cleanIp === "::1" ||
    cleanIp === "localhost" ||
    cleanIp.startsWith("10.") ||
    cleanIp.startsWith("192.168.");

  const emailRows = await sql`
    SELECT COUNT(*)::int as count
    FROM audit_logs
    WHERE action = 'login_failed'
      AND lower(details->>'email') = ${normalizedEmail}
      AND created_at > NOW() - INTERVAL '15 minutes'
  `;
  if (Number(emailRows[0]?.count || 0) >= MAX_ATTEMPTS) {
    return true;
  }

  if (isLoopback) {
    return false;
  }

  const ipRows = await sql`
    SELECT COUNT(*)::int as count
    FROM audit_logs
    WHERE action = 'login_failed'
      AND ip_address = ${cleanIp}
      AND created_at > NOW() - INTERVAL '15 minutes'
  `;
  return Number(ipRows[0]?.count || 0) >= MAX_PUBLIC_IP_ATTEMPTS;
}

export async function logLoginAttempt(email: string, success: boolean, ipAddress: string, userAgent: string) {
  try {
    const action = success ? 'login_success' : 'login_failed';
    const details = JSON.stringify({ email: email.trim().toLowerCase() });
    await sql`
      INSERT INTO audit_logs (action, details, ip_address, user_agent, created_at)
      VALUES (${action}, ${details}::json, ${ipAddress}, ${userAgent}, NOW())
    `;
  } catch (error) {
    console.error("[LOG_LOGIN_ATTEMPT_ERROR]", error);
  }
}
