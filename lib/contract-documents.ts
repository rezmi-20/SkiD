import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { sql } from "@/lib/db";
import { maskFinLast4 } from "@/lib/fin-protection";
import { recordAuditEvent } from "@/lib/audit-ledger";
import { pickPdfFont, registerEthiopicFont } from "@/lib/pdf-fonts";

export type ContractPdfLang = "en" | "am" | "om";

export function normalizeContractPdfLang(input?: string | null): ContractPdfLang {
  const v = String(input || "").trim().toLowerCase();
  if (v === "am" || v === "አማ") return "am";
  if (v === "om" || v === "oro") return "om";
  return "en";
}

function formatDate(value: unknown, lang: ContractPdfLang = "en") {
  if (!value) return lang === "am" ? "አልተመዘገበም" : lang === "om" ? "Hin galmoofne" : "Not recorded";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return lang === "am" ? "አልተመዘገበም" : lang === "om" ? "Hin galmoofne" : "Not recorded";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatTime(value: unknown) {
  if (!value) return "12:00:00 EAT";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "12:00:00 EAT";
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) + " EAT";
}

function formatDateTime(value: unknown, lang: ContractPdfLang = "en") {
  if (!value) return lang === "am" ? "አልተመዘገበም" : lang === "om" ? "Hin galmoofne" : "Not recorded";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return lang === "am" ? "አልተመዘገበም" : lang === "om" ? "Hin galmoofne" : "Not recorded";
  const d = date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const t = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return `${d} ${t} EAT`;
}

function formatMoney(value: unknown, lang: ContractPdfLang = "en") {
  if (value === null || value === undefined || value === "") {
    return lang === "am" ? "አልተመዘገበም" : lang === "om" ? "Hin galmoofne" : "Not recorded";
  }
  return `${Math.round(Number(value)).toLocaleString()} ETB`;
}

const CONTRACT_COPY: Record<
  ContractPdfLang,
  {
    headerTitle: string;
    headerSub: string;
    officialTitle: string;
    issueDate: string;
    issueTime: string;
    contractId: string;
    statusActive: string;
    sec1: string;
    clientBox: string;
    workerBox: string;
    name: string;
    occupation: string;
    identity: string;
    faydaVerified: string;
    notVerified: string;
    fan: string;
    phone: string;
    clientId: string;
    fanNote: string;
    sec2: string;
    sec3: string;
    jobTitle: string;
    description: string;
    location: string;
    targetDate: string;
    materials: string;
    amount: string;
    payMethod: string;
    payMethodVal: string;
    schedule: string;
    scheduleVal: string;
    payProtection: string;
    payProtectionVal: string;
    siteNotes: string;
    noneRecorded: string;
    sec4: string;
    terms: string[];
    page1Continue: string;
    sec5: string;
    consents: string[];
    sec6: string;
    clientSig: string;
    workerSig: string;
    pinVerified: string;
    sec7: string;
    stampTitle: string;
    stampSub: string;
    stampVerified: string;
    stampAuto: string;
    validBadge: string;
    signedLabel: string;
    hashLabel: string;
    sealTagline: string;
    legalNotice: string;
    pageOf: (p: number, total: number) => string;
  }
> = {
  en: {
    headerTitle: "DIRESKILL DIGITAL CONTRACT",
    headerSub: "Web-Based Informal Worker Hiring, Contract, and Reputation System",
    officialTitle: "OFFICIAL ELECTRONIC AGREEMENT",
    issueDate: "Issue Date",
    issueTime: "Issue Time",
    contractId: "Contract ID",
    statusActive: "Status: Active",
    sec1: "1. PARTIES",
    clientBox: "CLIENT",
    workerBox: "WORKER",
    name: "Name:",
    occupation: "Occupation:",
    identity: "Identity:",
    faydaVerified: "✓ Fayda Verified",
    notVerified: "Not verified",
    fan: "FAN:",
    phone: "Phone:",
    clientId: "Client ID:",
    fanNote: "Note: Full FAN numbers are stored securely and visible only to system administrators and authorized authorities.",
    sec2: "2. SERVICE DETAILS",
    sec3: "3. PAYMENT DETAILS",
    jobTitle: "Job Title:",
    description: "Description:",
    location: "Location:",
    targetDate: "Target Date:",
    materials: "Materials:",
    amount: "Amount:",
    payMethod: "Payment Method:",
    payMethodVal: "Chapa Direct Payment",
    schedule: "Schedule:",
    scheduleVal: "Upon verified completion",
    payProtection: "Dispute Control:",
    payProtectionVal: "Suspendable under dispute",
    siteNotes: "Site Notes:",
    noneRecorded: "None recorded.",
    sec4: "4. TERMS AND CONDITIONS",
    terms: [
      "The worker agrees to complete the work described above with good professional quality, safety standards, and skill.",
      "The client agrees to pay the agreed amount directly via Chapa after verified job completion; payout may be suspended if a dispute is filed.",
      "Any additional work, material variation, or schedule change must be mutually agreed upon in the DireSkill platform.",
      "Either party must promptly inform the other party in case of any technical or site issue before work commences.",
      "Disputes will be mediated through the DireSkill platform using system timestamped records and evidence.",
      "Both parties confirm they are 18 years or older and possess full legal capacity to enter this binding agreement.",
      "The services described herein are lawful under the laws of the Federal Democratic Republic of Ethiopia, including Electronic Transactions Proclamation No. 1205/2020.",
    ],
    page1Continue: "Signed consent declarations, cryptographic verification QR code, and official digital stamp follow on Page 2.",
    sec5: "5. CONSENT & DECLARATION",
    consents: [
      "I have read and understood this agreement and all governing terms and conditions.",
      "I voluntarily accept all terms, deliverables, schedule milestones, and conditions stated above.",
      "I understand that entering my private Contract PIN acts as my binding electronic signature.",
    ],
    sec6: "6. ELECTRONIC SIGNATURES",
    clientSig: "CLIENT SIGNATURE",
    workerSig: "WORKER SIGNATURE",
    pinVerified: "✓ PIN Verified",
    sec7: "7. DIGITAL STAMP & VERIFICATION",
    stampTitle: "DireSkill",
    stampSub: "DIGITAL CONTRACT",
    stampVerified: "✓ VERIFIED",
    stampAuto: "ELECTRONICALLY GENERATED",
    validBadge: "✓ VALID CONTRACT – Status: Active",
    signedLabel: "Signed",
    hashLabel: "SHA-256 Hash:",
    sealTagline: "Fayda Verified  •  PIN e-Signed  •  Timestamped  •  SHA-256 Protected",
    legalNotice:
      "Legal Notice: This agreement is created electronically through the DireSkill Platform after verified identity confirmation, voluntary acceptance, and electronic signatures by both parties. Governed by Electronic Transactions Proclamation No. 1205/2020 of the Federal Democratic Republic of Ethiopia. System-generated document; no manual alterations are valid.",
    pageOf: (p, total) => `DireSkill Official Electronic Agreement · Page ${p} of ${total}`,
  },
  am: {
    headerTitle: "የዳይርስኪል ዲጂታል የሥራ ውል",
    headerSub: "በድረ-ገጽ የተመሰረተ የባለሙያዎች ቅጥር፣ ውል እና የብቃት ምዘና ስርዓት",
    officialTitle: "ኦፊሴላዊ የኤሌክትሮኒክስ ስምምነት",
    issueDate: "የወጣበት ቀን",
    issueTime: "ሰዓት",
    contractId: "የውል መለያ",
    statusActive: "ሁኔታ: ንቁ",
    sec1: "1. ተዋዋይ ወገኖች",
    clientBox: "ደንበኛ (ቀጣሪ)",
    workerBox: "ባለሙያ (ሰራተኛ)",
    name: "ስም:",
    occupation: "ሙያ:",
    identity: "ማንነት:",
    faydaVerified: "✓ በፋይዳ የተረጋገጠ",
    notVerified: "አልተረጋገጠም",
    fan: "ፋን (FAN):",
    phone: "ስልክ:",
    clientId: "የደንበኛ መለያ:",
    fanNote: "ማሳሰቢያ፡ ሙሉ የፋይዳ መለያ ቁጥሮች በሚስጥር ተጠብቀው ለስርዓት አስተዳዳሪዎች እና ለህጋዊ አካላት ብቻ ይታያሉ።",
    sec2: "2. የአገልግሎት ዝርዝር",
    sec3: "3. የክፍያ ዝርዝር",
    jobTitle: "የሥራ ርዕስ:",
    description: "መግለጫ:",
    location: "ቦታ:",
    targetDate: "የማጠናቀቂያ ቀን:",
    materials: "ዕቃዎች:",
    amount: "የክፍያ መጠን:",
    payMethod: "የክፍያ ዘዴ:",
    payMethodVal: "በቻፓ ቀጥታ ክፍያ",
    schedule: "የክፍያ ጊዜ:",
    scheduleVal: "ሥራው ሲረጋገጥ",
    payProtection: "የክርክር ቁጥጥር:",
    payProtectionVal: "ክርክር ሲኖር ሊታገድ ይችላል",
    siteNotes: "ተጨማሪ ማስታወሻ:",
    noneRecorded: "የተመዘገበ የለም።",
    sec4: "4. ውሎች እና ሁኔታዎች",
    terms: [
      "ባለሙያው ከላይ የተገለጸውን ሥራ በጥሩ የሙያ ጥራት፣ የደህንነት መስፈርት እና ክህሎት ለማጠናቀቅ ተስማምቷል።",
      "ደንበኛው ሥራው ተጠናቆ ከተረጋገጠ በኋላ የተስማማውን ክፍያ በቻፓ በኩል በቀጥታ ለመክፈል ተስማምቷል፤ አለመግባባት ከተነሳ ክፍያው ሊታገድ ይችላል።",
      "ማንኛውም ተጨማሪ ሥራ፣ የቁሳቁስ ለውጥ ወይም የጊዜ ሰሌዳ ማሻሻያ በዳይርስኪል መድረክ ላይ በሁለቱም ወገኖች ስምምነት መሆን አለበት።",
      "ሥራ ከመጀመሩ በፊት ማንኛውም የቴክኒክ ወይም የቦታ ችግር ካለ አንዱ ወገን ለሌላኛው ወዲያውኑ ማሳወቅ አለበት።",
      "አለመግባባቶች በዳይርስኪል መድረክ በተመዘገቡ ሰዓት-ማህተም መዝገቦች እና ማስረጃዎች መሰረት ይሸመገላሉ።",
      "ሁለቱም ወገኖች ዕድሜያቸው 18 ዓመት እና ከዚያ በላይ መሆኑን እና ይህንን አስገዳጅ ውል ለመግባት ሙሉ የህግ ብቃት እንዳላቸው ያረጋግጣሉ።",
      "በዚህ ስምምነት ውስጥ የተገለጹት አገልግሎቶች በኢትዮጵያ ፌዴራላዊ ዴሞክራሲያዊ ሪፐብሊክ ህግ እና በኤሌክትሮኒክ ግብይቶች አዋጅ ቁጥር 1205/2012 መሰረት ህጋዊ ናቸው።",
    ],
    page1Continue: "የተፈረመ ስምምነት፣ የQR ማረጋገጫ እና ኦፊሴላዊ ዲጂታል ማህተም በገፅ 2 ላይ ይቀጥላል።",
    sec5: "5. ፈቃድ እና መግለጫ",
    consents: [
      "ይህንን ስምምነት እና ሁሉንም ተያያዥ ውሎች እና ሁኔታዎች ሙሉ በሙሉ አንብቤ ተረድቻለሁ።",
      "ከላይ የተገለጹትን ውሎች፣ የሥራ ውጤቶች፣ የጊዜ ሰሌዳዎች እና ሁኔታዎች በፈቃዴ ተቀብያለሁ።",
      "የግል የውል PIN ቁጥሬን ማስገባት እንደ አስገዳጅ ዲጂታል ፊርማዬ እንደሚያገለግል ተገንዝቤያለሁ።",
    ],
    sec6: "6. የኤሌክትሮኒክ ፊርማዎች",
    clientSig: "የደንበኛ ፊርማ",
    workerSig: "የባለሙያ ፊርማ",
    pinVerified: "✓ በPIN የተረጋገጠ",
    sec7: "7. ዲጂታል ማህተም እና ማረጋገጫ",
    stampTitle: "ዳይርስኪል",
    stampSub: "ዲጂታል ውል",
    stampVerified: "✓ የተረጋገጠ",
    stampAuto: "በሲስተም የተዘጋጀ",
    validBadge: "✓ ትክክለኛ ውል – ሁኔታ: ንቁ",
    signedLabel: "የተፈረመበት",
    hashLabel: "SHA-256 ሃሽ:",
    sealTagline: "በፋይዳ የተረጋገጠ • በPIN የተፈረመ • ሰዓት-ማህተም ያለው • በSHA-256 የተጠበቀ",
    legalNotice:
      "የህግ ማሳሰቢያ፡ ይህ ስምምነት በሁለቱም ወገኖች የተረጋገጠ ማንነት፣ በፈቃድ ላይ የተመሰረተ ስምምነት እና የኤሌክትሮኒክ ፊርማ በኋላ በዳይርስኪል መድረክ የተዘጋጀ ነው። በኢትዮጵያ የኤሌክትሮኒክ ግብይቶች አዋጅ ቁጥር 1205/2012 ይገዛል። ያለፈቃድ የሚደረግ ማንኛውም ማሻሻያ ተቀባይነት የለውም።",
    pageOf: (p, total) => `የዳይርስኪል ኦፊሴላዊ የኤሌክትሮኒክስ ውል · ገፅ ${p} ከ ${total}`,
  },
  om: {
    headerTitle: "WALIIGALTEE HOJII DIJITAALAA DIRESKILL",
    headerSub: "Sirna Qacarii Ogeeyyii, Waliigaltee fi Madaallii Ogummaa Toora Interneetii",
    officialTitle: "WALIIGALTEE ELEKTROONIKSII OFIISHALAA",
    issueDate: "Guyyaa Kenniinsaa",
    issueTime: "Sa'aatii",
    contractId: "Eenyummaa Waliigaltee",
    statusActive: "Haala: Hojii Irra Jira",
    sec1: "1. QAAMOLEE WALIIGALTEE",
    clientBox: "MAAMILA",
    workerBox: "OGEESSA",
    name: "Maqaa:",
    occupation: "Ogummaa:",
    identity: "Eenyummaa:",
    faydaVerified: "✓ Faayidaan Mirkanaa'e",
    notVerified: "Hin mirkanoofne",
    fan: "FAN:",
    phone: "Bilbila:",
    clientId: "Eenyummaa Maamilaa:",
    fanNote: "Hubachiisa: Lakkoofsi FAN guutuun iccitiin eegamee bulchitoota sirnaa fi qaamolee seeraatiif qofa mul'ata.",
    sec2: "2. BAL'INA TAJAAJILAA",
    sec3: "3. BAL'INA KAFFALTII",
    jobTitle: "Mata Duree Hojii:",
    description: "Ibsa Hojii:",
    location: "Bakka:",
    targetDate: "Guyyaa Xumuraa:",
    materials: "Meeshaalee:",
    amount: "Hanga Kaffaltii:",
    payMethod: "Mala Kaffaltii:",
    payMethodVal: "Kaffaltii Kallattii Chapa",
    schedule: "Sagantaa:",
    scheduleVal: "Hojii mirkanaa'e booda",
    payProtection: "To'annoo Falmii:",
    payProtectionVal: "Falmiin yoo uumame ni dhaabbata",
    siteNotes: "Yaadannoo Iddoo:",
    noneRecorded: "Homtuu hin galmoofne.",
    sec4: "4. SEERAA FI HAALOTA WALIIGALTEE",
    terms: [
      "Ogeessi hojii armaan olitti ibsame qulqullina ogummaa gaarii, nageenyaa fi dandeettiin xumuruuf waliigaleera.",
      "Maamilli erga hojiin xumuramee mirkanaa'ee booda hanga waliigalame karaa Chapa kallattiin kaffaluuf waliigaleera; falmiin yoo baname kaffaltiin yeroof dhaabamuu danda'a.",
      "Hojiin dabalataa, jijjiiramni meeshaalee yookiin sagantaa kamiyyuu platformii DireSkill irratti waliigaltee qaamolee lamaaniin mirkanaa'uu qaba.",
      "Hojiin osoo hin jalqabin dura rakkoon teeknikaa yookiin iddoo yoo jiraate qaamni tokko qaama biraatti hatattamaan beeksisuu qaba.",
      "Falmiiwwan galmeewwan yeroo sirnaa fi ragaalee platformii DireSkill irratti hundaa'uun araaraan furamu.",
      "Qaamoleen lamaanuu umuriin isaanii waggaa 18 fi isaa ol ta'uu fi waliigaltee kana seenuuf ga'umsa seeraa guutuu qabaachuu ni mirkaneessu.",
      "Tajaajiloonni as keessatti ibsaman seera Rippabiliika Dimookraatawa Federaalaa Itoophiyaa fi Labsii Daldala Elektrooniksii Lakk. 1205/2020 jalatti seera qabeessa.",
    ],
    page1Continue: "Ibsi hayyamaa mallatteeffame, koodiin QR fi chaappaan dijitaalaa Fuula 2 irratti itti fufa.",
    sec5: "5. HAYYAMAA FI MIRKANEESSA",
    consents: [
      "Waliigaltee kanaa fi haalota bulchiinsaa hunda dubbisee hubadheera.",
      "Haalota, bu'aa hojii, sagantaa fi ulaagaalee armaan olitti ibsaman fedhiin fudhadheera.",
      "PIN waliigaltee dhuunfaa koo galchuun akka mallattoo elektirooniksii seera qabeessaatti akka tajaajilu hubadheera.",
    ],
    sec6: "6. MALLATTOO ELEKTROONIKSII",
    clientSig: "MALLATTOO MAAMILAA",
    workerSig: "MALLATTOO OGEESSAA",
    pinVerified: "✓ PINn Mirkanaa'e",
    sec7: "7. CHAAPPAA DIJITAALAA FI MIRKANEESSA",
    stampTitle: "DireSkill",
    stampSub: "WALIIGALTEE DIJITAALAA",
    stampVerified: "✓ MIRKANAA'ERA",
    stampAuto: "SIRNAAN KAN QOPHEEFFAME",
    validBadge: "✓ WALIIGALTEE SIRRII – Haala: Hojii Irra Jira",
    signedLabel: "Mallatteeffame",
    hashLabel: "SHA-256 Haashii:",
    sealTagline: "Faayidaan Mirkanaa'e • PINn Mallatteeffame • Yeroon Galmaa'e • SHA-256n Eegame",
    legalNotice:
      "Beeksisa Seeraa: Waliigalteen kun erga eenyummaan qaamolee lamaanii mirkanaa'ee, fedhiin fudhatamee fi mallattoo elektirooniksiin mirkanaa'ee booda karaa platformii DireSkill qophaa'e. Labsii Daldala Elektrooniksii Itoophiyaa Lakk. 1205/2020n bulfama.",
    pageOf: (p, total) => `Waliigaltee Elektrooniksii Ofiishalaa DireSkill · Fuula ${p} keessaa ${total}`,
  },
};

function drawDireSkillSeal(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  size: number,
  opacity = 0.85,
  labels?: { title: string; sub: string },
  hasNyala = false,
) {
  doc.save();
  doc.opacity(opacity);
  doc.circle(x + size / 2, y + size / 2, size / 2).lineWidth(2).strokeColor("#047857").stroke();
  doc.circle(x + size / 2, y + size / 2, size / 2 - 8).lineWidth(1).strokeColor("#047857").stroke();
  const tText = labels?.title || "DIRESKILL";
  const sText = labels?.sub || "DIGITAL SERVICES";
  doc.fillColor("#047857").fontSize(10.5).font(pickPdfFont({ hasNyala, bold: true, text: tText })).text(tText, x, y + 23, { width: size, align: "center" });
  doc.fontSize(6.5).font(pickPdfFont({ hasNyala, bold: false, text: sText })).text(sText, x, y + 38, { width: size, align: "center" });
  doc.font("Helvetica").fontSize(6).text("OFFICIAL SEAL", x, y + 50, { width: size, align: "center" });
  doc.text("Dire Dawa, Ethiopia", x, y + 62, { width: size, align: "center" });
  doc.font("Helvetica-Bold").text("EST. 2026", x, y + 74, { width: size, align: "center" });
  doc.restore();
}

async function createContractNotification(userId: string, title: string, body: string, linkHref: string) {
  try {
    await sql`
      INSERT INTO notifications (user_id, type, title, body, link_href)
      VALUES (${userId}, 'contract_signed', ${title}, ${body}, ${linkHref})
    `;
  } catch (error) {
    console.error("[CREATE_CONTRACT_NOTIFICATION_ERROR]", error);
  }
}

export async function buildContractPdfBuffer(
  contract: any,
  signatures: any[],
  qrDataUrl: string,
  documentHash: string,
  rawLang: string = "en",
) {
  const lang = normalizeContractPdfLang(rawLang);
  const copy = CONTRACT_COPY[lang];
  const isAm = lang === "am";

  const doc = new PDFDocument({ size: "A4", margin: 44, bufferPages: true });
  const hasNyala = registerEthiopicFont(doc);
  const fReg = (text?: unknown) => pickPdfFont({ hasNyala, preferNyala: isAm, bold: false, text });
  const fBold = (text?: unknown) => pickPdfFont({ hasNyala, preferNyala: isAm, bold: true, text });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const qrBase64 = qrDataUrl.split(",")[1] || "";
  const qrBuffer = Buffer.from(qrBase64, "base64");

  const contractCode = `SKD-${String(contract.id).slice(0, 8).toUpperCase()}`;
  const issueDate = formatDate(contract.activated_at || contract.finalized_at || contract.created_at, lang);
  const issueTime = formatTime(contract.activated_at || contract.finalized_at || contract.created_at);

  // ================= PAGE 1 =================
  const logoPath = path.join(process.cwd(), "public", "direskill_logo.png");
  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, 44, 38, { width: 42, height: 38 });
  }

  doc.fillColor("#047857").fontSize(isAm ? 13 : 12.5).font(fBold(copy.headerTitle)).text(copy.headerTitle, 94, 39, { width: 350 });
  doc.fillColor("#4b5563").fontSize(isAm ? 7.8 : 7.3).font(fReg(copy.headerSub)).text(copy.headerSub, 94, 55, { width: 350 });
  doc.fillColor("#111827").fontSize(8.3).font(fBold(copy.officialTitle)).text(copy.officialTitle, 94, 67, { width: 350 });

  const stampPath = path.join(process.cwd(), "public", "direskill_stamp.png");
  if (fs.existsSync(stampPath)) {
    doc.image(stampPath, 462, 24, { width: 78, height: 78 });
  } else {
    drawDireSkillSeal(doc, 448, 28, 92, 0.85, { title: copy.stampTitle, sub: copy.stampSub }, hasNyala);
  }

  const metaLine = `${copy.issueDate}: ${issueDate}   •   ${copy.issueTime}: ${issueTime}   •   ${copy.contractId}: ${contractCode}   •   ${copy.statusActive}`;
  doc.fillColor("#6b7280").fontSize(7.2).font(fReg(metaLine)).text(metaLine, 94, 82, { width: 360 });
  doc.moveTo(44, 104).lineTo(551, 104).strokeColor("#e5e7eb").stroke();

  // 1. PARTIES
  doc.fillColor("#111827").fontSize(10.5).font(fBold(copy.sec1)).text(copy.sec1, 44, 113);

  // Client Box
  doc.roundedRect(44, 129, 245, 110, 6).fillAndStroke("#f9fafb", "#e5e7eb");
  doc.fillColor("#047857").fontSize(8.8).font(fBold(copy.clientBox)).text(copy.clientBox, 56, 138);
  doc.fillColor("#6b7280").fontSize(7.8).font(fReg(copy.name)).text(copy.name, 56, 154);
  const cNameVal = contract.client_name || "Client";
  doc.fillColor("#111827").font(fBold(cNameVal)).text(cNameVal, 112, 154, { width: 168, ellipsis: true });
  doc.fillColor("#6b7280").font(fReg(copy.identity)).text(copy.identity, 56, 170);
  const cVerText = contract.client_verified ? copy.faydaVerified : copy.notVerified;
  doc.fillColor(contract.client_verified ? "#047857" : "#b91c1c").font(fBold(cVerText)).text(cVerText, 112, 170, { width: 168 });
  doc.fillColor("#6b7280").font(fReg(copy.fan)).text(copy.fan, 56, 186);
  doc.fillColor("#111827").font("Helvetica").text(
    contract.client_fin_last4 ? `FAN-${maskFinLast4(contract.client_fin_last4)}` : "FAN-••••••••••••",
    112,
    186,
  );
  doc.fillColor("#6b7280").font(fReg(copy.phone)).text(copy.phone, 56, 202);
  doc.fillColor("#111827").font(fReg(contract.client_phone)).text(contract.client_phone || "09********", 112, 202);
  doc.fillColor("#6b7280").font(fReg(copy.clientId)).text(copy.clientId, 56, 218);
  doc.fillColor("#4b5563").font("Helvetica-Bold").text(`CLI-${String(contract.client_id || "").slice(0, 8).toUpperCase()}`, 112, 218);

  // Worker Box
  doc.roundedRect(306, 129, 245, 110, 6).fillAndStroke("#f9fafb", "#e5e7eb");
  doc.fillColor("#047857").fontSize(8.8).font(fBold(copy.workerBox)).text(copy.workerBox, 318, 138);
  doc.fillColor("#6b7280").fontSize(7.8).font(fReg(copy.name)).text(copy.name, 318, 154);
  const wNameVal = contract.worker_name || "Worker";
  doc.fillColor("#111827").font(fBold(wNameVal)).text(wNameVal, 376, 154, { width: 166, ellipsis: true });
  doc.fillColor("#6b7280").font(fReg(copy.occupation)).text(copy.occupation, 318, 170);
  const wOccVal = contract.worker_occupation || "Skilled Professional";
  doc.fillColor("#111827").font(fReg(wOccVal)).text(wOccVal, 376, 170, { width: 166, ellipsis: true });
  doc.fillColor("#6b7280").font(fReg(copy.identity)).text(copy.identity, 318, 186);
  const wVerText = contract.worker_verified ? copy.faydaVerified : copy.notVerified;
  doc.fillColor(contract.worker_verified ? "#047857" : "#b91c1c").font(fBold(wVerText)).text(wVerText, 376, 186, { width: 166 });
  doc.fillColor("#6b7280").font(fReg(copy.fan)).text(copy.fan, 318, 202);
  doc.fillColor("#111827").font("Helvetica").text(
    contract.worker_fin_last4 ? `FAN-${maskFinLast4(contract.worker_fin_last4)}` : "FAN-••••••••••••",
    376,
    202,
  );
  doc.fillColor("#6b7280").font(fReg(copy.phone)).text(copy.phone, 318, 218);
  doc.fillColor("#111827").font(fReg(contract.worker_phone)).text(contract.worker_phone || "09********", 376, 218);

  doc.fillColor("#9ca3af").fontSize(6.8).font(fReg(copy.fanNote)).text(copy.fanNote, 44, 245, { width: 507 });

  // 2. SERVICE & 3. PAYMENT DETAILS
  doc.fillColor("#111827").fontSize(10.5).font(fBold(copy.sec2)).text(copy.sec2, 44, 266);
  doc.font(fBold(copy.sec3)).text(copy.sec3, 306, 266);

  // Service Box
  doc.roundedRect(44, 282, 245, 138, 6).fillAndStroke("#ffffff", "#e5e7eb");
  doc.fillColor("#6b7280").fontSize(7.8).font(fReg(copy.jobTitle)).text(copy.jobTitle, 56, 293);
  const jTitleVal = contract.job_title || "Service Job";
  doc.fillColor("#111827").font(fBold(jTitleVal)).text(jTitleVal, 118, 293, { width: 162, ellipsis: true });
  doc.fillColor("#6b7280").font(fReg(copy.description)).text(copy.description, 56, 309);
  const jDescVal = contract.job_description || "As specified in contract draft.";
  doc.fillColor("#374151").font(fReg(jDescVal)).text(jDescVal, 118, 309, { width: 162, height: 40, ellipsis: true });
  doc.fillColor("#6b7280").font(fReg(copy.location)).text(copy.location, 56, 355);
  const jLocVal = contract.work_location || "Dire Dawa";
  doc.fillColor("#111827").font(fReg(jLocVal)).text(jLocVal, 118, 355, { width: 162, ellipsis: true });
  doc.fillColor("#6b7280").font(fReg(copy.targetDate)).text(copy.targetDate, 56, 371);
  doc.fillColor("#111827").font(fReg()).text(formatDateTime(contract.estimated_completion_date, lang), 118, 371, { width: 162, ellipsis: true });
  doc.fillColor("#6b7280").font(fReg(copy.materials)).text(copy.materials, 56, 387);
  const matVal = contract.materials_responsibility || "Standard agreement terms apply";
  doc.fillColor("#374151").font(fReg(matVal)).text(matVal, 118, 387, { width: 162, height: 26, ellipsis: true });

  // Payment Box
  doc.roundedRect(306, 282, 245, 138, 6).fillAndStroke("#ffffff", "#e5e7eb");
  doc.fillColor("#6b7280").fontSize(7.8).font(fReg(copy.amount)).text(copy.amount, 318, 293);
  doc.fillColor("#047857").fontSize(10.5).font("Helvetica-Bold").text(formatMoney(contract.payment_amount ?? contract.budget, lang), 395, 292);
  doc.fillColor("#6b7280").fontSize(7.8).font(fReg(copy.payMethod)).text(copy.payMethod, 318, 313);
  doc.fillColor("#111827").font(fReg(copy.payMethodVal)).text(copy.payMethodVal, 395, 313, { width: 146 });
  doc.fillColor("#6b7280").font(fReg(copy.schedule)).text(copy.schedule, 318, 333);
  doc.fillColor("#111827").font(fReg(copy.scheduleVal)).text(copy.scheduleVal, 395, 333, { width: 146 });
  doc.fillColor("#6b7280").font(fReg(copy.payProtection)).text(copy.payProtection, 318, 353);
  doc.fillColor("#047857").font(fBold(copy.payProtectionVal)).text(copy.payProtectionVal, 395, 353, { width: 146 });
  doc.fillColor("#6b7280").font(fReg(copy.siteNotes)).text(copy.siteNotes, 318, 373);
  const notesVal = contract.additional_notes || copy.noneRecorded;
  doc.fillColor("#374151").font(fReg(notesVal)).text(notesVal, 395, 373, { width: 146, height: 38, ellipsis: true });

  // 4. TERMS AND CONDITIONS ON PAGE 1 (ELIMINATES HUGE BLANK BOTTOM HALF!)
  let tY = 438;
  doc.fillColor("#111827").fontSize(10.5).font(fBold(copy.sec4)).text(copy.sec4, 44, tY);
  tY += 18;

  copy.terms.forEach((term, i) => {
    doc.fontSize(isAm ? 8.1 : 7.8).font(fReg(term));
    const h = doc.heightOfString(term, { width: 492, lineGap: 1.5 });
    doc.fillColor("#047857").fontSize(8).font("Helvetica-Bold").text(`${i + 1}.`, 44, tY);
    doc.fillColor("#374151").fontSize(isAm ? 8.1 : 7.8).font(fReg(term)).text(term, 59, tY, { width: 492, lineGap: 1.5 });
    tY += Math.max(18, h + 6);
  });

  doc.fillColor("#6b7280").fontSize(7.3).font(fReg(copy.page1Continue)).text(
    copy.page1Continue,
    44,
    Math.min(765, tY + 14),
    { width: 507, align: "center" },
  );

  // ================= PAGE 2 =================
  doc.addPage();
  drawDireSkillSeal(doc, 188, 285, 220, 0.04, { title: copy.stampTitle, sub: copy.stampSub }, hasNyala);

  // 5. CONSENT & DECLARATION
  let p2Y = 46;
  doc.fillColor("#111827").fontSize(10.5).font(fBold(copy.sec5)).text(copy.sec5, 44, p2Y);
  p2Y += 20;
  copy.consents.forEach((c) => {
    doc.fillColor("#047857").fontSize(9).font("Helvetica-Bold").text("✓", 48, p2Y);
    doc.fillColor("#374151").fontSize(isAm ? 8.2 : 8).font(fReg(c)).text(c, 64, p2Y, { width: 486 });
    p2Y += 20;
  });

  // 6. ELECTRONIC SIGNATURES
  p2Y += 16;
  doc.fillColor("#111827").fontSize(10.5).font(fBold(copy.sec6)).text(copy.sec6, 44, p2Y);
  p2Y += 18;

  const clientSig = signatures.find((s: any) => s.role === "client") || signatures[0];
  const workerSig = signatures.find((s: any) => s.role === "worker") || signatures[1] || signatures[0];

  doc.roundedRect(44, p2Y, 245, 72, 6).fillAndStroke("#ffffff", "#e5e7eb");
  doc.fillColor("#111827").fontSize(8).font(fBold(copy.clientSig)).text(copy.clientSig, 56, p2Y + 10);
  const cSigName = contract.client_name || clientSig?.name || "Client";
  doc.fillColor("#374151").font(fReg(cSigName)).text(cSigName, 56, p2Y + 25, { width: 220, ellipsis: true });
  doc.fillColor("#047857").font(fBold(copy.pinVerified)).text(copy.pinVerified, 56, p2Y + 40);
  doc.fillColor("#6b7280").font("Helvetica").text(formatDateTime(clientSig?.signed_at || contract.client_signed_at, lang), 56, p2Y + 53);

  doc.roundedRect(306, p2Y, 245, 72, 6).fillAndStroke("#ffffff", "#e5e7eb");
  doc.fillColor("#111827").fontSize(8).font(fBold(copy.workerSig)).text(copy.workerSig, 318, p2Y + 10);
  const wSigName = contract.worker_name || workerSig?.name || "Worker";
  doc.fillColor("#374151").font(fReg(wSigName)).text(wSigName, 318, p2Y + 25, { width: 220, ellipsis: true });
  doc.fillColor("#047857").font(fBold(copy.pinVerified)).text(copy.pinVerified, 318, p2Y + 40);
  doc.fillColor("#6b7280").font("Helvetica").text(formatDateTime(workerSig?.signed_at || contract.worker_signed_at, lang), 318, p2Y + 53);

  // 7. DOCUMENT SECURITY & DIGITAL STAMP TABLE
  p2Y += 94;
  doc.fillColor("#111827").fontSize(10.5).font(fBold(copy.sec7)).text(copy.sec7, 44, p2Y);
  p2Y += 18;

  doc.roundedRect(44, p2Y, 507, 112, 6).fillAndStroke("#f9fafb", "#0f62ac");
  doc.roundedRect(56, p2Y + 11, 140, 90, 4).fillAndStroke("#ffffff", "#0f62ac");
  if (fs.existsSync(stampPath)) {
    doc.image(stampPath, 84, p2Y + 14, { width: 84, height: 84 });
  } else {
    doc.fillColor("#0f62ac").fontSize(11).font(fBold(copy.stampTitle)).text(copy.stampTitle, 56, p2Y + 21, { width: 140, align: "center" });
    doc.fontSize(7).font(fBold(copy.stampSub)).text(copy.stampSub, 56, p2Y + 38, { width: 140, align: "center" });
    doc.fillColor("#047857").fontSize(8.5).font(fBold(copy.stampVerified)).text(copy.stampVerified, 56, p2Y + 53, { width: 140, align: "center" });
    doc.fillColor("#111827").fontSize(8).font("Helvetica-Bold").text(contractCode, 56, p2Y + 68, { width: 140, align: "center" });
    doc.fillColor("#6b7280").fontSize(6).font(fReg(copy.stampAuto)).text(copy.stampAuto, 56, p2Y + 82, { width: 140, align: "center" });
  }

  doc.image(qrBuffer, 210, p2Y + 11, { width: 90, height: 90 });
  doc.fillColor("#047857").fontSize(9).font(fBold(copy.validBadge)).text(copy.validBadge, 312, p2Y + 14, { width: 230 });
  doc.fillColor("#6b7280").fontSize(7.5).font(fReg(copy.contractId)).text(`${copy.contractId}: ${contractCode}`, 312, p2Y + 30);
  doc.font(fReg(copy.signedLabel)).text(`${copy.signedLabel}: ${issueDate} ${issueTime}`, 312, p2Y + 43);
  doc.font(fReg(copy.hashLabel)).text(copy.hashLabel, 312, p2Y + 56);
  doc.fillColor("#111827").fontSize(6.3).font("Courier").text(documentHash, 312, p2Y + 68, { width: 228 });
  doc.fillColor("#047857").fontSize(6.8).font(fBold(copy.sealTagline)).text(copy.sealTagline, 312, p2Y + 90, { width: 230 });

  // 8. LEGAL NOTICE
  p2Y += 136;
  doc.fillColor("#6b7280").fontSize(isAm ? 7.6 : 7.2).font(fReg(copy.legalNotice)).text(
    copy.legalNotice,
    44,
    p2Y,
    { width: 507, align: "center", lineGap: 2 },
  );

  // Page numbers with margins.bottom = 0 & lineBreak = false so zero blank pages ever appear
  const pageRange = doc.bufferedPageRange();
  for (let p = 0; p < pageRange.count; p++) {
    doc.switchToPage(p);
    doc.page.margins.bottom = 0;
    const footerY = doc.page.height - 34;
    doc.strokeColor("#e5e7eb").lineWidth(0.5).moveTo(44, footerY).lineTo(551, footerY).stroke();
    const fText = copy.pageOf(p + 1, pageRange.count);
    doc.fillColor("#9ca3af").fontSize(7).font(fReg(fText)).text(fText, 44, footerY + 7, {
      width: 507,
      align: "center",
      lineBreak: false,
    });
  }

  doc.end();
  return done;
}

async function fetchContractForPdf(contractId: string) {
  const rows = await sql`
    SELECT
      c.*,
      j.client_id,
      j.worker_id,
      j.budget,
      COALESCE(wp.skills[1], 'Skilled Professional') as worker_occupation,
      u_client.phone as client_phone,
      u_worker.phone as worker_phone,
      cp.full_name as client_name,
      cp.is_verified as client_verified,
      cp.fin_last4 as client_fin_last4,
      cp.verification_provider as client_verification_provider,
      cp.verification_reference as client_verification_reference,
      cp.verification_status as client_verification_status,
      cp.verified_at as client_verified_at,
      wp.full_name as worker_name,
      wp.is_verified as worker_verified,
      wp.fin_last4 as worker_fin_last4,
      wp.verification_provider as worker_verification_provider,
      wp.verification_reference as worker_verification_reference,
      wp.verification_status as worker_verification_status,
      wp.verified_at as worker_verified_at
    FROM contracts c
    JOIN jobs j ON c.job_id = j.id
    LEFT JOIN users u_client ON j.client_id = u_client.id
    LEFT JOIN users u_worker ON j.worker_id = u_worker.id
    LEFT JOIN client_profiles cp ON j.client_id = cp.user_id
    LEFT JOIN worker_profiles wp ON j.worker_id = wp.user_id
    WHERE c.id = ${contractId}
    LIMIT 1
  `;
  return rows[0] ?? null;
}

async function fetchContractSignatures(contractId: string) {
  return sql`
    SELECT
      cs.*,
      COALESCE(cp.full_name, wp.full_name, u.email) as name
    FROM contract_signatures cs
    JOIN users u ON cs.user_id = u.id
    LEFT JOIN client_profiles cp ON cs.user_id = cp.user_id
    LEFT JOIN worker_profiles wp ON cs.user_id = wp.user_id
    WHERE cs.contract_id = ${contractId}
    ORDER BY cs.signed_at ASC
  `;
}

export async function ensureStoredContractPdf(contractId: string, publicBaseUrl?: string) {
  const contract = await fetchContractForPdf(contractId);
  if (!contract) {
    throw new Error("Contract not found");
  }

  if (contract.final_pdf_base64 && contract.pdf_url) {
    return contract;
  }

  if (!["ACTIVE", "FULLY_SIGNED"].includes(contract.status)) {
    return contract;
  }

  const signatures = await fetchContractSignatures(contractId);
  if (signatures.length < 2) {
    return contract;
  }

  const signatureByRole = new Map<string, any>(signatures.map((signature: any) => [signature.role, signature]));
  const identityVerificationSnapshot = [
    {
      partyUserId: contract.client_id,
      role: "client",
      verifiedLegalName: contract.client_name,
      maskedFin: maskFinLast4(contract.client_fin_last4),
      verificationProvider: contract.client_verification_provider || "Fayda",
      verificationReference: contract.client_verification_reference || null,
      verificationStatus: contract.client_verification_status || (contract.client_verified ? "approved" : "incomplete"),
      verificationTimestamp: contract.client_verified_at || null,
      signingTimestamp: signatureByRole.get("client")?.signed_at || null,
    },
    {
      partyUserId: contract.worker_id,
      role: "worker",
      verifiedLegalName: contract.worker_name,
      maskedFin: maskFinLast4(contract.worker_fin_last4),
      verificationProvider: contract.worker_verification_provider || "Fayda",
      verificationReference: contract.worker_verification_reference || null,
      verificationStatus: contract.worker_verification_status || (contract.worker_verified ? "approved" : "pending"),
      verificationTimestamp: contract.worker_verified_at || null,
      signingTimestamp: signatureByRole.get("worker")?.signed_at || null,
    },
  ];
  const finalizedSnapshot = {
    ...(contract.finalized_snapshot && typeof contract.finalized_snapshot === "object" ? contract.finalized_snapshot : {}),
    identityVerificationSnapshot,
  };

  const canonicalPayload = JSON.stringify({
    contractId,
    finalizedSnapshot,
    signatures: signatures.map((signature: any) => ({
      userId: signature.user_id,
      role: signature.role,
      signedAt: signature.signed_at,
      consentConfirmed: signature.consent_confirmed,
    })),
  });
  const documentHash = crypto.createHash("sha256").update(canonicalPayload).digest("hex");
  const appUrl =
    publicBaseUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.BASE_URL ||
    "http://localhost:3000";
  const verificationUrl = `${appUrl.replace(/\/$/, "")}/contracts/${contractId}?hash=${documentHash}`;
  const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 240,
  });

  const pdfBuffer = await buildContractPdfBuffer(contract, signatures, qrCodeDataUrl, documentHash, "en");
  const pdfUrl = `/api/contracts/${contractId}/pdf`;
  const updatedRows = await sql`
    UPDATE contracts
    SET
      status = CASE WHEN status = 'FULLY_SIGNED' THEN 'ACTIVE' ELSE status END,
      finalized_snapshot = ${JSON.stringify(finalizedSnapshot)},
      pdf_url = ${pdfUrl},
      final_pdf_base64 = ${pdfBuffer.toString("base64")},
      document_hash = ${documentHash},
      qr_code_data_url = ${qrCodeDataUrl},
      activated_at = COALESCE(activated_at, NOW()),
      updated_at = NOW()
    WHERE id = ${contractId}
      AND status IN ('ACTIVE', 'FULLY_SIGNED')
    RETURNING *
  `;

  if (contract.status === "FULLY_SIGNED" && updatedRows.length > 0) {
    await sql`
      UPDATE jobs
      SET status = 'active', updated_at = NOW()
      WHERE id = ${contract.job_id}
    `;
  }

  return updatedRows[0] ?? contract;
}

export async function activateContractAfterFullSignature(contractId: string) {
  const contract = await fetchContractForPdf(contractId);
  if (!contract) {
    throw new Error("Contract not found");
  }

  if (contract.status !== "FULLY_SIGNED") {
    return contract;
  }

  const signatures = await fetchContractSignatures(contractId);
  if (signatures.length < 2) {
    return contract;
  }

  const signatureByRole = new Map<string, any>(signatures.map((signature: any) => [signature.role, signature]));
  const identityVerificationSnapshot = [
    {
      partyUserId: contract.client_id,
      role: "client",
      verifiedLegalName: contract.client_name,
      maskedFin: maskFinLast4(contract.client_fin_last4),
      verificationProvider: contract.client_verification_provider || "Fayda",
      verificationReference: contract.client_verification_reference || null,
      verificationStatus: contract.client_verification_status || (contract.client_verified ? "approved" : "incomplete"),
      verificationTimestamp: contract.client_verified_at || null,
      signingTimestamp: signatureByRole.get("client")?.signed_at || null,
    },
    {
      partyUserId: contract.worker_id,
      role: "worker",
      verifiedLegalName: contract.worker_name,
      maskedFin: maskFinLast4(contract.worker_fin_last4),
      verificationProvider: contract.worker_verification_provider || "Fayda",
      verificationReference: contract.worker_verification_reference || null,
      verificationStatus: contract.worker_verification_status || (contract.worker_verified ? "approved" : "pending"),
      verificationTimestamp: contract.worker_verified_at || null,
      signingTimestamp: signatureByRole.get("worker")?.signed_at || null,
    },
  ];
  const finalizedSnapshot = {
    ...(contract.finalized_snapshot && typeof contract.finalized_snapshot === "object" ? contract.finalized_snapshot : {}),
    identityVerificationSnapshot,
  };

  const canonicalPayload = JSON.stringify({
    contractId,
    finalizedSnapshot,
    signatures: signatures.map((signature: any) => ({
      userId: signature.user_id,
      role: signature.role,
      signedAt: signature.signed_at,
      consentConfirmed: signature.consent_confirmed,
    })),
  });
  const documentHash = crypto.createHash("sha256").update(canonicalPayload).digest("hex");
  const publicBaseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.BASE_URL ||
    "http://localhost:3000";
  const verificationUrl = `${publicBaseUrl.replace(/\/$/, "")}/contracts/${contractId}?hash=${documentHash}`;
  const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 240,
  });

  const pdfBuffer = await buildContractPdfBuffer(contract, signatures, qrCodeDataUrl, documentHash, "en");
  const pdfBase64 = pdfBuffer.toString("base64");
  const pdfUrl = `/api/contracts/${contractId}/pdf`;

  const updatedRows = await sql`
    UPDATE contracts
    SET
      status = 'ACTIVE',
      finalized_snapshot = ${JSON.stringify(finalizedSnapshot)},
      pdf_url = ${pdfUrl},
      final_pdf_base64 = ${pdfBase64},
      document_hash = ${documentHash},
      qr_code_data_url = ${qrCodeDataUrl},
      activated_at = NOW(),
      updated_at = NOW()
    WHERE id = ${contractId}
      AND status = 'FULLY_SIGNED'
    RETURNING *
  `;

  if (updatedRows.length === 0) {
    return contract;
  }

  await sql`
    UPDATE jobs
    SET status = 'active', updated_at = NOW()
    WHERE id = ${contract.job_id}
  `;

  await recordAuditEvent({
    actorType: "user",
    userId: contract.client_id,
    action: "contract_pdf_generated",
    module: "contracts",
    targetType: "contract",
    targetId: contractId,
    details: { contractId, documentHash },
  });

  await recordAuditEvent({
    actorType: "user",
    userId: contract.client_id,
    action: "contract_activated",
    module: "contracts",
    targetType: "contract",
    targetId: contractId,
    details: { contractId, jobId: contract.job_id },
  });

  await createContractNotification(
    contract.client_id,
    "Contract Activated",
    `The final PDF is ready and work for "${contract.job_title}" is now in progress.`,
    `/contracts/${contractId}`,
  );

  await createContractNotification(
    contract.worker_id,
    "Contract Activated",
    `The final PDF is ready and work for "${contract.job_title}" is now in progress.`,
    `/contracts/${contractId}`,
  );

  return updatedRows[0];
}

export async function buildLocalizedContractPdfBuffer(
  contractId: string,
  lang: ContractPdfLang = "en",
  redactForRole?: "client" | "worker" | null,
): Promise<Buffer | null> {
  const contract = await fetchContractForPdf(contractId);
  if (!contract || !contract.qr_code_data_url || !contract.document_hash) return null;

  const signatures = await fetchContractSignatures(contractId);
  const effectiveContract = redactForRole
    ? {
        ...contract,
        client_phone: lang === "am" ? "የተጠበቀ (ስራው ተጠናቋል)" : lang === "om" ? "Eegamaa (Hojiin xumurameera)" : "Protected (Job ended)",
        worker_phone: lang === "am" ? "የተጠበቀ (ስራው ተጠናቋል)" : lang === "om" ? "Eegamaa (Hojiin xumurameera)" : "Protected (Job ended)",
        work_location:
          redactForRole === "worker"
            ? lang === "am"
              ? "ድሬዳዋ (ከማጠናቀቅ በኋላ የተጠበቀ)"
              : lang === "om"
              ? "Dirre Dhawaa (Erga xumuramee eegame)"
              : "Dire Dawa (Protected after completion)"
            : contract.work_location,
      }
    : contract;

  return buildContractPdfBuffer(effectiveContract, signatures, contract.qr_code_data_url, contract.document_hash, lang);
}

export async function buildRedactedParticipantContractPdfBuffer(
  contractId: string,
  viewerRole: "client" | "worker",
  lang: ContractPdfLang = "en",
): Promise<Buffer | null> {
  return buildLocalizedContractPdfBuffer(contractId, lang, viewerRole);
}
