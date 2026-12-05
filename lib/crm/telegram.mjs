import {timingSafeEqual} from 'node:crypto';

export function verifyTelegramSecret(received, expected) {
  if (!expected || typeof received !== 'string') return false;
  const actual = Buffer.from(received);
  const secret = Buffer.from(expected);
  return actual.length === secret.length && timingSafeEqual(actual, secret);
}

export function telegramMessage(update) {
  const message = update?.message;
  const sender = message?.from;
  if (message?.chat?.type !== 'private' || sender?.is_bot !== false ||
      !Number.isSafeInteger(sender.id) || sender.id <= 0 ||
      message.chat.id !== sender.id ||
      !Number.isSafeInteger(message.message_id) || message.message_id <= 0 ||
      !Number.isSafeInteger(message.date) || message.date < 1 || message.date > 253402300799 ||
      typeof message.text !== 'string') return null;
  const body = message.text.replaceAll('\u0000', '').trim();
  if (!body || body.length > 8000) return null;
  const name = [sender.first_name, sender.last_name]
    .filter(part => typeof part === 'string').join(' ').replaceAll('\u0000', '').trim();
  return {
    sender: String(sender.id),
    messageId: String(message.message_id),
    name: Array.from(name).slice(0, 160).join('') || 'کاربر تلگرام',
    body,
    occurred: new Date(message.date * 1000).toISOString(),
  };
}
