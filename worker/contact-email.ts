import type { ContactInput } from "../src/lib/contact-schema";

// Colors from the KQDM Event Email Template in Canva. Small gold text uses a darker gold to keep 4.5:1 contrast.
const PURPLE = "#3b0a52";
const DEEP_PURPLE = "#2a0640";
const GOLD = "#e8c36a";
const LABEL_GOLD = "#7a5712";
const CREAM = "#f6efe0";
const BODY = "#3a3040";
const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "Arial, Helvetica, sans-serif";
const ADDRESS = "3806 Park Valley Ct, Arlington, TX 76017";

const PENDING_NOTICE = "ChMeetings profile not confirmed. Check for a delayed or archived record before adding this person manually.";

// Every visitor-supplied value passes through here before it reaches the HTML.
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[char] ?? char);
}

const paragraphs = (text: string) => escapeHtml(text).replace(/\r?\n/g, "<br>");

// One full-width row per detail, so names and addresses never break mid-word on a phone.
function detail(label: string, value: string): string {
  return `<tr><td style="padding:12px 16px;background:${CREAM};border-radius:6px;">
<p style="margin:0 0 2px;font:bold 13px/1.4 ${SANS};letter-spacing:1px;color:${LABEL_GOLD};">${label}</p>
<p style="margin:0;font:bold 17px/1.4 ${SERIF};color:${PURPLE};overflow-wrap:anywhere;">${value}</p></td></tr>
<tr><td style="height:8px;line-height:8px;font-size:0;">&nbsp;</td></tr>`;
}

function html({ firstName, lastName, email, phone, interests, message }: ContactInput, pending: boolean): string {
  const name = escapeHtml(`${firstName} ${lastName}`);
  const mail = escapeHtml(email);
  const phoneCell = phone ? `<a href="tel:${escapeHtml(phone.replace(/[^\d+]/g, ""))}" style="color:${PURPLE};">${escapeHtml(phone)}</a>` : "Not provided";
  const notice = pending
    ? `<p role="alert" style="margin:0 0 24px;padding:12px 16px;border:1px solid #d9a3a3;border-radius:6px;background:#fbeaea;font:15px/1.5 ${SANS};color:#5c1010;">${PENDING_NOTICE}</p>`
    : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>New ministry contact message</title></head>
<body style="margin:0;padding:0;background:#efe9f2;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#efe9f2;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;">
<tr><td style="background:${DEEP_PURPLE};padding:32px 24px;text-align:center;">
<p style="margin:0 0 8px;font:bold 13px/1.4 ${SANS};letter-spacing:3px;color:${GOLD};">NEW MESSAGE FROM THE WEBSITE</p>
<h1 style="margin:0;font:bold 28px/1.25 ${SERIF};color:#ffffff;">Kings &amp; Queens Deliverance Ministries</h1>
</td></tr>
<tr><td style="padding:32px 24px 8px;">
${notice}<p style="margin:0 0 8px;font:22px/1.4 ${SERIF};color:${PURPLE};">${name} reached out.</p>
<p style="margin:0 0 24px;font:16px/1.5 ${SANS};color:${BODY};">Interested in: <strong>${escapeHtml(interests.join(", "))}</strong></p>
<h2 style="margin:0 0 12px;font:bold 24px/1.4 ${SERIF};color:${PURPLE};">Contact Details</h2>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 16px;">
${detail("NAME", name)}${detail("EMAIL", `<a href="mailto:${mail}" style="color:${PURPLE};">${mail}</a>`)}${detail("PHONE", phoneCell)}
</table>
<h2 style="margin:0 0 12px;font:bold 24px/1.4 ${SERIF};color:${PURPLE};">Message</h2>
<p style="margin:0 0 28px;font:16px/1.6 ${SANS};color:${BODY};overflow-wrap:anywhere;">${paragraphs(message)}</p>
<p style="margin:0 0 32px;"><a href="mailto:${mail}" style="display:inline-block;padding:14px 28px;background:${PURPLE};border-radius:4px;font:bold 16px/1.2 ${SANS};color:#ffffff;text-decoration:none;">Reply to ${escapeHtml(firstName)}</a></p>
<hr style="border:0;border-top:2px solid #c9972b;margin:0 0 20px;">
<p style="margin:0 0 4px;font:italic 20px/1.4 ${SERIF};color:${PURPLE};">With love and blessings,</p>
<p style="margin:0 0 24px;font:bold 14px/1.4 ${SANS};color:${LABEL_GOLD};">Kings &amp; Queens Deliverance Ministries</p>
</td></tr>
<tr><td style="background:${DEEP_PURPLE};padding:24px;text-align:center;">
<p style="margin:0 0 4px;font:bold 17px/1.4 ${SERIF};color:${GOLD};">Kings &amp; Queens Deliverance Ministries</p>
<p style="margin:0;font:13px/1.5 ${SANS};color:#ffffff;">${ADDRESS}</p>
<p style="margin:8px 0 0;font:13px/1.5 ${SANS};color:#ffffff;">Sent by the contact form on kqdm.org. Reply to this email to answer the visitor directly.</p>
</td></tr>
</table></td></tr></table>
</body></html>`;
}

export function ownerMessage(to: string[], contact: ContactInput, pending: boolean): EmailMessageBuilder {
  const { firstName, lastName, email, phone, interests, message } = contact;
  const notice = pending ? `${PENDING_NOTICE}\n\n` : "";
  return {
    from: { name: "KQDM Website", email: "website@notify.kqdm.org" },
    to,
    subject: "New ministry contact message",
    replyTo: email,
    text: `${notice}Name: ${firstName} ${lastName}\nEmail: ${email}\nPhone: ${phone || "Not provided"}\nInterested In: ${interests.join(", ")}\n\n${message}`,
    html: html(contact, pending),
  };
}
