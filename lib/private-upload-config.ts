import crypto from "node:crypto";

export const PRIVATE_UPLOAD_MAX_SIZE_BY_MIME: Record<string, number> = {
  "image/png": 10 * 1024 * 1024,
  "image/jpeg": 10 * 1024 * 1024,
  "image/webp": 10 * 1024 * 1024,
  "image/gif": 10 * 1024 * 1024,
  "application/pdf": 20 * 1024 * 1024,
  "video/mp4": 35 * 1024 * 1024,
  "video/webm": 35 * 1024 * 1024,
  "video/quicktime": 35 * 1024 * 1024,
  "video/ogg": 35 * 1024 * 1024,
  "audio/webm": 25 * 1024 * 1024,
  "audio/ogg": 25 * 1024 * 1024,
  "audio/wav": 25 * 1024 * 1024,
  "audio/mpeg": 25 * 1024 * 1024,
  "audio/mp4": 25 * 1024 * 1024,
};

export const PRIVATE_UPLOAD_RAW_EXTENSION: Record<string, string> = {
  "application/pdf": ".pdf",
  "audio/webm": ".webm",
  "audio/ogg": ".ogg",
  "audio/wav": ".wav",
  "audio/mpeg": ".mp3",
  "audio/mp4": ".m4a",
};

const EXTENSION_MIME_FALLBACK: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".mov": "video/quicktime",
  ".qt": "video/quicktime",
  ".webm": "video/webm",
  ".ogv": "video/ogg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
};

export function normalizePrivateUploadMimeType(rawMime?: string | null, fileName?: string | null): string {
  const base = String(rawMime || "").split(";")[0].trim().toLowerCase();
  if (base === "image/jpg" || base === "image/pjpeg") return "image/jpeg";
  if (base === "video/x-m4v") return "video/mp4";
  if (base === "audio/x-wav") return "audio/wav";
  if (base === "audio/x-m4a") return "audio/mp4";
  if (base && PRIVATE_UPLOAD_MAX_SIZE_BY_MIME[base]) return base;

  const lowerName = String(fileName || "").trim().toLowerCase();
  const dotIdx = lowerName.lastIndexOf(".");
  if (dotIdx !== -1) {
    const ext = lowerName.slice(dotIdx);
    if (EXTENSION_MIME_FALLBACK[ext]) {
      return EXTENSION_MIME_FALLBACK[ext];
    }
  }
  return base;
}

export function getPrivateCloudinaryResourceType(mimeType: string): "image" | "video" | "raw" {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/") || mimeType.startsWith("audio/")) return "video";
  return "raw";
}

export function signCloudinaryUploadParams(params: Record<string, string | number>, apiSecret: string): string {
  const payload = Object.entries(params)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  return crypto.createHash("sha1").update(`${payload}${apiSecret}`).digest("hex");
}

export function createPrivateCloudinaryUploadSignature(mimeType: string, apiSecret: string) {
  const timestamp = Math.floor(Date.now() / 1000);
  const resourceType = getPrivateCloudinaryResourceType(mimeType);
  const extension = PRIVATE_UPLOAD_RAW_EXTENSION[mimeType] || "";
  const params: Record<string, string | number> = {
    folder: "direskill/private",
    public_id: `${crypto.randomUUID()}${extension}`,
    timestamp,
    type: "authenticated",
  };
  const signature = signCloudinaryUploadParams(params, apiSecret);
  return { params, signature, resourceType };
}
