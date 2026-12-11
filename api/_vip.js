import { env, readGithubJson, writeGithubJson } from './_lib.js';

export const VIP_PLANS = {
  monthly: { amount: 100000, days: 30 },
  yearly: { amount: 1000000, days: 365 },
};

export async function activateVerifiedVipTransaction(tx) {
  const reference = String(tx?.reference || '').trim();
  const userId = String(tx?.metadata?.user_id || '').trim();
  const planKey = String(tx?.metadata?.plan || '');
  const plan = VIP_PLANS[planKey];
  if (!reference || reference.length > 120 || !userId || !plan) {
    throw new Error('The verified payment is missing valid CLASS CONNECT membership details.');
  }
  if (tx.status !== 'success' || Number(tx.amount) !== plan.amount || String(tx.currency || '').toUpperCase() !== 'NGN') {
    throw new Error('The verified payment does not match the selected VIP plan.');
  }

  const path = 'class-connect-data/accounts.json';
  const db = await readGithubJson(path);
  const accounts = Array.isArray(db.data?.accounts) ? db.data.accounts : [];
  const account = accounts.find((item) => item.id === userId);
  if (!account) throw new Error('The CLASS CONNECT account for this payment could not be found.');
  account.vipPaymentRefs = Array.isArray(account.vipPaymentRefs) ? account.vipPaymentRefs : [];

  // A reference is applied once only, even when Paystack retries its webhook
  // or the customer-return verification and webhook arrive together.
  if (!account.vipPaymentRefs.includes(reference)) {
    const start = Math.max(Date.now(), Number(account.vipUntil || 0));
    account.vipUntil = start + plan.days * 86400000;
    account.vipPlan = planKey;
    account.vipPaymentRefs.push(reference);
    account.vipStyle = ['aurora', 'royal', 'ember', 'starlight'].includes(account.vipStyle) ? account.vipStyle : 'aurora';
    await writeGithubJson(path, { version: 1, accounts }, db.sha, 'CLASS CONNECT VIP membership activation');
  }
  return account;
}

export function publicVipAccount(account) {
  const { passwordHash, salt, vipPaymentRefs, ...safe } = account;
  return safe;
}

export async function verifyPaystackReference(reference) {
  const secret = env('PAYSTACK_SECRET_KEY');
  if (!secret.startsWith('sk_')) throw new Error('Paystack is not configured. Add PAYSTACK_SECRET_KEY in Vercel.');
  const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { authorization: `Bearer ${secret}`, accept: 'application/json' },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.status || !result.data || result.data.status !== 'success' || String(result.data.reference) !== reference) {
    throw new Error('Paystack has not confirmed a successful payment.');
  }
  return result.data;
}
