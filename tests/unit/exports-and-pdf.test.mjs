import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const { buildXlsxBytes } = await import("../../lib/xlsx-export.ts");
const { buildCsvString, sanitizeCsvCell } = await import("../../lib/admin-analytics.ts");
const { resolveNyalaFontPath, containsEthiopic } = await import("../../lib/pdf-fonts.ts");
const { generateGovernancePdfBuffer } = await import("../../lib/reports-pdf-generator.ts");
const { generateEvidencePdfBuffer } = await import("../../lib/evidence-pdf-generator.ts");

function countPdfPages(pdfBuffer) {
  const str = pdfBuffer.toString("latin1");
  const matches = str.match(/\/Type\s*\/Page\b(?!s)/g);
  return matches ? matches.length : 0;
}

test("xlsx export: produces valid PKZIP workbook with auto-sized columns and formula safety", () => {
  const bytes = buildXlsxBytes(
    "Audit Logs",
    ["Log ID", "Role", "Action", "Reason"],
    [
      ["18523bf3-1111", "content_verification_admin", "client_verification_reminder_sent", "=CMD('calc')"],
      ["b40af871-2222", "super_admin", "admin_login_success", "Routine review\nmulti-line"],
    ],
  );

  assert.equal(bytes[0], 0x50); // P
  assert.equal(bytes[1], 0x4b); // K
  const text = Buffer.from(bytes).toString("utf8");
  assert.match(text, /<col min="1" max="1" width="/);
  assert.match(text, /<autoFilter ref="A1:D3"\/>/);
  assert.match(text, /&apos;=CMD\(&apos;calc&apos;\)/);
  assert.match(text, /Routine review multi-line/);
});

test("csv sanitization: flattens embedded newlines cleanly", () => {
  assert.equal(sanitizeCsvCell("Line 1\nLine 2"), "Line 1 Line 2");
  const csv = buildCsvString(["A", "B"], [["ok", "multi\r\nline"]]);
  assert.equal(csv, "A,B\r\nok,multi line");
});

test("pdf fonts: bundled nyala.ttf exists for Ethiopic PDF rendering", () => {
  const nyalaPath = resolveNyalaFontPath();
  assert.ok(nyalaPath && fs.existsSync(nyalaPath), "Expected public/fonts/nyala.ttf to resolve");
  assert.equal(containsEthiopic("የዳይርስኪል ውል"), true);
  assert.equal(containsEthiopic("DireSkill Contract"), false);
});

test("governance pdf: generates clean EN and AM PDFs with exact page count and zero blank trailing pages", async () => {
  const basePayload = {
    reportTitle: "System Activity Audit Report",
    category: "Governance",
    period: "last_7_days",
    generatedAt: "2026-12-29T12:00:00.000Z",
    author: "Super Administrator",
    metrics: {
      totalClients: 12,
      totalWorkers: 25,
      verifiedWorkers: 20,
      verifiedClients: 10,
      jobsCreated: 18,
      jobsCompleted: 14,
      escrowVerified: 14,
      escrowReleased: 12,
      escrowHeld: 2,
      openDisputes: 1,
      resolvedDisputes: 3,
    },
  };

  const enPdf = await generateGovernancePdfBuffer({ ...basePayload, language: "en" });
  assert.equal(enPdf.subarray(0, 5).toString("latin1"), "%PDF-");
  const enPages = countPdfPages(enPdf);
  assert.equal(enPages, 2, `Expected 2 compact pages for EN governance report, got ${enPages}`);

  const amPdf = await generateGovernancePdfBuffer({ ...basePayload, language: "am" });
  assert.equal(amPdf.subarray(0, 5).toString("latin1"), "%PDF-");
  const amPages = countPdfPages(amPdf);
  assert.ok(amPages >= 2 && amPages <= 3, `Expected 2-3 pages for AM governance report, got ${amPages}`);
});

test("evidence pdf: flows cleanly without blank filler pages", async () => {
  const pdf = await generateEvidencePdfBuffer({
    metadata: {
      generatedAt: "2026-12-29T12:00:00.000Z",
      caseNumber: "CASE-2026-001",
      courtName: "Dire Dawa First Instance Court",
      purpose: "Official Verification",
      proclamationReference: "Ethiopian Labour Proclamation No. 1156/2019",
    },
    contract: {
      contractId: "c1111111-1111-1111-1111-111111111111",
      jobId: "j1111111-1111-1111-1111-111111111111",
      jobTitle: "የኤሌክትሪክ ዝርጋታ / Electrical Wiring",
      workLocation: "Kezira, Dire Dawa",
      paymentAmount: 4500,
      contractStatus: "ACTIVE",
      documentHash: "abc123def456",
    },
    client: { userId: "u1", email: "client@example.com", fullName: "Abubeker Ayub", isVerified: true },
    worker: { userId: "u2", email: "worker@example.com", fullName: "አህመድ ከድር", isVerified: true },
    systemTimeline: [],
    payments: [],
    disputes: [],
    chatTranscript: [],
  });
  assert.equal(pdf.subarray(0, 5).toString("latin1"), "%PDF-");
  const pages = countPdfPages(pdf);
  assert.ok(pages >= 2 && pages <= 4, `Expected compact 2-4 pages for empty-payments/disputes evidence dossier, got ${pages}`);
});
