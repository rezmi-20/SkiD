import fs from "node:fs";
import path from "node:path";

const ETHIOPIC_REGEX = /[\u1200-\u137F\u1380-\u139F\u2D80-\u2DDF]/;

let cachedNyalaPath: string | null | undefined;

export function resolveNyalaFontPath(): string | null {
  if (cachedNyalaPath !== undefined) return cachedNyalaPath;

  const candidates = [
    path.join(process.cwd(), "public", "fonts", "nyala.ttf"),
    ...(process.platform === "win32"
      ? [path.join(process.env.WINDIR || "C:\\Windows", "Fonts", "nyala.ttf")]
      : []),
  ];

  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate)) {
        cachedNyalaPath = candidate;
        return cachedNyalaPath;
      }
    } catch {
      // Ignore inaccessible candidate
    }
  }

  cachedNyalaPath = null;
  return null;
}

export function registerEthiopicFont(doc: PDFKit.PDFDocument): boolean {
  const fontPath = resolveNyalaFontPath();
  if (!fontPath) return false;
  try {
    doc.registerFont("Nyala", fontPath);
    return true;
  } catch (err) {
    console.warn("[PDF_FONT_REGISTER_WARN]", err);
    return false;
  }
}

export function containsEthiopic(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  return ETHIOPIC_REGEX.test(String(value));
}

export function pickPdfFont(options: {
  hasNyala: boolean;
  preferNyala?: boolean;
  bold?: boolean;
  text?: unknown;
}): string {
  const needsEthiopic = Boolean(options.preferNyala || containsEthiopic(options.text));
  if (needsEthiopic && options.hasNyala) {
    return "Nyala";
  }
  return options.bold ? "Helvetica-Bold" : "Helvetica";
}
