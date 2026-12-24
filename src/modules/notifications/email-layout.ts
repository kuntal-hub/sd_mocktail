/**
 * The branded email frame: tables and inline styles, because mail apps ignore modern CSS.
 * Every value is escaped; callers pass plain text only.
 */
export interface EmailContent {
  lang: "en" | "bn";
  brand: string;
  heading: string;
  paragraphs: string[];
  /** A sign-in code, shown large and easy to copy. */
  code?: string;
  action?: { label: string; url: string };
  footer: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const FONT = "'Anek Bangla','Noto Sans Bengali',Vrinda,Arial,sans-serif";

export function renderEmailHtml(c: EmailContent): string {
  const p = (text: string) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#22282A">${escapeHtml(text)}</p>`;
  const code = c.code
    ? `<p style="margin:8px 0 24px;padding:16px;background:#F1EDE2;border-radius:4px;text-align:center;font-size:32px;font-weight:700;letter-spacing:6px;color:#123D32">${escapeHtml(c.code)}</p>`
    : "";
  const action = c.action
    ? `<p style="margin:8px 0 24px"><a href="${escapeHtml(c.action.url)}" style="display:inline-block;padding:12px 24px;background:#123D32;color:#FAF8F2;border-radius:999px;text-decoration:none;font-size:16px;font-weight:600">${escapeHtml(c.action.label)}</a></p>`
    : "";
  return `<!doctype html>
<html lang="${c.lang}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(c.heading)}</title></head>
<body style="margin:0;padding:0;background:#FAF8F2;font-family:${FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FAF8F2"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E3E5DF">
<tr><td style="padding:20px 28px;background:#123D32;color:#FAF8F2;font-size:18px;font-weight:600;border-bottom:3px solid #D6B36A">${escapeHtml(c.brand)}</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.4;color:#123D32">${escapeHtml(c.heading)}</h1>
${c.paragraphs.map(p).join("\n")}
${code}${action}
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #E3E5DF;font-size:13px;line-height:1.6;color:#5B6366">${escapeHtml(c.footer)}</td></tr>
</table></td></tr></table>
</body></html>`;
}

export function renderEmailText(c: EmailContent): string {
  return [
    c.heading,
    "",
    ...c.paragraphs.flatMap((x) => [x, ""]),
    ...(c.code ? [c.code, ""] : []),
    ...(c.action ? [`${c.action.label}: ${c.action.url}`, ""] : []),
    "--",
    c.brand,
    c.footer,
  ].join("\n");
}
