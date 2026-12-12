import { createHmac, timingSafeEqual } from 'node:crypto';
import { env, send } from './_lib.js';
import { activateVerifiedVipTransaction, verifyPaystackReference } from './_vip.js';

// Paystack signs the exact raw request body with HMAC-SHA512.
export const config = { api: { bodyParser: false } };

async function rawBody(req, limit = 256 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('Webhook payload is too large.');
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('allow', 'POST');
    return send(res, 405, { error: 'Use POST.' });
  }
  const secret = env('PAYSTACK_SECRET_KEY');
  if (!secret.startsWith('sk_')) return send(res, 503, { error: 'Paystack is not configured.' });

  try {
    const raw = await rawBody(req);
    const supplied = String(req.headers['x-paystack-signature'] || '');
    const expected = createHmac('sha512', secret).update(raw).digest();
    const received = Buffer.from(supplied, 'hex');
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
      return send(res, 401, { error: 'Invalid webhook signature.' });
    }

    let event;
    try { event = JSON.parse(raw.toString('utf8')); }
    catch { return send(res, 400, { error: 'Invalid webhook payload.' }); }

    // Acknowledge unrelated events; only successful charge events can grant VIP.
    if (event.event !== 'charge.success') return send(res, 200, { received: true, ignored: true });
    const reference = String(event.data?.reference || '').trim();
    if (!reference || reference.length > 120) return send(res, 400, { error: 'Missing transaction reference.' });

    // Never trust the event payload alone: fetch the transaction from Paystack.
    const verified = await verifyPaystackReference(reference);
    await activateVerifiedVipTransaction(verified);
    return send(res, 200, { received: true, activated: true });
  } catch (error) {
    // A 5xx response asks Paystack to retry transient verification/storage failures.
    return send(res, 500, { error: error.message || 'Webhook processing failed.' });
  }
}
