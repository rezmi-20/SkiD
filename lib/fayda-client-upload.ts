const ALLOWED_FAYDA_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
]);

function readFileAsDataUrl(blob: Blob, errorMessage: string) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(errorMessage));
    reader.readAsDataURL(blob);
  });
}

function loadImage(url: string, errorMessage: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(errorMessage));
    img.src = url;
  });
}

/**
 * Validates and normalizes a client Fayda document (PNG/JPG/WEBP/PDF) before
 * submission so phone photos stay well under request limits and match MIME bytes.
 */
export async function prepareFaydaDocumentUpload(
  file: File,
): Promise<{ ok: true; dataUrl: string; fileName: string } | { ok: false; error: string }> {
  const mime = (file.type || "").toLowerCase();
  if (!ALLOWED_FAYDA_TYPES.has(mime)) {
    return { ok: false, error: "Unsupported Fayda document format. Upload PNG, JPG, WEBP, or PDF." };
  }
  if (file.size === 0) {
    return { ok: false, error: "Selected Fayda document file is empty." };
  }

  if (mime === "application/pdf") {
    if (file.size > 3 * 1024 * 1024) {
      return { ok: false, error: "PDF documents must be 3 MB or smaller." };
    }
    try {
      const dataUrl = await readFileAsDataUrl(file, "Failed to read the selected PDF file.");
      return { ok: true, dataUrl, fileName: file.name };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Failed to read file." };
    }
  }

  if (file.size > 10 * 1024 * 1024) {
    return { ok: false, error: "Fayda image must be 10 MB or smaller." };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl, "Could not decode the selected Fayda image.");
    const maxSide = 1400;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not prepare Fayda image.");
    }
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82),
    );
    if (!blob || blob.size > 2.5 * 1024 * 1024) {
      return { ok: false, error: "Choose a smaller Fayda image (under 2.5 MB)." };
    }
    const dataUrl = await readFileAsDataUrl(blob, "Failed to process the Fayda image.");
    return { ok: true, dataUrl, fileName: file.name };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to read Fayda image." };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
