/**
 * Deterministic chat-safety rules (no AI provider needed).
 * Flags attempts to move payment or contact off SkiD, where payment
 * protection and dispute evidence are lost.
 */
export interface ChatSafetyFlag {
  code: "off_platform_payment" | "direct_transfer" | "contact_sharing";
  message: string;
}

const MESSAGES: Record<"en" | "am" | "om", Record<ChatSafetyFlag["code"], string>> = {
  en: {
    off_platform_payment: "Paying outside SkiD removes payment protection and dispute cover.",
    direct_transfer: "Direct transfers cannot be held, refunded or disputed through SkiD.",
    contact_sharing: "Sharing phone or email moves the conversation off SkiD, where there is no record for a dispute.",
  },
  am: {
    off_platform_payment: "ከSkiD ውጭ መክፈል የክፍያ ጥበቃን እና የክርክር ሽፋንን ያስቀራል።",
    direct_transfer: "ቀጥታ የገንዘብ ዝውውሮች በSkiD በኩል ሊያዙ፣ ሊመለሱ ወይም ሊከራከሩ አይችሉም።",
    contact_sharing: "ስልክ ወይም ኢሜይል ማጋራት ውይይቱን ከSkiD ውጭ ያወጣል፤ ለክርክር መረጃ አይኖርም።",
  },
  om: {
    off_platform_payment: "SkiD ala kaffaluun eegumsa kaffaltii fi falmii ni balleessa.",
    direct_transfer: "Ergamni kallattiin SkiD keessatti hin qabamu, hin deebi'u, falmiifis hin oolu.",
    contact_sharing: "Bilbila ykn imeelii qooduun haasawicha SkiD ala baasa; ragaan falmii hin jiraatu.",
  },
};

const RULES: Array<{ code: ChatSafetyFlag["code"]; pattern: RegExp }> = [
  {
    code: "off_platform_payment",
    pattern: /\b(pay|send|transfer)\b[^.]{0,40}\b(outside|directly|telebirr|cbe|bank|account|cash)\b/i,
  },
  {
    code: "direct_transfer",
    pattern: /\b(telebirr|cbe birr|bank account|account number|send (me )?the money)\b/i,
  },
  {
    code: "contact_sharing",
    pattern: /(\+?251|0)[79]\d{8}\b|[\w.+-]+@[\w-]+\.[\w.]+/,
  },
];

export function detectChatSafety(text: string, language: "en" | "am" | "om" = "en"): ChatSafetyFlag[] {
  const dict = MESSAGES[language] || MESSAGES.en;
  const flags: ChatSafetyFlag[] = [];
  for (const rule of RULES) {
    if (rule.pattern.test(text) && !flags.some((f) => f.code === rule.code)) {
      flags.push({ code: rule.code, message: dict[rule.code] });
    }
  }
  return flags;
}
