// Mass-email layout, matched to the collegedanceprep.com redesign: ink-dark frame,
// pink / soft-pink / cyan accents, Anton headlines and Open Sans body. Kept free of
// server-only imports so it can be rendered in a script for previews.

const INK = "#14121a"
const PINK = "#f21890"
const PINK_SOFT = "#faafd8"
const CYAN = "#0dc4e0"
const DISPLAY = "Anton, Impact, 'Arial Narrow Bold', 'Haettenschweiler', sans-serif"
const SANS = "'Open Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string))

export type EmailButton = { label: string; url: string }

/** An optional call-to-action button. Only a label plus a web or mail link counts; anything else is dropped. */
export function cleanButton(label?: string, url?: string): EmailButton | null {
  const l = (label ?? "").trim().slice(0, 40)
  const u = (url ?? "").trim()
  if (!l || !u || !/^(https?:\/\/|mailto:)/i.test(u)) return null
  try { new URL(u) } catch { return null }
  return { label: l, url: u }
}

export function brandedEmail({ subject, body, unsubscribeUrl, replyTo, button }: { subject: string; body: string; unsubscribeUrl: string | null; replyTo: string; button?: EmailButton | null }) {
  const year = new Date().getFullYear()
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${esc(subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Open+Sans:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  @media only screen and (max-width:620px) {
    .wrap { width:100% !important }
    .pad { padding-left:22px !important; padding-right:22px !important }
    .headline { font-size:34px !important; line-height:1.05 !important }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${INK};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${INK};">
  <tr><td align="center" style="padding:28px 12px 40px">
    <table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;">

      <!-- header -->
      <tr><td class="pad" style="background:${INK};padding:8px 36px 0;">
        <div style="font-family:${SANS};font-size:12px;font-weight:700;letter-spacing:0.32em;text-transform:uppercase;color:#ffffff;">College Dance Prep</div>
      </td></tr>
      <tr><td style="background:${INK};padding:18px 36px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;"><tr>
          <td width="50%" height="4" bgcolor="${PINK}" style="width:50%;height:4px;line-height:4px;font-size:4px;background:${PINK};">&nbsp;</td>
          <td width="25%" height="4" bgcolor="${PINK_SOFT}" style="width:25%;height:4px;line-height:4px;font-size:4px;background:${PINK_SOFT};">&nbsp;</td>
          <td width="25%" height="4" bgcolor="${CYAN}" style="width:25%;height:4px;line-height:4px;font-size:4px;background:${CYAN};">&nbsp;</td>
        </tr></table>
      </td></tr>
      <tr><td class="pad" style="background:${INK};padding:30px 36px 36px;">
        <div class="headline" style="font-family:${DISPLAY};font-size:44px;line-height:1.02;font-weight:400;text-transform:uppercase;color:#ffffff;letter-spacing:0.01em;">${esc(subject)}</div>
      </td></tr>

      <!-- message -->
      <tr><td class="pad" style="background:#ffffff;padding:34px 36px 20px;border-radius:24px 24px 0 0;font-family:${SANS};color:${INK};">
        ${body}
        ${button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px;"><tr>
          <td style="background:${PINK};border-radius:999px;">
            <a href="${esc(button.url)}" style="display:inline-block;padding:13px 28px;font-family:${SANS};font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">${esc(button.label)}</a>
          </td>
        </tr></table>` : ""}
      </td></tr>

      <!-- footer -->
      <tr><td class="pad" style="background:#0d0b12;padding:30px 36px 32px;border-radius:0 0 24px 24px;text-align:center;">
        <div style="font-family:${DISPLAY};font-size:26px;line-height:1.05;text-transform:uppercase;color:#ffffff;">Get prepared.</div>
        <div style="font-family:${DISPLAY};font-size:26px;line-height:1.05;text-transform:uppercase;color:${PINK};">Make the team.</div>
        <div style="padding-top:16px;font-family:${SANS};font-size:12px;line-height:1.7;color:rgba(255,255,255,0.55);">
          Questions? Just reply to this email &middot; ${esc(replyTo)}<br>
          &copy; ${year} College Dance Prep<br>
          ${unsubscribeUrl ? `<a href="${unsubscribeUrl}" style="color:rgba(255,255,255,0.55);text-decoration:underline;">Unsubscribe</a> from College Dance Prep emails` : "Sent to you personally by College Dance Prep"}
        </div>
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>`
}
