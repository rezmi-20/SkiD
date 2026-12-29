/**
 * Deterministic chat-safety rules (no AI provider needed).
 * Flags attempts to move payment or contact off SkiD, where payment
 * protection and dispute evidence are lost. Used inline in chat before
 * sending and by the AI assistant's chat mode.
 */
export interface ChatSafetyFlag {
  code: "off_platform_payment" | "direct_transfer" | "contact_sharing";
  message: string;
}

const RULES: Array<{ code: ChatSafetyFlag["code"]; pattern: RegExp; message: string }> = [
  {
    code: "off_platform_payment",
    pattern: /\b(pay|send|transfer)\b[^.]{0,40}\b(outside|directly|telebirr|cbe|bank|account|cash)\b/i,
    message: "Paying outside SkiD removes payment protection and dispute cover.",
  },
  {
    code: "direct_transfer",
    pattern: /\b(telebirr|cbe birr|bank account|account number|send (me )?the money)\b/i,
    message: "Direct transfers cannot be held, refunded or disputed through SkiD.",
  },
  {
    code: "contact_sharing",
    pattern: /(\+?251|0)[79]\d{8}\b|[\w.+-]+@[\w-]+\.[\w.]+/,
    message: "Sharing phone or email moves the conversation off SkiD, where there is no record for a dispute.",
  },
];

export function detectChatSafety(text: string): ChatSafetyFlag[] {
  const flags: ChatSafetyFlag[] = [];
  for (const rule of RULES) {
    if (rule.pattern.test(text) && !flags.some((f) => f.code === rule.code)) {
      flags.push({ code: rule.code, message: rule.message });
    }
  }
  return flags;
}
