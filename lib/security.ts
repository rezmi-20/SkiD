const DEFAULT_TRUSTED_UPLOAD_HOSTS = ["res.cloudinary.com"];
const DATA_IMAGE_PREFIX = /^data:image\/(png|jpeg|jpg|webp);base64,/i;
const MAX_DATA_IMAGE_LENGTH = 7 * 1024 * 1024;

function trustedUploadHosts() {
  return (process.env.TRUSTED_UPLOAD_HOSTS || DEFAULT_TRUSTED_UPLOAD_HOSTS.join(","))
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
}

export function isTrustedUploadReference(
  value: unknown,
  options: { allowDataImage?: boolean } = {},
) {
  if (typeof value !== "string") return false;
  const text = value.trim();
  if (!text) return false;

  // Allow local uploaded files served via /uploads/... only as a plain,
  // normalised path: no traversal, backslashes, or encoded separators.
  if (text.startsWith("/uploads/")) {
    const rest = text.slice("/uploads/".length);
    return (
      rest.length > 0 &&
      !rest.includes("..") &&
      !rest.includes("\\") &&
      !/%2e|%2f|%5c/i.test(rest) &&
      /^[A-Za-z0-9._/-]+$/.test(rest)
    );
  }

  if (options.allowDataImage && DATA_IMAGE_PREFIX.test(text)) {
    return text.length <= MAX_DATA_IMAGE_LENGTH;
  }

  try {
    const url = new URL(text);
    // Allow localhost only outside production
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
      return process.env.NODE_ENV !== "production" && url.pathname.startsWith("/uploads/");
    }
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return trustedUploadHosts().some((trustedHost) => host === trustedHost || host.endsWith(`.${trustedHost}`));
  } catch {
    return false;
  }
}

export function areTrustedUploadReferences(values: unknown) {
  if (!Array.isArray(values)) return false;
  return values.every((value) => isTrustedUploadReference(value));
}
