export type ChatMediaKind = "image" | "video" | "audio" | "file";

export function inferMediaKindFromFile(file: File): ChatMediaKind {
  const mime = (file.type || "").toLowerCase();
  const name = (file.name || "").toLowerCase();
  if (mime.startsWith("video/") || name.endsWith(".mp4") || name.endsWith(".mov") || name.endsWith(".webm")) {
    return "video";
  }
  if (mime.startsWith("audio/") || name.endsWith(".mp3") || name.endsWith(".wav") || name.endsWith(".ogg")) {
    return "audio";
  }
  if (mime === "application/pdf" || name.endsWith(".pdf")) {
    return "file";
  }
  if (mime.startsWith("image/") || /\.(png|jpe?g|webp|gif|heic)$/.test(name)) {
    return "image";
  }
  return "file";
}

export async function uploadPrivateAttachment(
  file: File,
  fallbackErrorMessage = "Failed to upload attachment."
): Promise<{ url: string; mediaType: ChatMediaKind }> {
  const mediaType = inferMediaKindFromFile(file);
  const signRes = await fetch("/api/private-upload/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mimeType: file.type,
      fileSize: file.size,
      fileName: file.name,
    }),
  });

  if (signRes.ok) {
    try {
      const signed = await signRes.json();
      const cloudForm = new FormData();
      cloudForm.append("file", file);
      for (const [key, value] of Object.entries(signed.params as Record<string, string | number>)) {
        cloudForm.append(key, String(value));
      }
      cloudForm.append("api_key", signed.apiKey);
      cloudForm.append("signature", signed.signature);

      const directRes = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloudName)}/${signed.resourceType}/upload`,
        { method: "POST", body: cloudForm }
      );
      if (directRes.ok) {
        const uploaded = await directRes.json();
        if (typeof uploaded.secure_url === "string" && uploaded.secure_url) {
          return { url: uploaded.secure_url, mediaType };
        }
      }
    } catch {
      // Fall back to server proxy upload below
    }
  } else if (signRes.status === 400 || signRes.status === 401 || signRes.status === 403) {
    const errData = await signRes.json().catch(() => null);
    throw new Error(errData?.error || fallbackErrorMessage);
  }

  const fd = new FormData();
  fd.append("file", file);
  const uploadRes = await fetch("/api/private-upload", { method: "POST", body: fd });
  const uploadData = await uploadRes.json().catch(() => null);
  if (!uploadRes.ok || !uploadData?.url) {
    throw new Error(uploadData?.error || fallbackErrorMessage);
  }
  return { url: uploadData.url as string, mediaType };
}
