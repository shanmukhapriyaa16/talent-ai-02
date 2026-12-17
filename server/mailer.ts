import nodemailer from 'nodemailer';

export function isEmailConfigured(): boolean {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  return Boolean(host && user && pass);
}

export interface StatusEmailPayload {
  to: string;
  candidateName: string;
  subject: string;
  headline: string;
  bodyText: string;
}

export async function sendCandidateStatusEmail(
  payload: StatusEmailPayload
): Promise<{ sent: boolean; reason?: string }> {
  if (!isEmailConfigured()) {
    return { sent: false, reason: 'email_not_configured' };
  }
  if (!payload.to || payload.to === 'Not detected' || !payload.to.includes('@')) {
    return { sent: false, reason: 'invalid_recipient' };
  }

  try {
    const port = Number(process.env.SMTP_PORT || 587);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });

    const from = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER!.trim();
    await transporter.sendMail({
      from: `"TalentAI Recruitment" <${from}>`,
      to: payload.to,
      subject: payload.subject,
      text: `Hello ${payload.candidateName},\n\n${payload.headline}\n\n${payload.bodyText}\n\n— TalentAI Recruitment Team`,
    });

    return { sent: true };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'smtp_error';
    return { sent: false, reason };
  }
}
