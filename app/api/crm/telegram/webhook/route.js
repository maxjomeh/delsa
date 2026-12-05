import {serverDatabase} from '../../../../../lib/crm/instagram';
import {telegramMessage, verifyTelegramSecret} from '../../../../../lib/crm/telegram.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const tenant = process.env.CIMA_TELEGRAM_TENANT_ID;
  const bot = process.env.CIMA_TELEGRAM_BOT_ID;
  const secret = process.env.CIMA_TELEGRAM_WEBHOOK_SECRET;
  if (!tenant || !/^[1-9][0-9]{0,15}$/.test(bot ?? '') ||
      !/^[a-zA-Z0-9_-]{32,256}$/.test(secret ?? '')) {
    return new Response('Not configured', {status: 503});
  }
  if (!verifyTelegramSecret(request.headers.get('x-telegram-bot-api-secret-token'), secret)) {
    return new Response('Forbidden', {status: 403});
  }
  let update;
  try {
    update = await request.json();
  } catch {
    return new Response('Invalid JSON', {status: 400});
  }
  const message = telegramMessage(update);
  if (!message) return Response.json({received: true, ignored: true});
  try {
    const {error} = await serverDatabase().rpc('crm_receive_telegram', {
      p_tenant: tenant,
      p_bot: bot,
      p_sender: message.sender,
      p_message: message.messageId,
      p_name: message.name,
      p_body: message.body,
      p_occurred: message.occurred,
    });
    if (error) return new Response('Retry later', {status: 503});
    return Response.json({received: true});
  } catch {
    return new Response('Retry later', {status: 503});
  }
}
