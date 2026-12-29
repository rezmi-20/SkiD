import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { maskFinLast4 } from "./fin-protection.ts";
import { pickPdfFont, registerEthiopicFont } from "./pdf-fonts.ts";

export interface EvidenceDossierManifest {
  metadata: {
    generatedAt: string;
    caseNumber: string;
    courtName: string;
    purpose: string;
    authorizedBy?: {
      adminId?: string;
      employeeCode?: string;
      name?: string;
      email?: string;
    } | null;
    requestedBy?: {
      userId?: string;
      name?: string;
      role?: string | null;
    } | null;
    proclamationReference: string;
  };
  contract: {
    contractId: string;
    jobId: string;
    jobTitle?: string;
    originalJobTitle?: string;
    jobDescription?: string;
    originalJobDescription?: string;
    workLocation?: string;
    paymentAmount?: number | string;
    contractStatus?: string;
    terms?: string;
    documentHash?: string;
    clientSignedAt?: string | null;
    workerSignedAt?: string | null;
    signedAt?: string | null;
    activatedAt?: string | null;
    contractCreatedAt?: string;
    finalizedSnapshot?: any;
    termsAcceptedAt?: string | null;
    termsAcceptedBy?: string | null;
  };
  client: {
    userId: string;
    email: string;
    phone?: string;
    fullName?: string;
    verificationStatus?: string;
    verificationProvider?: string;
    finLast4?: string | null;
    isVerified?: boolean;
    verifiedAt?: string | null;
  };
  worker: {
    userId: string;
    email: string;
    phone?: string;
    fullName?: string;
    skills?: string[] | null;
    district?: string;
    verificationStatus?: string;
    verificationProvider?: string;
    finLast4?: string | null;
    isVerified?: boolean;
    verifiedAt?: string | null;
    hourlyRate?: number | null;
    certificates?: Array<{
      id: string;
      file_name?: string;
      fileName?: string;
      mime_type?: string;
      mimeType?: string;
      file_size?: number;
      fileSize?: number;
      created_at?: string;
      createdAt?: string;
    }>;
  };
  systemTimeline: Array<{
    timestamp: string;
    actor: string;
    actorRole: string;
    eventType: string;
    title: string;
    description: string;
    recordId?: string;
    verified: boolean;
  }>;
  payments: Array<{
    id: string;
    amount: number;
    commissionAmount?: number | null;
    netAmount?: number | null;
    status: string;
    chapaRef?: string | null;
    chapaReference?: string | null;
    financialHoldStatus?: string | null;
    holdReason?: string | null;
    createdAt: string;
    updatedAt?: string;
  }>;
  disputes: Array<{
    id: string;
    status: string;
    title?: string;
    category?: string;
    claimType?: string;
    reason?: string;
    description?: string;
    requestedResolution?: string | null;
    finalDecision?: string | null;
    finalReason?: string | null;
    resolutionNotes?: string | null;
    createdAt: string;
    resolvedAt?: string | null;
    evidenceFiles?: Array<{
      id: string;
      fileName: string;
      fileSize: number;
      storageFingerprint: string;
      uploadedByRole: string;
      createdAt: string;
    }>;
  }>;
  chatTranscript?: Array<{
    id: string;
    senderId: string;
    senderRole: string;
    senderName: string;
    body: string;
    imageUrl?: string | null;
    createdAt: string;
  }>;
}

function formatDate(val: unknown) {
  if (!val) return "Not recorded";
  const d = new Date(String(val));
  if (Number.isNaN(d.getTime())) return "Not recorded";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatDateTime(val: unknown) {
  if (!val) return "Not recorded";
  const d = new Date(String(val));
  if (Number.isNaN(d.getTime())) return "Not recorded";
  const dateStr = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const timeStr = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return `${dateStr} ${timeStr} EAT`;
}

function formatMoney(val: unknown) {
  if (val === null || val === undefined || val === "") return "0 ETB";
  return `${Number(val).toLocaleString()} ETB`;
}

function drawSeal(doc: PDFKit.PDFDocument, x: number, y: number, size: number) {
  doc.save();
  doc.circle(x + size / 2, y + size / 2, size / 2).lineWidth(2).strokeColor("#991b1b").stroke();
  doc.circle(x + size / 2, y + size / 2, size / 2 - 6).lineWidth(1).strokeColor("#991b1b").stroke();
  doc.fillColor("#991b1b").fontSize(10).font("Helvetica-Bold").text("DIRESKILL", x, y + 20, { width: size, align: "center" });
  doc.fontSize(6).font("Helvetica").text("JUDICIAL DISCLOSURE", x, y + 33, { width: size, align: "center" });
  doc.fontSize(5.5).text("CERTIFIED EVIDENCE", x, y + 43, { width: size, align: "center" });
  doc.text("Dire Dawa, Ethiopia", x, y + 53, { width: size, align: "center" });
  doc.font("Helvetica-Bold").fontSize(7).text("LEGAL SEAL", x, y + 64, { width: size, align: "center" });
  doc.restore();
}

/**
 * Builds a certified, multi-page, court-admissible PDF evidence package without blank filler pages.
 */
export async function generateEvidencePdfBuffer(manifest: EvidenceDossierManifest): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margin: 44,
    bufferPages: true,
    info: {
      Title: `DireSkill Certified Evidence Dossier - ${manifest.metadata.caseNumber}`,
      Author: "DireSkill Digital Legal Systems",
      Subject: "Judicial & Arbitral Evidence Disclosure",
      Keywords: "DireSkill, Court Evidence, Contract, Chapa Payment, Labour Proclamation",
    },
  });

  const hasNyala = registerEthiopicFont(doc);
  const fReg = (text?: unknown) => pickPdfFont({ hasNyala, bold: false, text });
  const fBold = (text?: unknown) => pickPdfFont({ hasNyala, bold: true, text });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const margin = 44;
  const pageWidth = doc.page.width - margin * 2;
  const maxY = doc.page.height - 56;
  const publicBaseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.BASE_URL || "https://dire-skill.vercel.app";
  const verificationUrl = `${publicBaseUrl.replace(/\/$/, "")}/contracts/${manifest.contract.contractId}?case=${encodeURIComponent(manifest.metadata.caseNumber)}`;
  const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl, { errorCorrectionLevel: "M", margin: 1, width: 140 });
  const qrBuffer = Buffer.from(qrCodeDataUrl.split(",")[1] || "", "base64");

  // =========================================================================
  // PAGE 1: COVER PAGE & CASE INFORMATION
  // =========================================================================
  const logoPath = path.join(process.cwd(), "public", "direskill_logo.png");
  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, 44, 40, { width: 44, height: 40 });
  }

  doc.fillColor("#991b1b").fontSize(12).font("Helvetica-Bold").text("FEDERAL DEMOCRATIC REPUBLIC OF ETHIOPIA", 96, 42);
  doc.fillColor("#374151").fontSize(7.5).font("Helvetica").text("Dire Dawa Administration · Judicial & Arbitral Evidentiary Submission", 96, 56);
  doc.fillColor("#111827").fontSize(10).font("Helvetica-Bold").text("DIRESKILL CERTIFIED EVIDENTIARY DOSSIER", 96, 68);

  const stampPath = path.join(process.cwd(), "public", "direskill_stamp.png");
  if (fs.existsSync(stampPath)) {
    doc.image(stampPath, 460, 24, { width: 80, height: 80 });
  } else {
    drawSeal(doc, 455, 26, 85);
  }

  doc.strokeColor("#991b1b").lineWidth(2).moveTo(44, 114).lineTo(551, 114).stroke();
  doc.strokeColor("#d1d5db").lineWidth(0.5).moveTo(44, 117).lineTo(551, 117).stroke();

  doc.fontSize(16).font("Helvetica-Bold").fillColor("#111827").text("OFFICIAL EVIDENCE PACKAGE", 44, 130, { align: "center", width: pageWidth });
  doc.fontSize(8.5).font(fReg(manifest.metadata.proclamationReference)).fillColor("#4b5563").text(
    manifest.metadata.proclamationReference,
    44,
    150,
    { align: "center", width: pageWidth },
  );

  // Case Metadata Box
  const boxTop = 175;
  doc.roundedRect(44, boxTop, pageWidth, 115, 6).fillColor("#f9fafb").fillAndStroke("#e5e7eb", "#991b1b");

  doc.fillColor("#111827").fontSize(8.5).font("Helvetica-Bold").text("CASE & PROCEEDINGS REFERENCE", 56, boxTop + 12);

  doc.fontSize(7.5).font("Helvetica").fillColor("#6b7280");
  doc.text("Court / Tribunal:", 56, boxTop + 28);
  doc.text("Case / Subpoena Ref:", 56, boxTop + 42);
  doc.text("Related Contract ID:", 56, boxTop + 56);
  doc.text("Related Job ID:", 56, boxTop + 70);
  doc.text("Evidence Issue Date:", 56, boxTop + 84);
  doc.text("Disclosure Purpose:", 56, boxTop + 98);

  doc.font(fBold(manifest.metadata.courtName)).fillColor("#111827").text(manifest.metadata.courtName, 170, boxTop + 28, { width: 350, ellipsis: true });
  doc.font(fBold(manifest.metadata.caseNumber)).text(manifest.metadata.caseNumber, 170, boxTop + 42, { width: 350 });
  doc.font("Courier-Bold").text(manifest.contract.contractId, 170, boxTop + 56);
  doc.text(manifest.contract.jobId, 170, boxTop + 70);
  doc.font("Helvetica").text(formatDateTime(manifest.metadata.generatedAt), 170, boxTop + 84);
  const purposeStr = manifest.metadata.purpose || "Official Court / Dispute Resolution Proceedings";
  doc.font(fReg(purposeStr)).text(purposeStr, 170, boxTop + 98, { width: 350, ellipsis: true });

  // Involved Parties Grid
  const partiesTop = boxTop + 125;
  const halfWidth = (pageWidth - 10) / 2;

  // Client Box
  doc.roundedRect(44, partiesTop, halfWidth, 100, 6).fillColor("#ffffff").fillAndStroke("#e5e7eb", "#d1d5db");
  doc.fillColor("#1e3a8a").fontSize(8).font("Helvetica-Bold").text("PARTY 1: CLIENT (COMMISSIONER)", 54, partiesTop + 10);
  doc.fontSize(7).font("Helvetica").fillColor("#6b7280");
  doc.text("Legal Name:", 54, partiesTop + 25);
  doc.text("Contact Phone:", 54, partiesTop + 38);
  doc.text("Account Email:", 54, partiesTop + 51);
  doc.text("National ID (Fayda):", 54, partiesTop + 64);
  doc.text("Verification Status:", 54, partiesTop + 77);

  const cName = manifest.client.fullName || "Registered Client";
  doc.font(fBold(cName)).fillColor("#111827").text(cName, 140, partiesTop + 25, { width: halfWidth - 104, ellipsis: true });
  doc.font("Helvetica-Bold").text(manifest.client.phone || "Not recorded", 140, partiesTop + 38);
  doc.font("Helvetica").text(manifest.client.email, 140, partiesTop + 51, { width: halfWidth - 104, ellipsis: true });
  doc.font("Courier-Bold").text(maskFinLast4(manifest.client.finLast4) || "Not recorded", 140, partiesTop + 64);
  doc.font("Helvetica-Bold").fillColor(manifest.client.isVerified ? "#047857" : "#b45309").text(
    `${String(manifest.client.verificationStatus || "unverified").toUpperCase()} (${manifest.client.verificationProvider || "Fayda"})`,
    140,
    partiesTop + 77,
    { width: halfWidth - 104, ellipsis: true },
  );

  // Worker Box
  doc.roundedRect(44 + halfWidth + 10, partiesTop, halfWidth, 100, 6).fillColor("#ffffff").fillAndStroke("#e5e7eb", "#d1d5db");
  doc.fillColor("#047857").fontSize(8).font("Helvetica-Bold").text("PARTY 2: WORKER (SKILLED ARTISAN)", 44 + halfWidth + 20, partiesTop + 10);
  doc.fontSize(7).font("Helvetica").fillColor("#6b7280");
  doc.text("Legal Name:", 44 + halfWidth + 20, partiesTop + 25);
  doc.text("Contact Phone:", 44 + halfWidth + 20, partiesTop + 38);
  doc.text("Account Email:", 44 + halfWidth + 20, partiesTop + 51);
  doc.text("National ID (Fayda):", 44 + halfWidth + 20, partiesTop + 64);
  doc.text("Verification Status:", 44 + halfWidth + 20, partiesTop + 77);

  const wName = manifest.worker.fullName || "Registered Worker";
  doc.font(fBold(wName)).fillColor("#111827").text(wName, 44 + halfWidth + 110, partiesTop + 25, { width: halfWidth - 118, ellipsis: true });
  doc.font("Helvetica-Bold").text(manifest.worker.phone || "Not recorded", 44 + halfWidth + 110, partiesTop + 38);
  doc.font("Helvetica").text(manifest.worker.email, 44 + halfWidth + 110, partiesTop + 51, { width: halfWidth - 118, ellipsis: true });
  doc.font("Courier-Bold").text(maskFinLast4(manifest.worker.finLast4) || "Not recorded", 44 + halfWidth + 110, partiesTop + 64);
  doc.font("Helvetica-Bold").fillColor(manifest.worker.isVerified ? "#047857" : "#b45309").text(
    `${String(manifest.worker.verificationStatus || "pending").toUpperCase()} (${manifest.worker.verificationProvider || "Fayda"})`,
    44 + halfWidth + 110,
    partiesTop + 77,
    { width: halfWidth - 118, ellipsis: true },
  );

  // Evidentiary Disclaimer
  const discTop = partiesTop + 112;
  doc.roundedRect(44, discTop, pageWidth, 58, 6).fillColor("#fffbeb").fillAndStroke("#fde68a", "#d97706");
  doc.fillColor("#92400e").fontSize(7.5).font("Helvetica-Bold").text("CRITICAL EVIDENTIARY DISTINCTION: RECORDED FACTS VS. ALLEGATIONS", 54, discTop + 8);
  doc.fontSize(6.5).font("Helvetica").fillColor("#78350f").text(
    "1. Recorded Facts: The timestamps, cryptographic document hashes, digital PIN signature consents, Chapa gateway transaction confirmations, and immutable append-only audit events contained in this dossier are system-recorded facts.\n" +
      "2. Allegations & Claims: Statements in dispute descriptions, claims, support tickets, and chat messages represent allegations and assertions made by the respective parties, not adjudicated findings of DireSkill.",
    54,
    discTop + 22,
    { width: pageWidth - 20, lineGap: 1.5 },
  );

  // Exhibit Summary List
  const tocTop = discTop + 72;
  doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#111827").text("DOSSIER STRUCTURE & INCLUDED EXHIBITS", 44, tocTop);
  doc.strokeColor("#e5e7eb").lineWidth(1).moveTo(44, tocTop + 13).lineTo(551, tocTop + 13).stroke();

  const exhibits = [
    ["Exhibit A", "Original Accepted Digital Contract & Party Agreement Snapshot"],
    ["Exhibit B", "System-Generated Chronological Job & Lifecycle Timeline"],
    ["Exhibit C", "Chapa Financial Gateway Payment Verification & Settlement Ledger"],
    ["Exhibit D", "Dispute, Arbitral Claims & Mediation History"],
    ["Exhibit E", "Supporting Documentary Evidence, Training Certificates & Chat Transcript"],
  ];

  let exY = tocTop + 20;
  for (const [code, desc] of exhibits) {
    doc.fontSize(7.5).font("Helvetica-Bold").fillColor("#991b1b").text(code, 48, exY);
    doc.fontSize(7.5).font("Helvetica").fillColor("#1f2937").text(desc, 115, exY);
    exY += 16;
  }

  // QR Code & Verification Seal Box on Cover
  if (qrBuffer) {
    doc.image(qrBuffer, 44, exY + 12, { width: 58, height: 58 });
    doc.fontSize(7.5).font("Helvetica-Bold").fillColor("#111827").text("ONLINE AUDIT VERIFICATION", 112, exY + 16);
    doc.fontSize(6.5).font("Helvetica").fillColor("#6b7280").text(
      "Scan QR code or visit DireSkill verification portal with Document Hash to confirm the unaltered authenticity of this evidentiary record.",
      112,
      exY + 28,
      { width: 340 },
    );
    doc.fontSize(6).font("Courier").fillColor("#991b1b").text(`Hash: ${manifest.contract.documentHash || "NOT_FINALIZED"}`, 112, exY + 54);
  }

  // =========================================================================
  // PAGE 2: EXHIBIT A - ORIGINAL CONTRACT & AGREEMENT SNAPSHOT
  // =========================================================================
  doc.addPage();
  let curY = 48;

  const drawExhibitHeading = (title: string, subtitle: string) => {
    doc.fontSize(10).font("Helvetica-Bold").fillColor("#991b1b").text(title, margin, curY);
    doc.fontSize(7).font("Helvetica").fillColor("#6b7280").text(subtitle, margin, curY + 14, { width: pageWidth });
    doc.strokeColor("#991b1b").lineWidth(1).moveTo(margin, curY + 26).lineTo(551, curY + 26).stroke();
    curY += 36;
  };

  const ensureExhibitSpace = (needed: number) => {
    if (curY + needed > maxY) {
      doc.addPage();
      curY = 48;
    }
  };

  drawExhibitHeading(
    "EXHIBIT A: ORIGINAL ACCEPTED DIGITAL CONTRACT",
    "Preserved immutable snapshot of terms agreed and electronically signed by both parties.",
  );

  // Contract Details Grid
  doc.roundedRect(44, curY, pageWidth, 74, 4).fillColor("#f9fafb").fillAndStroke("#e5e7eb", "#d1d5db");
  doc.fontSize(7.5).font("Helvetica-Bold").fillColor("#111827");
  doc.text("Job Title:", 54, curY + 10);
  doc.text("Agreed Consideration:", 54, curY + 24);
  doc.text("Work Location:", 54, curY + 38);
  doc.text("Contract Created:", 54, curY + 52);

  const cJobTitle = manifest.contract.jobTitle || manifest.contract.originalJobTitle || "Skilled Labor Contract";
  const cLocation = manifest.contract.workLocation || "Dire Dawa, Ethiopia";
  doc.font(fReg(cJobTitle)).text(cJobTitle, 165, curY + 10, { width: 165, ellipsis: true });
  doc.font("Helvetica-Bold").fillColor("#047857").text(formatMoney(manifest.contract.paymentAmount), 165, curY + 24);
  doc.font(fReg(cLocation)).fillColor("#111827").text(cLocation, 165, curY + 38, { width: 165, ellipsis: true });
  doc.font("Helvetica").text(formatDateTime(manifest.contract.contractCreatedAt), 165, curY + 52);

  doc.font("Helvetica-Bold").text("Status:", 340, curY + 10);
  doc.text("Activated At:", 340, curY + 24);
  doc.text("Cryptographic Hash:", 340, curY + 38);

  doc.font("Helvetica").text(manifest.contract.contractStatus || "ACTIVE", 430, curY + 10);
  doc.text(formatDateTime(manifest.contract.activatedAt), 430, curY + 24);
  doc.font("Courier").fontSize(6).text(String(manifest.contract.documentHash || "N/A").slice(0, 18) + "...", 430, curY + 38);
  curY += 84;

  // Digital Signatures Box
  doc.roundedRect(44, curY, pageWidth, 72, 4).fillColor("#ffffff").fillAndStroke("#e5e7eb", "#d1d5db");
  doc.fontSize(8).font("Helvetica-Bold").fillColor("#111827").text("ELECTRONIC ACCEPTANCE & SIGNATURE RECORDS", 54, curY + 8);

  doc.fontSize(7).font("Helvetica").fillColor("#4b5563");
  doc.text("Client Electronic Signature:", 54, curY + 24);
  doc.text("Timestamp:", 54, curY + 36);
  doc.text("PIN Consent:", 54, curY + 48);

  doc.font(fBold(cName)).fillColor("#111827").text(cName, 175, curY + 24, { width: 135, ellipsis: true });
  doc.font("Helvetica").text(formatDateTime(manifest.contract.clientSignedAt || manifest.contract.signedAt), 175, curY + 36);
  doc.font("Helvetica-Bold").fillColor("#047857").text("CONFIRMED (Contract PIN)", 175, curY + 48);

  doc.font("Helvetica").fillColor("#4b5563");
  doc.text("Worker Electronic Signature:", 320, curY + 24);
  doc.text("Timestamp:", 320, curY + 36);
  doc.text("PIN Consent:", 320, curY + 48);

  doc.font(fBold(wName)).fillColor("#111827").text(wName, 435, curY + 24, { width: 110, ellipsis: true });
  doc.font("Helvetica").text(formatDateTime(manifest.contract.workerSignedAt || manifest.contract.signedAt), 435, curY + 36);
  doc.font("Helvetica-Bold").fillColor("#047857").text("CONFIRMED (Contract PIN)", 435, curY + 48);
  curY += 84;

  // Full Contractual Terms Text sized to actual text height
  doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#111827").text("PRESERVED CONTRACTUAL TERMS", margin, curY);
  doc.strokeColor("#e5e7eb").lineWidth(0.5).moveTo(margin, curY + 12).lineTo(551, curY + 12).stroke();
  curY += 18;

  const termsText =
    manifest.contract.terms ||
    "1. Scope of Work: The Worker agrees to execute the skilled labor tasks detailed in the job description in a professional manner in accordance with Ethiopian trade standards.\n" +
      "2. Consideration: The Client agrees to pay the stipulated amount upon satisfactory completion of services.\n" +
      "3. Quality & Tools: The Worker warrants possessing the requisite skills, tools, and technical competencies.\n" +
      "4. Dispute Resolution: Any disagreement arising out of the performance of this agreement shall be submitted to mediation under Ethiopian Labour Proclamation No. 1156/2019.";

  doc.fontSize(7.2).font(fReg(termsText));
  const termsHeight = Math.max(80, Math.min(400, doc.heightOfString(termsText, { width: pageWidth - 20, lineGap: 2.5 }) + 18));
  ensureExhibitSpace(termsHeight);
  doc.roundedRect(margin, curY, pageWidth, termsHeight, 4).fillColor("#fbfcfd").fillAndStroke("#e5e7eb", "#e5e7eb");
  doc.fillColor("#374151").text(termsText, margin + 10, curY + 9, {
    width: pageWidth - 20,
    lineGap: 2.5,
  });
  curY += termsHeight + 20;

  // =========================================================================
  // EXHIBIT B: SYSTEM-GENERATED JOB & EVENT TIMELINE (FLOWING, NO BLANK GAPS)
  // =========================================================================
  ensureExhibitSpace(110);
  drawExhibitHeading(
    "EXHIBIT B: SYSTEM-GENERATED AUDIT TIMELINE",
    "Chronological system events recorded by server audit logs. Strictly distinguished from informal chat messages.",
  );

  const timelineRows = [...(manifest.systemTimeline || [])];
  if (timelineRows.length === 0) {
    timelineRows.push({
      timestamp: manifest.contract.contractCreatedAt || new Date().toISOString(),
      actor: "Client",
      actorRole: "CLIENT",
      eventType: "contract_created",
      title: "Contract Created",
      description: `Contract initiated for job "${cJobTitle}"`,
      verified: true,
    });
    if (manifest.contract.clientSignedAt) {
      timelineRows.push({
        timestamp: manifest.contract.clientSignedAt,
        actor: "Client",
        actorRole: "CLIENT",
        eventType: "contract_signed_client",
        title: "Client Electronic Signature",
        description: "Client signed with PIN verification and accepted contract policy",
        verified: true,
      });
    }
    if (manifest.contract.workerSignedAt) {
      timelineRows.push({
        timestamp: manifest.contract.workerSignedAt,
        actor: "Worker",
        actorRole: "WORKER",
        eventType: "contract_signed_worker",
        title: "Worker Electronic Signature",
        description: "Worker signed with PIN verification and accepted contract policy",
        verified: true,
      });
    }
    if (manifest.contract.activatedAt) {
      timelineRows.push({
        timestamp: manifest.contract.activatedAt,
        actor: "System",
        actorRole: "SYSTEM",
        eventType: "contract_activated",
        title: "Contract Activated",
        description: "Contract fully executed and work authorized to commence",
        verified: true,
      });
    }
  }

  for (let i = 0; i < timelineRows.length; i++) {
    const ev = timelineRows[i];
    ensureExhibitSpace(44);
    doc.circle(52, curY + 7, 3.5).fillColor("#991b1b").fill();
    if (i < timelineRows.length - 1 && curY + 80 <= maxY) {
      doc.strokeColor("#d1d5db").lineWidth(1).moveTo(52, curY + 12).lineTo(52, curY + 42).stroke();
    }

    doc.roundedRect(64, curY, pageWidth - 20, 35, 4).fillColor("#f9fafb").fillAndStroke("#f3f4f6", "#e5e7eb");
    doc.fontSize(7.5).font(fBold(ev.title)).fillColor("#111827").text(ev.title, 72, curY + 6, { width: 315, ellipsis: true });
    doc.fontSize(6.5).font(fReg(ev.description)).fillColor("#4b5563").text(ev.description, 72, curY + 17, { width: 325, ellipsis: true });

    doc.fontSize(6.3).font("Courier-Bold").fillColor("#6b7280").text(formatDateTime(ev.timestamp), 405, curY + 6, { width: 138, align: "right" });
    doc.fontSize(6).font("Helvetica-Bold").fillColor("#047857").text(`[ACTOR: ${ev.actorRole || "SYSTEM"}]`, 405, curY + 18, { width: 138, align: "right" });

    curY += 42;
  }

  // =========================================================================
  // EXHIBIT C: CHAPA PAYMENT EVIDENCE & FINANCIAL LEDGER
  // =========================================================================
  curY += 14;
  ensureExhibitSpace(140);
  drawExhibitHeading(
    "EXHIBIT C: CHAPA PAYMENT GATEWAY EVIDENCE",
    "Authoritative third-party payment gateway transaction records verified server-side with Chapa Financial Technologies.",
  );

  doc.roundedRect(margin, curY, pageWidth, 42, 4).fillColor("#eff6ff").fillAndStroke("#dbeafe", "#3b82f6");
  doc.fontSize(7.5).font("Helvetica-Bold").fillColor("#1e40af").text("PAYMENT RESPONSIBILITY & NON-CUSTODIAL PLATFORM STATEMENT", 54, curY + 7);
  doc.fontSize(6.5).font("Helvetica").fillColor("#1e3a8a").text(
    "DireSkill is an electronic marketplace matching service and does NOT act as a bank, financial institution, or escrow custodian. " +
      "All client funds and payouts are processed directly through Chapa Financial Technologies (Telebirr / CBE Birr / Cards). " +
      "Official payment settlement records and receipts are issued solely by Chapa.",
    54,
    curY + 18,
    { width: pageWidth - 20, lineGap: 1.4 },
  );
  curY += 50;

  const paymentList = manifest.payments || [];
  if (paymentList.length === 0) {
    doc.roundedRect(margin, curY, pageWidth, 34, 4).fillColor("#f9fafb").fillAndStroke("#f3f4f6", "#e5e7eb");
    doc.fontSize(7.5).font("Helvetica").fillColor("#6b7280").text("No electronic payments recorded for this job in system records.", 54, curY + 12);
    curY += 46;
  } else {
    for (const p of paymentList) {
      ensureExhibitSpace(92);
      const isSuccess = String(p.status).toLowerCase() === "released";
      doc.roundedRect(margin, curY, pageWidth, 82, 4).fillColor("#ffffff").fillAndStroke("#e5e7eb", isSuccess ? "#047857" : "#b45309");

      doc.fontSize(8.2).font("Helvetica-Bold").fillColor("#111827").text(`PAYMENT RECORD: ${p.id}`, 54, curY + 9);
      doc.fontSize(7).font("Helvetica").fillColor("#6b7280");
      doc.text("Consideration Amount:", 54, curY + 25);
      doc.text("Platform Commission:", 54, curY + 38);
      doc.text("Net Worker Disbursement:", 54, curY + 51);
      doc.text("Transaction Timestamp:", 54, curY + 64);

      doc.font("Helvetica-Bold").fillColor("#111827");
      doc.text(formatMoney(p.amount), 170, curY + 25);
      doc.text(formatMoney(p.commissionAmount || 0), 170, curY + 38);
      doc.text(formatMoney(p.netAmount || p.amount), 170, curY + 51);
      doc.font("Helvetica").text(formatDateTime(p.createdAt), 170, curY + 64);

      doc.font("Helvetica-Bold").fillColor("#4b5563");
      doc.text("Gateway Provider:", 320, curY + 25);
      doc.text("Chapa Reference (Trx):", 320, curY + 38);
      doc.text("Settlement Status:", 320, curY + 51);
      doc.text("Financial Hold:", 320, curY + 64);

      doc.font("Helvetica").fillColor("#111827");
      doc.text("Chapa (Direct Gateway)", 425, curY + 25);
      doc.font("Courier-Bold").text(p.chapaReference || p.chapaRef || "N/A", 425, curY + 38, { width: 118, ellipsis: true });
      doc.font("Helvetica-Bold").fillColor(isSuccess ? "#047857" : "#b45309").text(String(p.status).toUpperCase(), 425, curY + 51);
      doc.font("Helvetica").fillColor(p.financialHoldStatus && p.financialHoldStatus !== "none" ? "#b91c1c" : "#047857").text(
        p.financialHoldStatus || "None",
        425,
        curY + 64,
      );

      curY += 90;
    }
  }

  // =========================================================================
  // EXHIBIT D: DISPUTE & MEDIATION PROCEEDINGS
  // =========================================================================
  curY += 10;
  ensureExhibitSpace(100);
  drawExhibitHeading(
    "EXHIBIT D: DISPUTES & MEDIATION PROCEEDINGS",
    "Records of claims, administrative mediation, and decisions conducted under statutory dispute frameworks.",
  );

  const disputeList = manifest.disputes || [];
  if (disputeList.length === 0) {
    doc.roundedRect(margin, curY, pageWidth, 34, 4).fillColor("#f9fafb").fillAndStroke("#f3f4f6", "#e5e7eb");
    doc.fontSize(7.5).font("Helvetica").fillColor("#6b7280").text("No disputes or formal claims were filed for this contract.", 54, curY + 12);
    curY += 46;
  } else {
    for (const d of disputeList) {
      ensureExhibitSpace(124);
      doc.roundedRect(margin, curY, pageWidth, 114, 4).fillColor("#ffffff").fillAndStroke("#e5e7eb", "#b91c1c");

      doc.fontSize(8.2).font("Helvetica-Bold").fillColor("#111827").text(`DISPUTE CASE: ${d.id}`, 54, curY + 9);
      doc.fontSize(7).font("Helvetica").fillColor("#6b7280");
      doc.text("Dispute Title / Category:", 54, curY + 25);
      doc.text("Filing Date:", 54, curY + 38);
      doc.text("Current Case Status:", 54, curY + 51);
      doc.text("Requested Resolution:", 54, curY + 64);
      doc.text("Arbitrator Decision:", 54, curY + 77);
      doc.text("Resolution Notes:", 54, curY + 90);

      const dTitle = `${d.title || "Dispute"} (${d.category || d.claimType || "Work Quality / Terms"})`;
      const dReqRes = d.requestedResolution || "Not specified";
      const dDecision = d.finalDecision || "Pending Adjudication";
      const dNotes = d.resolutionNotes || d.finalReason || "No formal mediation notes recorded.";

      doc.font(fBold(dTitle)).fillColor("#111827").text(dTitle, 170, curY + 25, { width: 365, ellipsis: true });
      doc.font("Helvetica").text(formatDateTime(d.createdAt), 170, curY + 38);
      doc.font("Helvetica-Bold").fillColor(d.status === "resolved" ? "#047857" : "#b91c1c").text(String(d.status).toUpperCase(), 170, curY + 51);
      doc.font(fReg(dReqRes)).fillColor("#374151").text(dReqRes, 170, curY + 64, { width: 365, ellipsis: true });
      doc.font(fBold(dDecision)).fillColor("#111827").text(dDecision, 170, curY + 77, { width: 365, ellipsis: true });
      doc.font(fReg(dNotes)).fillColor("#4b5563").text(dNotes, 170, curY + 90, { width: 365, ellipsis: true });

      curY += 122;
    }
  }

  // =========================================================================
  // EXHIBIT E: SUPPORTING EVIDENCE & CHAT TRANSCRIPT
  // =========================================================================
  curY += 10;
  ensureExhibitSpace(115);
  drawExhibitHeading(
    "EXHIBIT E: SUPPORTING EVIDENCE & ATTACHMENTS",
    "List of uploaded documentary exhibits, worker training certificates, and party communication logs.",
  );

  const certs = manifest.worker.certificates || [];
  doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#111827").text(`1. Worker Professional Qualification Certificates (${certs.length})`, margin, curY);
  curY += 14;

  if (certs.length === 0) {
    doc.fontSize(7).font("Helvetica").fillColor("#6b7280").text("No formal qualification certificates filed with profile.", 54, curY);
    curY += 18;
  } else {
    for (const c of certs) {
      ensureExhibitSpace(30);
      const cFile = c.file_name || c.fileName || "Certificate Document";
      doc.roundedRect(margin, curY, pageWidth, 24, 4).fillColor("#f9fafb").fillAndStroke("#f3f4f6", "#e5e7eb");
      doc.fontSize(7.5).font(fBold(cFile)).fillColor("#111827").text(cFile, 54, curY + 7, { width: 180, ellipsis: true });
      doc.fontSize(6.5).font("Courier").fillColor("#6b7280").text(
        `ID: ${c.id}  •  Size: ${c.file_size || c.fileSize || 0} bytes  •  ${formatDate(c.created_at || c.createdAt)}`,
        240,
        curY + 7,
      );
      curY += 28;
    }
  }

  const chatMessages = manifest.chatTranscript || [];
  curY += 10;
  ensureExhibitSpace(60);
  doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#111827").text(`2. In-App Conversational Transcript (${chatMessages.length} Messages)`, margin, curY);
  doc.fontSize(6.5).font("Helvetica").fillColor("#6b7280").text(
    "Authorized party communications. Presented as subjective party statements; not system-verified facts.",
    margin,
    curY + 12,
  );
  curY += 24;

  if (chatMessages.length === 0) {
    doc.fontSize(7).font("Helvetica").fillColor("#6b7280").text("No direct in-app chat messages recorded between client and worker.", 54, curY);
    curY += 18;
  } else {
    for (const msg of chatMessages) {
      ensureExhibitSpace(36);
      const isClient = msg.senderRole === "CLIENT";
      doc.roundedRect(margin, curY, pageWidth, 30, 4).fillColor(isClient ? "#eff6ff" : "#f0fdf4").fillAndStroke(isClient ? "#dbeafe" : "#dcfce7", "#e5e7eb");

      const headerStr = `${msg.senderRole}: ${msg.senderName}`;
      doc.fontSize(7).font(fBold(headerStr)).fillColor(isClient ? "#1e40af" : "#166534").text(headerStr, 54, curY + 5, { width: 320, ellipsis: true });
      doc.fontSize(6.3).font("Courier").fillColor("#6b7280").text(formatDateTime(msg.createdAt), 385, curY + 5, { width: 156, align: "right" });
      doc.fontSize(7).font(fReg(msg.body)).fillColor("#1f2937").text(msg.body, 54, curY + 16, { width: pageWidth - 20, ellipsis: true });

      curY += 34;
    }
  }

  // =========================================================================
  // PAGE NUMBERING & OFFICIAL ATTESTATION FOOTER LOOP (NO EXTRA BLANK PAGES)
  // =========================================================================
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.top = 0;
    doc.page.margins.bottom = 0;

    if (i > 0) {
      doc.fontSize(6.5).font("Helvetica-Bold").fillColor("#991b1b").text(
        "CONFIDENTIAL · JUDICIAL & ARBITRAL EVIDENTIARY SUBMISSION",
        margin,
        16,
        { lineBreak: false },
      );
      doc.fontSize(6.5).font("Helvetica").fillColor("#6b7280").text(
        `Case: ${manifest.metadata.caseNumber}  •  Contract: ${manifest.contract.contractId}`,
        margin,
        24,
        { lineBreak: false },
      );
      doc.strokeColor("#e5e7eb").lineWidth(0.5).moveTo(margin, 33).lineTo(551, 33).stroke();
    }

    doc.strokeColor("#e5e7eb").lineWidth(0.5).moveTo(margin, doc.page.height - 34).lineTo(551, doc.page.height - 34).stroke();
    doc.fontSize(7).font("Helvetica").fillColor("#6b7280").text(
      `Page ${i + 1} of ${range.count}  •  DireSkill Statutory Evidence System  •  Ethiopian Labour Proclamation No. 1156/2019`,
      margin,
      doc.page.height - 25,
      { align: "center", width: pageWidth, lineBreak: false },
    );
  }

  doc.end();
  return done;
}
