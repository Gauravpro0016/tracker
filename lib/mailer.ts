import nodemailer from "nodemailer";

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export function isSmtpConfigured(): boolean {
  const host = (process.env.SMTP_HOST || "").trim();
  const user = (process.env.SMTP_USER || "").trim();
  const pass = (process.env.SMTP_PASS || "").trim();
  return Boolean(host && user && pass);
}

function createTransporter() {
  const host = (process.env.SMTP_HOST || "").trim();
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === "true"
      : port === 465;

  const user = (process.env.SMTP_USER || "").trim();
  const pass = (process.env.SMTP_PASS || "").trim();

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user,
      pass,
    },
    tls: {
      rejectUnauthorized: process.env.NODE_ENV === "production",
    },
  });
}

export async function sendMail({
  to,
  subject,
  html,
  text,
}: SendMailOptions): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  if (!isSmtpConfigured()) {
    return {
      sent: false,
      error: "SMTP is not configured (missing SMTP_HOST, SMTP_USER, or SMTP_PASS)",
    };
  }

  try {
    const transporter = createTransporter();
    const from =
      (process.env.SMTP_FROM || "").trim() ||
      `FocusDesk <${(process.env.SMTP_USER || "").trim()}>`;

    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });

    return { sent: true, messageId: info.messageId };
  } catch (err: any) {
    console.error("[SMTP] Email delivery failed:", err);
    return {
      sent: false,
      error: err?.message || "Failed to send email via SMTP",
    };
  }
}

export async function sendPasswordResetEmail(params: {
  to: string;
  name?: string;
  resetUrl: string;
}) {
  const { to, name, resetUrl } = params;
  const greeting = name ? `Hi ${name},` : "Hello,";

  const text = `${greeting}

We received a request to reset the password for your FocusDesk account.

Reset your password using the link below (valid for 1 hour):
${resetUrl}

If you didn't request this change, you can safely ignore this email—your password will remain unchanged.

— FocusDesk • Focus Better, Achieve Better`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset Your FocusDesk Password</title>
</head>
<body style="margin:0;padding:0;background-color:#050505;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#ffffff;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#050505;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#0d0d0d;border:1px solid #262626;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px 20px;border-bottom:1px solid #1c1c1c;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="width:36px;height:36px;background-color:#ffffff;color:#000000;border-radius:10px;text-align:center;font-weight:900;font-size:15px;line-height:36px;">FD</td>
                  <td style="padding-left:12px;">
                    <div style="font-size:16px;font-weight:700;color:#ffffff;">FocusDesk</div>
                    <div style="font-size:11px;color:#a3a3a3;letter-spacing:0.4px;">Focus Better, Achieve Better</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#ffffff;">Reset your password</h1>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#d4d4d4;">
                ${greeting}<br/>
                We received a request to reset the password for your FocusDesk account. Click the button below to choose a new password.
              </p>
              <div style="margin:26px 0;">
                <a href="${resetUrl}" target="_blank" style="display:inline-block;padding:13px 26px;background-color:#ffffff;color:#000000;text-decoration:none;font-weight:700;font-size:14px;border-radius:12px;">
                  Reset Password
                </a>
              </div>
              <p style="margin:0 0 12px;font-size:12px;line-height:1.6;color:#8a8a8a;">
                This link will expire in <strong style="color:#e5e5e5;">1 hour</strong>. If the button above doesn't work, copy and paste this link into your browser:
              </p>
              <p style="margin:0 0 20px;font-size:11px;line-height:1.5;color:#a78bfa;word-break:break-all;background:#141414;padding:10px 12px;border-radius:10px;border:1px solid #262626;">
                ${resetUrl}
              </p>
              <p style="margin:0;font-size:12px;color:#737373;">
                If you didn't request a password reset, you can safely ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#080808;border-top:1px solid #1c1c1c;font-size:11px;color:#737373;">
              FocusDesk • Minimalist Study Tracker &amp; AI Study Coach
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  return sendMail({
    to,
    subject: "Reset your FocusDesk password",
    html,
    text,
  });
}

export async function sendWeeklyReportEmail(params: {
  to: string;
  name: string;
  reportUrl: string;
  weekLabel: string;
  totalHours: number;
  totalSessions: number;
  consistencyScore: number;
  grade: string;
  currentStreak: number;
  topSubject: string;
  weekPercentChange: number;
  summaryText: string;
}) {
  const {
    to,
    name,
    reportUrl,
    weekLabel,
    totalHours,
    totalSessions,
    consistencyScore,
    grade,
    currentStreak,
    topSubject,
    weekPercentChange,
    summaryText,
  } = params;

  const deltaLabel =
    weekPercentChange >= 0 ? `+${weekPercentChange}% vs last week` : `${weekPercentChange}% vs last week`;

  const text = `Hi ${name},

Here is your FocusDesk Weekly Study Report (${weekLabel}):
- Total Study Time: ${totalHours} hours (${deltaLabel})
- Completed Sessions: ${totalSessions}
- Consistency Score: ${consistencyScore}/100 (Grade ${grade})
- Active Streak: ${currentStreak} days
- Top Subject: ${topSubject}

Summary:
${summaryText}

View full interactive report: ${reportUrl}

— FocusDesk • Focus Better, Achieve Better`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>FocusDesk Weekly Study Report</title></head>
<body style="margin:0;padding:0;background-color:#050505;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#ffffff;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#050505;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#0d0d0d;border:1px solid #262626;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:26px 30px;border-bottom:1px solid #1c1c1c;">
              <div style="font-size:16px;font-weight:800;color:#ffffff;">FocusDesk Weekly Study Report</div>
              <div style="font-size:12px;color:#a3a3a3;margin-top:4px;">${weekLabel} • Focus Better, Achieve Better</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 30px;">
              <p style="margin:0 0 18px;font-size:14px;color:#d4d4d4;">
                Hi <strong style="color:#ffffff;">${name}</strong>, here is how your deep work stacked up this week:
              </p>
              <table role="presentation" width="100%" cellspacing="8" cellpadding="0" style="margin:0 -8px 20px;">
                <tr>
                  <td width="50%" style="background:#141414;border:1px solid #262626;border-radius:14px;padding:14px;">
                    <div style="font-size:10px;text-transform:uppercase;color:#8a8a8a;">Focus Hours</div>
                    <div style="font-size:22px;font-weight:800;color:#ffffff;margin-top:4px;">${totalHours}h</div>
                    <div style="font-size:11px;color:${weekPercentChange >= 0 ? "#34d399" : "#fbbf24"};margin-top:2px;">${deltaLabel}</div>
                  </td>
                  <td width="50%" style="background:#141414;border:1px solid #262626;border-radius:14px;padding:14px;">
                    <div style="font-size:10px;text-transform:uppercase;color:#8a8a8a;">Consistency</div>
                    <div style="font-size:22px;font-weight:800;color:#a78bfa;margin-top:4px;">Grade ${grade}</div>
                    <div style="font-size:11px;color:#a3a3a3;margin-top:2px;">${consistencyScore}/100 score</div>
                  </td>
                </tr>
                <tr>
                  <td width="50%" style="background:#141414;border:1px solid #262626;border-radius:14px;padding:14px;">
                    <div style="font-size:10px;text-transform:uppercase;color:#8a8a8a;">Active Streak</div>
                    <div style="font-size:18px;font-weight:700;color:#fbbf24;margin-top:4px;">${currentStreak} days</div>
                  </td>
                  <td width="50%" style="background:#141414;border:1px solid #262626;border-radius:14px;padding:14px;">
                    <div style="font-size:10px;text-transform:uppercase;color:#8a8a8a;">Top Subject</div>
                    <div style="font-size:16px;font-weight:700;color:#ffffff;margin-top:4px;">${topSubject}</div>
                  </td>
                </tr>
              </table>
              <div style="background:#141414;border:1px solid #262626;border-radius:14px;padding:16px;margin-bottom:22px;">
                <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#a78bfa;margin-bottom:6px;">Weekly Coach Summary</div>
                <p style="margin:0;font-size:13px;line-height:1.6;color:#d4d4d4;">${summaryText}</p>
              </div>
              <a href="${reportUrl}" target="_blank" style="display:inline-block;padding:12px 24px;background-color:#ffffff;color:#000000;text-decoration:none;font-weight:700;font-size:13px;border-radius:12px;">
                Open Full Weekly Report
              </a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  return sendMail({
    to,
    subject: `Your FocusDesk Weekly Study Report (${weekLabel})`,
    html,
    text,
  });
}
