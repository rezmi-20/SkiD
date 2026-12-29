export interface SendAdminOtpEmailInput {
  to: string;
  fullName?: string | null;
  employeeId: string;
  temporaryPassword: string;
  expiresIn: string;
  loginUrl: string;
}

export interface SendAdminOtpEmailResult {
  sent: boolean;
  provider: "resend" | "brevo" | "none";
  reason?: string;
}

function buildAdminOtpEmailContent(input: SendAdminOtpEmailInput) {
  const safeName = (input.fullName || input.employeeId).trim();
  const subject = `DireSkill Admin One-Time Password (${input.employeeId})`;
  const text = [
    `Hello ${safeName},`,
    "",
    `The Super Administrator has reset your DireSkill Staff Portal password.`,
    "",
    `Employee ID: ${input.employeeId}`,
    `One-Time Password: ${input.temporaryPassword}`,
    `Expires In: ${input.expiresIn}`,
    "",
    `Next steps:`,
    `1. Sign in at ${input.loginUrl} using your Employee ID/Work Email and the one-time password above.`,
    `2. Set a new strong password when prompted (you cannot continue until you change it).`,
    `3. Sign in again with your new password to access your admin workspace.`,
    "",
    `If you did not request this reset, report it immediately to your Super Administrator.`,
  ].join("\n");

  const html = `
    <div style="font-family: Inter, Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; color: #111827; background: #ffffff;">
      <h2 style="margin: 0 0 12px; font-size: 20px;">DireSkill Staff Portal — Password Reset</h2>
      <p style="margin: 0 0 16px; font-size: 14px; color: #374151;">Hello ${safeName}, the Super Administrator has issued a one-time password for your staff account.</p>
      <div style="background: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 12px; padding: 16px; margin-bottom: 16px;">
        <p style="margin: 0 0 6px; font-size: 12px; color: #6b7280; text-transform: uppercase;">Employee ID</p>
        <p style="margin: 0 0 12px; font-family: monospace; font-size: 15px; font-weight: 700;">${input.employeeId}</p>
        <p style="margin: 0 0 6px; font-size: 12px; color: #6b7280; text-transform: uppercase;">One-Time Password (Expires in ${input.expiresIn})</p>
        <p style="margin: 0; font-family: monospace; font-size: 16px; font-weight: 700; word-break: break-all;">${input.temporaryPassword}</p>
      </div>
      <ol style="margin: 0 0 16px; padding-left: 20px; font-size: 13px; color: #374151; line-height: 1.6;">
        <li>Sign in at <a href="${input.loginUrl}" style="color: #0066cc;">${input.loginUrl}</a> using the one-time password above.</li>
        <li>Set your new personal password when prompted.</li>
        <li>Log in again with your new password to access your admin dashboard.</li>
      </ol>
    </div>
  `;

  return { subject, text, html };
}

export async function sendAdminOneTimePasswordEmail(
  input: SendAdminOtpEmailInput,
): Promise<SendAdminOtpEmailResult> {
  const { subject, text, html } = buildAdminOtpEmailContent(input);

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail =
    process.env.ADMIN_MAIL_FROM?.trim() ||
    process.env.MAIL_FROM?.trim() ||
    "DireSkill Security <onboarding@resend.dev>";

  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [input.to],
          subject,
          text,
          html,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        return { sent: true, provider: "resend" };
      }
      const errBody = await res.text().catch(() => "");
      console.warn("[ADMIN_MAIL_RESEND_FAILED]", res.status, errBody.slice(0, 200));
      return {
        sent: false,
        provider: "resend",
        reason: `Email delivery returned status ${res.status}.`,
      };
    } catch (err) {
      console.warn("[ADMIN_MAIL_RESEND_ERROR]", err instanceof Error ? err.message : "UnknownError");
      return {
        sent: false,
        provider: "resend",
        reason: "Could not reach email delivery service.",
      };
    }
  }

  const brevoKey = process.env.BREVO_API_KEY?.trim();
  if (brevoKey) {
    try {
      const senderEmail = process.env.ADMIN_MAIL_FROM?.trim() || process.env.MAIL_FROM?.trim() || "no-reply@direskill.com";
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: { name: "DireSkill Security", email: senderEmail },
          to: [{ email: input.to, name: input.fullName || input.employeeId }],
          subject,
          textContent: text,
          htmlContent: html,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        return { sent: true, provider: "brevo" };
      }
      return {
        sent: false,
        provider: "brevo",
        reason: `Email delivery returned status ${res.status}.`,
      };
    } catch {
      return {
        sent: false,
        provider: "brevo",
        reason: "Could not reach email delivery service.",
      };
    }
  }

  return {
    sent: false,
    provider: "none",
    reason: "Configure RESEND_API_KEY (or BREVO_API_KEY) + ADMIN_MAIL_FROM in environment variables for automatic email delivery.",
  };
}
