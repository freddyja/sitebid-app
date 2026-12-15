/** Hand a document to the phone. Nothing is sent by a server. */

export function mailBody({ title, total, link }) {
  return `${title}\n${total}\n${link}`;
}

export function sendPlan({ canShareFiles, email, phone }) {
  if (canShareFiles) return 'share';
  if (email) return 'mailto';
  if (phone) return 'sms';
  return 'download';
}

export function mailtoLink({ email, subject, body }) {
  return `mailto:${encodeURIComponent(email || '')}?subject=${encodeURIComponent(subject || '')}&body=${encodeURIComponent(body || '')}`;
}

export function smsLink({ phone, body }) {
  return `sms:${encodeURIComponent(phone || '')}?body=${encodeURIComponent(body || '')}`;
}
