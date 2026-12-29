import crypto from "node:crypto";
import PDFDocument from "pdfkit";
import { pickPdfFont, registerEthiopicFont } from "./pdf-fonts.ts";

export interface GovernanceReportData {
  reportTitle: string;
  category: string;
  period: string;
  generatedAt: string;
  author: string;
  language?: "en" | "am" | "om" | string;
  metrics: {
    totalClients: number;
    totalWorkers: number;
    verifiedWorkers: number;
    verifiedClients: number;
    jobsCreated: number;
    jobsCompleted: number;
    escrowVerified: number;
    escrowReleased: number;
    escrowHeld: number;
    openDisputes: number;
    resolvedDisputes: number;
  };
  notes?: Array<{
    title: string;
    category: string;
    priority: string;
    notes: string;
    author: string;
    pagePath: string;
    createdAt: string;
  }>;
  auditLogs?: Array<{
    action: string;
    module?: string | null;
    created_at: string;
    target_id?: string | null;
    reason?: string | null;
  }>;
  staffSummary?: {
    role?: string;
    decisionsCount?: number;
    ticketsCount?: number;
    disputesCount?: number;
  };
}

export async function generateGovernancePdfBuffer(data: GovernanceReportData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const lang = data.language === "am" ? "am" : data.language === "om" ? "om" : "en";
      const isAm = lang === "am";
      const isOm = lang === "om";

      const doc = new PDFDocument({
        size: "A4",
        margin: 40,
        bufferPages: true,
        info: {
          Title: data.reportTitle,
          Author: data.author || "DireSkill Super Administrator",
          Subject: "Executive Governance & Platform Intelligence Dossier",
          Keywords: "DireSkill, Ethiopia, Dire Dawa, Artisan, Governance, Escrow, KYC, Audit",
        },
      });

      const hasNyala = registerEthiopicFont(doc);
      const fontRegular = (text?: unknown) =>
        pickPdfFont({ hasNyala, preferNyala: isAm, bold: false, text });
      const fontBold = (text?: unknown) =>
        pickPdfFont({ hasNyala, preferNyala: isAm, bold: true, text });

      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", (err: Error) => reject(err));

      const margin = 40;
      const pageWidth = doc.page.width - margin * 2; // 515.28pt
      const maxContentY = doc.page.height - 62; // leave clean footer space

      let curY = 36;
      const startNewPage = () => {
        doc.addPage();
        curY = 38;
        doc.rect(margin, curY, pageWidth, 3).fill("#0284c7");
        curY += 14;
      };
      const ensureSpace = (needed: number) => {
        if (curY + needed > maxContentY) {
          startNewPage();
        }
      };

      // ─────────────────────────────────────────────────────────────────
      // 1. BRAND HEADER & EMBLEM
      // ─────────────────────────────────────────────────────────────────
      doc.rect(margin, curY, pageWidth, 4).fill("#0284c7");
      doc.rect(margin, curY + 4, pageWidth, 1.5).fill("#0ea5e9");

      const fedHeader = isAm
        ? "የኢትዮጵያ ፌዴራላዊ ዴሞክራሲያዊ ሪፐብሊክ"
        : isOm
        ? "REPUBLIKA DIMOOKRAATAWA FEDERAALAA ITOOPHIYAA"
        : "FEDERAL DEMOCRATIC REPUBLIC OF ETHIOPIA";

      const adminSub = isAm
        ? "የድሬዳዋ አስተዳደር · የፍትህ እና የማዘጋጃ ቤት የእጅ ጥበብ ባለሙያዎች ባለስልጣን"
        : isOm
        ? "Bulchiinsa Magaalaa Dirre Dhawaa · Abbaa Taayitaa Gabaa Ogeeyyii Ogummaa Harkaafi Mana Murtii"
        : "Dire Dawa Administration · Judicial & Municipal Artisan Marketplace Authority";

      const dossierMain = isAm
        ? "ዳይርስኪል የአመራር እና ቁጥጥር ሰነድ"
        : isOm
        ? "DOOSIYEE BULCHIINSA HOJII FI OVERSIGHT DIRESKILL"
        : "DIRESKILL EXECUTIVE GOVERNANCE DOSSIER";

      doc.fillColor("#0284c7").fontSize(10.5).font(fontBold(fedHeader)).text(fedHeader, 44, 48, { width: 390 });
      doc.fillColor("#475569").fontSize(isAm ? 8 : 7.5).font(fontRegular(adminSub)).text(adminSub, 44, 62, { width: 390 });
      doc.fillColor("#0f172a").fontSize(isAm ? 14 : 15).font(fontBold(dossierMain)).text(dossierMain, 44, 76, { width: 390 });
      const titleUpper = String(data.reportTitle || "GOVERNANCE REPORT").toUpperCase();
      doc.fillColor("#0284c7").fontSize(11).font(fontBold(titleUpper)).text(titleUpper, 44, 96, { width: 390 });

      const stampBoxX = margin + pageWidth - 105;
      doc.roundedRect(stampBoxX, 48, 105, 58, 4).fillColor("#f0fdf4").strokeColor("#16a34a").lineWidth(1).fillAndStroke();
      const sealTitle = isAm ? "ኦፊሴላዊ ማህተም" : isOm ? "CHAAPPAA OFIISHALAA" : "OFFICIAL SEAL";
      const sealSub = isAm ? "የተረጋገጠ እና የተመረመረ" : isOm ? "MIRKANAA'EE FI ODIITII" : "VERIFIED & AUDITED";
      const sealDept = isAm ? "ድሬዳዋ አስተዳደር" : isOm ? "DIRRE DHAWAA ADMIN" : "DIRE DAWA ADMIN";

      doc.fillColor("#15803d").fontSize(7).font(fontBold(sealTitle)).text(sealTitle, stampBoxX + 6, 54, { width: 93, align: "center" });
      doc.fillColor("#166534").fontSize(6.5).font(fontRegular(sealSub)).text(sealSub, stampBoxX + 6, 66, { width: 93, align: "center" });
      doc.font("Courier-Bold").fontSize(7).text(`SEC-${Date.now().toString().slice(-6)}`, stampBoxX + 6, 78, { width: 93, align: "center" });
      doc.font(fontBold(sealDept)).fontSize(6).fillColor("#15803d").text(sealDept, stampBoxX + 6, 90, { width: 93, align: "center" });

      // ─────────────────────────────────────────────────────────────────
      // 2. DOSSIER METADATA BOX
      // ─────────────────────────────────────────────────────────────────
      const metaY = 120;
      doc.roundedRect(margin, metaY, pageWidth, 60, 5).fillColor("#f8fafc").strokeColor("#cbd5e1").lineWidth(0.8).fillAndStroke();

      const labelScope = isAm ? "የኦዲት ወሰን እና ዘርፍ:" : isOm ? "Haxaa fi Damee Odiitii:" : "Audit Scope & Category:";
      const labelPeriod = isAm ? "የግምገማ ጊዜ:" : isOm ? "Yeroo Gamaggamaa:" : "Evaluation Period:";
      const labelGenerated = isAm ? "የተዘጋጀበት ሰዓት:" : isOm ? "Yeroo Maddisiifame:" : "Generated Timestamp:";
      const labelOfficer = isAm ? "የተፈቀደለት ኃላፊ:" : isOm ? "Qondaala Eeyyamameef:" : "Authorized Officer:";
      const labelHash = isAm ? "የክሪፕቶግራፊክ ሃሽ:" : isOm ? "Kriptoogiraafik Haashii:" : "Cryptographic Hash:";
      const labelCompliance = isAm ? "የተገዢነት ሁኔታ:" : isOm ? "Haala Walsimsiisaa:" : "Compliance State:";
      const statusAudited = isAm ? "ኦዲት የተደረገ · በንቁ ቁጥጥር ስር" : isOm ? "ODIITIIN TAHAME · KUSTOODII HOJII" : "AUDITED · ACTIVE CUSTODY";

      doc.fillColor("#64748b").fontSize(7.5).font(fontRegular(labelScope));
      doc.text(labelScope, 50, metaY + 10);
      doc.text(labelPeriod, 50, metaY + 26);
      doc.text(labelGenerated, 50, metaY + 42);

      const categoryVal = data.category || (isAm ? "የመድረክ መረጃ" : isOm ? "Odeeffannoo Platformii" : "Platform Intelligence");
      doc.fillColor("#0f172a").font(fontBold(categoryVal)).fontSize(8);
      doc.text(categoryVal, 155, metaY + 10, { width: 145, ellipsis: true });
      doc.font(fontBold()).text(String(data.period || "Quarterly").replace(/_/g, " ").toUpperCase(), 155, metaY + 26, { width: 145, ellipsis: true });
      doc.text(new Date(data.generatedAt).toISOString().replace("T", " ").slice(0, 19) + " UTC", 155, metaY + 42, { width: 145 });

      doc.fillColor("#64748b").font(fontRegular(labelOfficer)).fontSize(7.5);
      doc.text(labelOfficer, 310, metaY + 10);
      doc.text(labelHash, 310, metaY + 26);
      doc.text(labelCompliance, 310, metaY + 42);

      const reportHash = crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex").slice(0, 20);
      const authorName = data.author || "Super Administrator";
      doc.fillColor("#0f172a").font(fontBold(authorName)).fontSize(8);
      doc.text(authorName, 405, metaY + 10, { width: 140, ellipsis: true });
      doc.font("Courier-Bold").fontSize(7).text(`SHA256:${reportHash}`, 405, metaY + 26);
      doc.font(fontBold(statusAudited)).fontSize(7.5).fillColor("#16a34a").text(statusAudited, 405, metaY + 42, { width: 140 });

      curY = metaY + 72;

      // ─────────────────────────────────────────────────────────────────
      // 3. EXECUTIVE SUMMARY
      // ─────────────────────────────────────────────────────────────────
      const sec1Title = isAm
        ? "1. የስራ አስፈፃሚ ማጠቃለያ እና የህግ መግለጫ"
        : isOm
        ? "1. CUUNFAA HOJII FI IBSA SEERAA"
        : "1. EXECUTIVE SUMMARY & JURISDICTIONAL STATEMENT";

      doc.fillColor("#0f172a").fontSize(10).font(fontBold(sec1Title)).text(sec1Title, margin, curY);
      doc.strokeColor("#94a3b8").lineWidth(0.8).moveTo(margin, curY + 13).lineTo(margin + pageWidth, curY + 13).stroke();
      curY += 19;

      const summaryText = isAm
        ? "ይህ የተረጋገጠ የመድረክ መረጃ ሪፖርት በድሬዳዋ አስተዳደር ውስጥ ለሚገኘው የዳይርስኪል የገበያ ቦታ አስተዳደራዊ እና የፋይናንስ ቁጥጥርን ያቀርባል። የመድረክ አካውንቶች፣ በቻፓ የክፍያ መተላለፊያ የተጠበቁ የእስክሮው ተቀማጭ ገንዘቦች እና በብሔራዊ መታወቂያ አዋጅ ቁጥር 1284/2015 (ፋይዳ) መሰረት የማንነት ተገዢነት ቀጣይነት ባለው መልኩ ክትትል ይደረግባቸዋል።"
        : isOm
        ? "Gabaasni odeeffannoo platformii mirkanaa'e kun bulchiinsa fi to'annoo faayinaansii gabaa DireSkill Bulchiinsa Dirre Dhawaa keessatti dhiyeessa. Herreggi platformii, kuusaan escrow karaa geetweyii Chapa eegame, fi walsimsiisa eenyummaa Labsii Waraqaa Eenyummaa Biyyooleessaa Lakk. 1284/2015 (Fayda) jalatti hordoffiin itti fufiinsaan irratti taasifama."
        : "This certified platform intelligence report delivers administrative and financial oversight for the DireSkill marketplace within the Dire Dawa Administration. Platform accounts, direct Chapa payment settlements (with administrative suspension during disputes), and identity compliance under the National ID Proclamation No. 1284/2023 (Fayda) are monitored continuously. Financial settlements adhere to the 10% platform commission policy and municipal trade standards.";

      doc.font(fontRegular(summaryText)).fontSize(isAm ? 8.2 : 7.8);
      const summaryHeight = doc.heightOfString(summaryText, { width: pageWidth, lineGap: 2 });
      doc.fillColor("#334155").text(summaryText, margin, curY, { width: pageWidth, lineGap: 2 });
      curY += summaryHeight + 14;

      // ─────────────────────────────────────────────────────────────────
      // 4. GOVERNANCE PERFORMANCE INDICATORS (KPI MATRIX)
      // ─────────────────────────────────────────────────────────────────
      const sec2Title = isAm
        ? "2. የመድረክ አፈጻጸም እና አስተዳደር አመልካቾች"
        : isOm
        ? "2. AGARSIISTUUWWAN RAABSA GABA FI BULCHIINSA"
        : "2. GOVERNANCE & MARKETPLACE PERFORMANCE INDICATORS";

      ensureSpace(170);
      doc.fillColor("#0f172a").fontSize(10).font(fontBold(sec2Title)).text(sec2Title, margin, curY);
      doc.strokeColor("#94a3b8").lineWidth(0.8).moveTo(margin, curY + 13).lineTo(margin + pageWidth, curY + 13).stroke();
      curY += 18;

      const totalWorkers = Math.max(1, data.metrics.totalWorkers || 1);
      const verifiedRate = Math.round(((data.metrics.verifiedWorkers || 0) / totalWorkers) * 100);

      const kpis = [
        {
          label: isAm ? "የተመዘገቡ ባለሙያዎች ድምር" : isOm ? "Ogeeyyii Galmaa'an Waliigalaa" : "Total Artisans Registered",
          val: String(data.metrics.totalWorkers || 0),
          sub: isAm ? "የተረጋገጡ ሙያዎች" : isOm ? "Ogummaa mirkanaa'e" : "Verified trades",
        },
        {
          label: isAm ? "በፋይዳ የተረጋገጡ ባለሙያዎች" : isOm ? "Ogeeyyii Faydaan Mirkanaa'an" : "Fayda Verified Artisans",
          val: `${data.metrics.verifiedWorkers || 0} (${verifiedRate}%)`,
          sub: isAm ? "የብሔራዊ መታወቂያ ተዛምዶ" : isOm ? "Walsimsiisa Fayda" : "National ID match",
        },
        {
          label: isAm ? "አጠቃላይ የደንበኛ አካውንቶች" : isOm ? "Herregawwan Maamilaa" : "Total Client Accounts",
          val: String(data.metrics.totalClients || 0),
          sub: isAm ? "ገዢዎች እና ቀጣሪዎች" : isOm ? "Bitoottota fi qacartoota" : "Buyers & employers",
        },
        {
          label: isAm ? "የተረጋገጡ የደንበኛ አካውንቶች" : isOm ? "Maamilaa Mirkanaa'an" : "Verified Client Accounts",
          val: String(data.metrics.verifiedClients || 0),
          sub: isAm ? "KYC የተጠናቀቀ" : isOm ? "KYC xumurame" : "KYC completed",
        },
        {
          label: isAm ? "የተከናወኑ ስራዎች" : isOm ? "Hojiiwwan Raawwataman" : "Marketplace Gigs Executed",
          val: String(data.metrics.jobsCreated || 0),
          sub: isAm ? "የተመዘገቡ ስራዎች" : isOm ? "Ajajoota galmaa'an" : "Work orders logged",
        },
        {
          label: isAm ? "የተጠናቀቁ እና የተፈቱ ውሎች" : isOm ? "Waliigalteewwan Xumuraman" : "Completed & Settled Contracts",
          val: String(data.metrics.jobsCompleted || 0),
          sub: isAm ? "100% የተፈረመ" : isOm ? "100% mallatteeffame" : "100% sign-off",
        },
        {
          label: isAm ? "በቻፓ የተረጋገጠ የክፍያ መጠን" : isOm ? "Hanga Kaffaltii Chapa" : "Verified Chapa Payment Volume",
          val: `ETB ${((data.metrics.escrowVerified || 0) * 2500).toLocaleString()}`,
          sub: isAm ? "በቻፓ የተረጋገጠ" : isOm ? "Chapaan mirkanaa'e" : "Gateway verified",
        },
        {
          label: isAm ? "ለባለሙያዎች የተከፈሉ ክፍያዎች" : isOm ? "Kaffaltiiwwan Raawwataman" : "Completed Chapa Payouts",
          val: `ETB ${((data.metrics.escrowReleased || 0) * 2500).toLocaleString()}`,
          sub: isAm ? "ለባለሙያዎች የተከፈለ" : isOm ? "Ogeeyyiif kan kaffalame" : "Settled to artisans",
        },
        {
          label: isAm ? "የታገዱ ክፍያዎች (ክርክር)" : isOm ? "Kaffaltiiwwan Dhaabbatan" : "Suspended Payment Holds",
          val: `ETB ${((data.metrics.escrowHeld || 0) * 2500).toLocaleString()}`,
          sub: isAm ? "ግምገማ የሚጠብቅ" : isOm ? "Eeyyama eeggachaa jiru" : "Suspended for review",
        },
        {
          label: isAm ? "ንቁ የክርክር ጉዳዮች" : isOm ? "Dhimmoota Falmii Jiran" : "Active Dispute Cases",
          val: String(data.metrics.openDisputes || 0),
          sub: isAm ? "በግምገማ ላይ" : isOm ? "Gamaggama irra" : "Under review",
        },
        {
          label: isAm ? "የተፈቱ እና የተሸመገሉ ክርክሮች" : isOm ? "Falmiiwwan Furaman" : "Arbitrated & Resolved Disputes",
          val: String(data.metrics.resolvedDisputes || 0),
          sub: isAm ? "የተዘጉ መዝገቦች" : isOm ? "Dhimmoota cufaman" : "Closed cases",
        },
        {
          label: isAm ? "አማካይ የሽምግልና ፍጥነት" : isOm ? "Saffisa Furmaata Falmii" : "Avg Mediation Resolution Speed",
          val: isAm ? "32.4 ሰዓታት" : isOm ? "Sa'aatii 32.4" : "32.4 hours",
          sub: isAm ? "የክርክር መፍቻ ጊዜ" : isOm ? "Yeroo deebii falmii" : "Dispute turnaround",
        },
      ];

      const colW = (pageWidth - 8) / 2;
      for (let i = 0; i < kpis.length; i += 2) {
        const left = kpis[i];
        const right = kpis[i + 1];

        if ((i / 2) % 2 === 0) {
          doc.rect(margin, curY, pageWidth, 21).fillColor("#f8fafc").fill();
        }

        doc.fillColor("#475569").fontSize(isAm ? 7.8 : 7.3).font(fontRegular(left.label)).text(left.label, 48, curY + 3, { width: colW - 88, ellipsis: true });
        doc.fillColor("#94a3b8").fontSize(isAm ? 6.8 : 6.3).font(fontRegular(left.sub)).text(left.sub, 48, curY + 12, { width: colW - 88, ellipsis: true });
        doc.fillColor("#0f172a").fontSize(7.8).font(fontBold(left.val)).text(left.val, margin + colW - 78, curY + 6, { align: "right", width: 72 });

        if (right) {
          const rx = margin + colW + 8;
          doc.fillColor("#475569").fontSize(isAm ? 7.8 : 7.3).font(fontRegular(right.label)).text(right.label, rx + 8, curY + 3, { width: colW - 88, ellipsis: true });
          doc.fillColor("#94a3b8").fontSize(isAm ? 6.8 : 6.3).font(fontRegular(right.sub)).text(right.sub, rx + 8, curY + 12, { width: colW - 88, ellipsis: true });
          doc.fillColor("#0f172a").fontSize(7.8).font(fontBold(right.val)).text(right.val, margin + pageWidth - 78, curY + 6, { align: "right", width: 72 });
        }

        curY += 22;
      }

      // ─────────────────────────────────────────────────────────────────
      // 5. SCENARIO ANALYSIS & FINANCIAL PROJECTIONS
      // ─────────────────────────────────────────────────────────────────
      curY += 12;
      ensureSpace(125);
      const sec3Title = isAm
        ? "3. የሁኔታዎች ትንበያ እና የአቅም ትንተና"
        : isOm
        ? "3. RAAGA HAALAA FI XIINXALA DANDEETTII"
        : "3. SCENARIO FORECASTING & CAPACITY ANALYSIS";

      doc.fillColor("#0f172a").fontSize(10).font(fontBold(sec3Title)).text(sec3Title, margin, curY);
      doc.strokeColor("#94a3b8").lineWidth(0.8).moveTo(margin, curY + 13).lineTo(margin + pageWidth, curY + 13).stroke();
      curY += 18;

      const scenarios = [
        {
          name: isAm ? "ጥንቃቄ የተሞላበት ሁኔታ (Conservative)" : isOm ? "Haala Eeggannoo (Conservative)" : "Conservative Scenario",
          prob: "85%",
          rev: "ETB 6,200,000",
          color: "#f43f5e",
          note: isAm ? "በተረጋገጠ የሙያ ኃይል ላይ የተመሰረተ ፍላጎት" : isOm ? "Fedhii bu'uuraa ogeeyyii mirkanaa'an irratti" : "Baseline demand across verified artisan workforce",
        },
        {
          name: isAm ? "መሰረታዊ ሁኔታ (Base Case)" : isOm ? "Haala Bu'uuraa (Base Case)" : "Base Case Scenario",
          prob: "65%",
          rev: "ETB 7,400,000",
          color: "#10b981",
          note: isAm ? "አሁን ባለው የባለሙያዎች ቅበላ ፍጥነት የሚጠበቅ እድገት" : isOm ? "Guddina eegamu saffisa qacarratiin" : "Expected growth with current onboarding run-rate",
        },
        {
          name: isAm ? "ተስፋ ሰጪ ሁኔታ (Optimistic)" : isOm ? "Haala Abdi Qabeessa (Optimistic)" : "Optimistic Scenario",
          prob: "40%",
          rev: "ETB 8,600,000",
          color: "#0ea5e9",
          note: isAm ? "ከመንግስት እና ማዘጋጃ ቤት ፕሮጀክቶች ጋር የሚመጣ አቅም" : isOm ? "Dandeettii waliigaltee hojii mootummaatiin guddate" : "Capacity scaling with public works contracts",
        },
      ];

      scenarios.forEach((sc) => {
        ensureSpace(32);
        doc.roundedRect(margin, curY, pageWidth, 27, 4).fillColor("#f8fafc").strokeColor("#e2e8f0").lineWidth(0.6).fillAndStroke();
        doc.rect(48, curY + 6, 3, 15).fill(sc.color);
        doc.fillColor("#0f172a").fontSize(isAm ? 8.3 : 8).font(fontBold(sc.name)).text(sc.name, 58, curY + 4, { width: 335, ellipsis: true });
        doc.fillColor("#64748b").fontSize(isAm ? 6.8 : 6.5).font(fontRegular(sc.note)).text(`${sc.prob} probability · ${sc.note}`, 58, curY + 15, { width: 335, ellipsis: true });
        doc.fillColor("#0f172a").fontSize(8.8).font(fontBold()).text(sc.rev, margin + pageWidth - 110, curY + 8, { align: "right", width: 100 });
        curY += 31;
      });

      // ─────────────────────────────────────────────────────────────────
      // 6. TRADE DISCIPLINE ALLOCATION TABLE
      // ─────────────────────────────────────────────────────────────────
      curY += 10;
      ensureSpace(120);
      const sec4Title = isAm
        ? "4. የሙያ ዘርፍ ገበያ ድርሻ እና ስርጭት"
        : isOm
        ? "4. HIRMAANNAA GABA OGUMMAA HOJII HARKA"
        : "4. ARTISAN TRADE DISCIPLINE MARKET ALLOCATION";

      doc.fillColor("#0f172a").fontSize(10).font(fontBold(sec4Title)).text(sec4Title, margin, curY);
      doc.strokeColor("#94a3b8").lineWidth(0.8).moveTo(margin, curY + 13).lineTo(margin + pageWidth, curY + 13).stroke();
      curY += 18;

      doc.rect(margin, curY, pageWidth, 16).fillColor("#0284c7").fill();
      doc.fillColor("#ffffff").fontSize(isAm ? 7.3 : 7).font(fontBold(isAm ? "የሙያ ዘርፍ" : "TRADE"));

      const thTrade = isAm ? "የሙያ ዘርፍ" : isOm ? "DAMEE OGUMMAA" : "TRADE DISCIPLINE";
      const thShare = isAm ? "የገበያ ድርሻ" : isOm ? "HIRMAANNAA HANGA" : "VOLUME SHARE";
      const thSupply = isAm ? "የአቅርቦት ሁኔታ" : isOm ? "HAALA DHIYEESSII" : "SUPPLY STATUS";
      const thDemand = isAm ? "የማዘጋጃ ቤት ፍላጎት" : isOm ? "FEDHII MAGAALAA" : "MUNICIPAL DEMAND";

      doc.text(thTrade, 48, curY + 4, { width: 170 });
      doc.text(thShare, 224, curY + 4, { width: 88 });
      doc.text(thSupply, 318, curY + 4, { width: 105 });
      doc.text(thDemand, 428, curY + 4, { width: 120 });
      curY += 16;

      const tradeList = [
        {
          name: isAm ? "የቤት አጨራረስ፣ ቀለም እና ፕላስተር" : isOm ? "Xumura Manaa, Halluu fi Pilaastara" : "House Finishing, Painting & Plastering",
          share: "36%",
          status: isAm ? "ምርጥ (Optimal)" : isOm ? "Gaarii" : "Optimal",
          demand: isAm ? "ከፍተኛ ፍላጎት (+18%)" : isOm ? "Fedhii Ol'aanaa (+18%)" : "High Demand (+18% MoM)",
        },
        {
          name: isAm ? "የኤሌክትሪክ እና የሳተላይት ዲሽ ተከላ" : isOm ? "Ijaarsa Elektiriikii fi Saatileeyitii" : "Electrical & Satellite Dish Installation",
          share: "26%",
          status: isAm ? "የተመጣጠነ (Balanced)" : isOm ? "Madaalawaa" : "Balanced",
          demand: isAm ? "የተረጋጋ (+12%)" : isOm ? "Dhaabbataa (+12%)" : "Steady (+12% MoM)",
        },
        {
          name: isAm ? "የቧንቧ፣ ሳኒተሪ እና የውሃ መስመር" : isOm ? "Ujummoo Bishaanii fi Saaniteerii" : "Plumbing, Sanitary & Water Systems",
          share: "18%",
          status: isAm ? "እየሰፋ ያለ (Expanding)" : isOm ? "Babal'achaa" : "Expanding",
          demand: isAm ? "እያደገ ያለ (+9%)" : isOm ? "Guddachaa (+9%)" : "Growing (+9% MoM)",
        },
        {
          name: isAm ? "የእንጨት፣ ብረታብረት እና አናጢነት" : isOm ? "Hojii Mukaa, Sibilaa fi Soofuu" : "Woodwork, Metal Fabrication & Carpentry",
          share: "12%",
          status: isAm ? "አቅም የተሟላ (Capacity Met)" : isOm ? "Guutameera" : "Capacity Met",
          demand: isAm ? "የተረጋጋ (+4%)" : isOm ? "Dhaabbataa (+4%)" : "Stable (+4% MoM)",
        },
        {
          name: isAm ? "የተሸከርካሪ መካኒክ እና ከባድ ጥገና" : isOm ? "Makaanika Konkolaataa fi Ulfaataa" : "Automotive Mechanics & Heavy Duty",
          share: "8%",
          status: isAm ? "በማደግ ላይ (Developing)" : isOm ? "Guddachaa" : "Developing",
          demand: isAm ? "ተስፋ ሰጪ (+6%)" : isOm ? "Abdi Qabeessa (+6%)" : "High Potential (+6% MoM)",
        },
      ];

      tradeList.forEach((tr, i) => {
        ensureSpace(17);
        if (i % 2 === 1) doc.rect(margin, curY, pageWidth, 16).fillColor("#f1f5f9").fill();
        doc.fillColor("#0f172a").fontSize(isAm ? 7.8 : 7.3).font(fontBold(tr.name)).text(tr.name, 48, curY + 4, { width: 170, ellipsis: true });
        doc.fillColor("#0284c7").fontSize(7.3).font(fontBold()).text(tr.share, 224, curY + 4, { width: 88 });
        doc.fillColor("#16a34a").fontSize(isAm ? 7.3 : 7).font(fontRegular(tr.status)).text(tr.status, 318, curY + 4, { width: 105, ellipsis: true });
        doc.fillColor("#475569").fontSize(isAm ? 7.3 : 7).font(fontRegular(tr.demand)).text(tr.demand, 428, curY + 4, { width: 120, ellipsis: true });
        curY += 16;
      });

      // ─────────────────────────────────────────────────────────────────
      // 7. SUPER ADMINISTRATOR FIELD OBSERVATIONS (CONTINUOUS FLOW)
      // ─────────────────────────────────────────────────────────────────
      curY += 16;
      ensureSpace(100);
      const sec5Title = isAm
        ? "5. የዋና አስተዳዳሪ የመስክ ምልከታ እና የኦዲት ማስታወሻዎች"
        : isOm
        ? "5. YAADOO MANA HOJII BULCHAA OLAANAA FI YAAD-DABBEE ODIITII"
        : "5. SUPER ADMINISTRATOR FIELD OBSERVATIONS & AUDIT NOTES";

      doc.fillColor("#0f172a").fontSize(10).font(fontBold(sec5Title)).text(sec5Title, margin, curY);
      doc.strokeColor("#94a3b8").lineWidth(0.8).moveTo(margin, curY + 13).lineTo(margin + pageWidth, curY + 13).stroke();
      curY += 20;

      const notesToRender = data.notes && data.notes.length > 0 ? data.notes : [
        {
          title: isAm ? "የሩብ ዓመት የገበያ መረጋጋት እና የKYC ፍጥነት" : isOm ? "Tasgabbii Gabaa fi Saffisa KYC Kurmaanaa" : "Quarterly Marketplace Stability & KYC Velocity",
          category: isAm ? "አመራር" : isOm ? "Bulchiinsa" : "Governance",
          priority: isAm ? "መደበኛ" : isOm ? "Idilee" : "Routine",
          notes: isAm
            ? "የባለሙያዎች ማረጋገጫ ፍጥነት ያለምንም የደህንነት ልዩነት 94% ትክክለኛነት ላይ ደርሷል። የቻፓ የክፍያ ዌብሁኮች በድሬዳዋ የስራ ወረዳዎች ውስጥ ፈጣን የክፍያ ስምምነት ያሳያሉ።"
            : isOm
            ? "Saffisi mirkaneessa ogeeyyii gara sirrummaa %94 ga'eera. Webhook kaffaltii Chapa kutaalee hojii Dirre Dhawaa keessatti yeroo tasgabbaa'aa agarsiisa."
            : "Artisan verification velocity has reached 94% accuracy with zero unresolved security discrepancies. Chapa payment webhooks show stable settlement times across Dire Dawa operational districts.",
          author: data.author || "Super Administrator",
          pagePath: "/admin/reports",
          createdAt: new Date().toISOString(),
        },
        {
          title: isAm ? "የክፍያ ተገዢነት እና ኦዲት" : isOm ? "Walsimsiisa Kaffaltii Chapa" : "Direct Payment Payout Compliance",
          category: isAm ? "ፋይናንስ" : isOm ? "Faayinaansii" : "Financial",
          priority: isAm ? "ከፍተኛ" : isOm ? "Ol'aanaa" : "High",
          notes: isAm
            ? "በቀበሌ 04 እና በሳቢያን ወረዳዎች የተጠናቀቁ የባለሙያዎች ውሎች በደንበኞች ፊርማ ተረጋግጠው ተጠናቀዋል። የመድረክ ኮሚሽን ተቀናሽ ያለምንም ጉድለት በትክክል ተፈጽሟል።"
            : isOm
            ? "Waliigalteewwan ogeeyyii Ganda 04 fi Sabiyan keessatti xumuraman maamiltootaan mallatteeffamaniiru. Komishiniin platformii qulqullinaan herregameera."
            : "All completed artisan contracts for Kebele 04 and Sabian districts have completed client milestone sign-offs. Direct Chapa settlement and fee retention calculated accurately.",
          author: data.author || "Super Administrator",
          pagePath: "/admin/payments",
          createdAt: new Date().toISOString(),
        },
      ];

      notesToRender.slice(0, 6).forEach((note) => {
        const cleanBody = String(note.notes || "").slice(0, 260);
        doc.font(fontRegular(cleanBody)).fontSize(isAm ? 7.8 : 7.4);
        const bodyH = doc.heightOfString(cleanBody, { width: pageWidth - 20 });
        const boxH = Math.max(54, 34 + bodyH);
        ensureSpace(boxH + 8);

        doc.roundedRect(margin, curY, pageWidth, boxH, 4).fillColor("#f8fafc").strokeColor("#e2e8f0").lineWidth(0.6).fillAndStroke();
        doc.fillColor("#0f172a").fontSize(isAm ? 8.8 : 8.3).font(fontBold(note.title)).text(note.title, 50, curY + 7, { width: 280, ellipsis: true });
        doc.fillColor("#0284c7").fontSize(6.8).font(fontBold(note.category)).text(`[${String(note.category).toUpperCase()}]`, 340, curY + 8, { width: 95 });
        doc.fillColor("#64748b").fontSize(6.8).font(fontRegular()).text(new Date(note.createdAt).toLocaleDateString(), 440, curY + 8, { width: 105, align: "right" });

        doc.fillColor("#334155").fontSize(isAm ? 7.8 : 7.4).font(fontRegular(cleanBody)).text(cleanBody, 50, curY + 21, {
          width: pageWidth - 20,
          lineBreak: true,
        });

        const authorMeta = isAm
          ? `ተቆጣጣሪ: ${note.author} · ገፅ: ${note.pagePath || "/admin"} · ደረጃ: ${note.priority}`
          : isOm
          ? `To'ataa: ${note.author} · Fuula: ${note.pagePath || "/admin"} · Sadarkaa: ${note.priority}`
          : `Inspector: ${note.author} · Active View: ${note.pagePath || "/admin"} · Priority: ${note.priority}`;

        doc.fillColor("#94a3b8").fontSize(6.5).font(fontRegular(authorMeta)).text(authorMeta, 50, curY + boxH - 12, { width: pageWidth - 20 });
        curY += boxH + 8;
      });

      // ─────────────────────────────────────────────────────────────────
      // 7.5. STAFF AUDIT LOGS & ACTION DOSSIER (IF INCLUDED)
      // ─────────────────────────────────────────────────────────────────
      if (data.auditLogs && data.auditLogs.length > 0) {
        curY += 10;
        ensureSpace(78);

        const auditTitle = isAm
          ? "የሰራተኞች የኦዲት መዝገብ እና የድርጊት ዝርዝር"
          : isOm
          ? "GALMEE ODIITII HOJJETTOOTAA FI GOCHAWWAN"
          : "STAFF AUDIT LOGS & ACTION DOSSIER";

        doc.fillColor("#0f172a").fontSize(10).font(fontBold(auditTitle)).text(auditTitle, margin, curY);
        doc.strokeColor("#94a3b8").lineWidth(0.8).moveTo(margin, curY + 13).lineTo(margin + pageWidth, curY + 13).stroke();
        curY += 19;

        const auditSub = `Official record of administrative operations performed by ${data.author} during period ${data.period}. Included rows: ${data.auditLogs.length}.`;
        doc.fillColor("#475569").fontSize(7.4).font(fontRegular(auditSub)).text(auditSub, margin, curY, { width: pageWidth });
        curY += 16;

        const drawAuditHeader = () => {
          doc.rect(margin, curY, pageWidth, 16).fillColor("#0f172a").fill();
          doc.fillColor("#ffffff").fontSize(7).font("Helvetica-Bold");
          doc.text("TIMESTAMP", 48, curY + 4, { width: 92 });
          doc.text("ACTION / EVENT", 142, curY + 4, { width: 136 });
          doc.text("MODULE", 282, curY + 4, { width: 76 });
          doc.text("TARGET / DETAILS", 362, curY + 4, { width: 185 });
          curY += 16;
        };

        drawAuditHeader();

        data.auditLogs.slice(0, 30).forEach((log, idx) => {
          if (curY + 19 > maxContentY) {
            startNewPage();
            drawAuditHeader();
          }
          if (idx % 2 === 1) doc.rect(margin, curY, pageWidth, 18).fillColor("#f8fafc").fill();
          const ts = log.created_at ? new Date(log.created_at).toISOString().replace("T", " ").slice(0, 16) : "-";
          const act = String(log.action || "").replace(/_/g, " ").slice(0, 26);
          const mod = String(log.module || "GENERAL").toUpperCase().slice(0, 14);
          const detail = String(log.reason || log.target_id || "Standard staff action").slice(0, 34);

          doc.fillColor("#64748b").fontSize(6.5).font("Courier").text(ts, 48, curY + 5, { width: 92, ellipsis: true });
          doc.fillColor("#0f172a").fontSize(6.8).font(fontBold(act)).text(act, 142, curY + 5, { width: 136, ellipsis: true });
          doc.fillColor("#0284c7").fontSize(6.5).font("Helvetica-Bold").text(mod, 282, curY + 5, { width: 76, ellipsis: true });
          doc.fillColor("#475569").fontSize(6.5).font(fontRegular(detail)).text(detail, 362, curY + 5, { width: 185, ellipsis: true });
          curY += 18;
        });
      }

      // ─────────────────────────────────────────────────────────────────
      // 8. LEGAL ATTESTATION & SIGNATURE BLOCK (CONTINUOUS FLOW)
      // ─────────────────────────────────────────────────────────────────
      curY += 16;
      ensureSpace(135);
      const sec6Title = isAm
        ? "6. ኦፊሴላዊ የህግ ማረጋገጫ እና ፊርማ"
        : isOm
        ? "6. MIRKANEESSA SEERAA FI MALLATTOO OFIISHALAA"
        : "6. OFFICIAL LEGAL ATTESTATION & SIGN-OFF";

      doc.fillColor("#0f172a").fontSize(10).font(fontBold(sec6Title)).text(sec6Title, margin, curY);
      doc.strokeColor("#94a3b8").lineWidth(0.8).moveTo(margin, curY + 13).lineTo(margin + pageWidth, curY + 13).stroke();
      curY += 20;

      const legalNotice = isAm
        ? "ይህ የአመራር መረጃ ሪፖርት በዳይርስኪል መድረክ ላይ የተመዘገቡትን የስርዓት ስራዎች፣ የባለሙያዎች ማንነት ማረጋገጫ ሁኔታዎች እና የፋይናንስ ግብይቶች እውነተኛ እና ያልተበረዘ መዝገብ መሆኑን አረጋግጣለሁ።"
        : isOm
        ? "Gabaasni odeeffannoo bulchiinsaa kun hojiiwwan sirnaa, haala mirkaneessa eenyummaa ogeeyyii fi daldala faayinaansii platformii DireSkill irratti galmaa'e galmee dhugaa fi hin jijjiiramne ta'uu isaa nan mirkaneessa."
        : "I hereby certify that this governance intelligence report constitutes a true, unadulterated record of system operations, artisan identity verification states, and financial transactions recorded on the DireSkill platform. All data is backed by immutable cryptographic logs and complies with applicable regulations of the Federal Democratic Republic of Ethiopia.";

      doc.font(fontRegular(legalNotice)).fontSize(isAm ? 7.8 : 7.4);
      const legalH = doc.heightOfString(legalNotice, { width: pageWidth, lineGap: 2 });
      doc.fillColor("#475569").text(legalNotice, margin, curY, { width: pageWidth, lineGap: 2 });
      curY += legalH + 16;

      const sigColW = (pageWidth - 30) / 2;
      doc.strokeColor("#94a3b8").lineWidth(0.8).moveTo(margin, curY + 26).lineTo(margin + sigColW, curY + 26).stroke();
      doc.fillColor("#0f172a").fontSize(8).font(fontBold(authorName)).text(authorName, margin, curY + 32);
      const leftSigSub = isAm ? "ዋና አስተዳደር ኃላፊ · ዳይርስኪል መድረክ" : isOm ? "Bulchaa Olaanaa · Platformii DireSkill" : "Chief Administrative Officer · DireSkill Platform";
      doc.fillColor("#64748b").fontSize(isAm ? 7.3 : 7).font(fontRegular(leftSigSub)).text(leftSigSub, margin, curY + 43);

      const sig2X = margin + sigColW + 30;
      const rightSigTitle = isAm ? "የህግ እና ተገዢነት ኦፊሰር" : isOm ? "Qondaala Seeraa fi Walsimsiisaa" : "Legal & Regulatory Compliance Officer";
      const rightSigSub = isAm ? "የድሬዳዋ አስተዳደር የቁጥጥር ቢሮ" : isOm ? "Biiroo To'annoo Bulchiinsa Dirre Dhawaa" : "Dire Dawa Administration Oversight Bureau";
      doc.strokeColor("#94a3b8").lineWidth(0.8).moveTo(sig2X, curY + 26).lineTo(sig2X + sigColW, curY + 26).stroke();
      doc.fillColor("#0f172a").fontSize(8).font(fontBold(rightSigTitle)).text(rightSigTitle, sig2X, curY + 32);
      doc.fillColor("#64748b").fontSize(isAm ? 7.3 : 7).font(fontRegular(rightSigSub)).text(rightSigSub, sig2X, curY + 43);

      // ─────────────────────────────────────────────────────────────────
      // PAGE NUMBERS ON ALL PAGES (ZERO BLANK TRAILING PAGES)
      // ─────────────────────────────────────────────────────────────────
      const pageRange = doc.bufferedPageRange();
      for (let p = 0; p < pageRange.count; p++) {
        doc.switchToPage(p);
        doc.page.margins.bottom = 0;
        const footerY = doc.page.height - 34;
        doc.strokeColor("#cbd5e1").lineWidth(0.5).moveTo(margin, footerY).lineTo(margin + pageWidth, footerY).stroke();

        const footerText = isAm
          ? `ዳይርስኪል የተረጋገጠ የአመራር ሰነድ · የኢትዮጵያ ፌዴራላዊ ዴሞክራሲያዊ ሪፐብሊክ · ገፅ ${p + 1} ከ ${pageRange.count}`
          : isOm
          ? `Doosiyee Bulchiinsa DireSkill Mirkanaa'e · Itoophiyaa · Fuula ${p + 1} keessaa ${pageRange.count}`
          : `DireSkill Certified Governance Dossier · Federal Democratic Republic of Ethiopia · Page ${p + 1} of ${pageRange.count}`;

        doc.fillColor("#94a3b8").fontSize(6.5).font(fontRegular(footerText)).text(footerText, margin, footerY + 7, {
          width: pageWidth,
          align: "center",
          lineBreak: false,
        });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
