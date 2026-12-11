import { env, send, guard, readJson, verifyUser, readGithubJson, writeGithubJson } from './_lib.js';

const plans = {
  monthly: { amount: 100000, days: 30, label: 'CLASS CONNECT VIP - Monthly' },
  yearly: { amount: 1000000, days: 365, label: 'CLASS CONNECT VIP - Yearly' },
};
const paystack = async (path, options = {}) => fetch(`https://api.paystack.co${path}`, {
  ...options,
  headers: { authorization: `Bearer ${env('PAYSTACK_SECRET_KEY')}`, 'content-type': 'application/json', ...(options.headers || {}) },
});
const readAccounts = async () => {
  const db = await readGithubJson('class-connect-data/accounts.json');
  return { accounts: Array.isArray(db.data?.accounts) ? db.data.accounts : [], sha: db.sha };
};

export default async function handler(req, res) {
  if (!guard(req, res, { max: 12 })) return;
  try {
    const user = await verifyUser(req);
    if (!user) return send(res, 401, { error: 'Please log in first.' });
    if (!env('PAYSTACK_SECRET_KEY').startsWith('sk_')) return send(res, 503, { error: 'Paystack is not configured. Add PAYSTACK_SECRET_KEY in Vercel.' });
    const input = await readJson(req, 12000);
    const action = String(input.action || '');
    if (action === 'initialize') {
      const plan = plans[String(input.plan || '')];
      if (!plan) return send(res, 400, { error: 'Choose a valid VIP plan.' });
      const origin = `https://${String(req.headers.host || '').replace(/[^a-zA-Z0-9.:-]/g, '')}`;
      const emailAlias = `${String(user.username).toLowerCase()}.${user.id.slice(0, 10)}@checkout.classconnect.app`;
      const response = await paystack('/transaction/initialize', {
        method: 'POST',
        body: JSON.stringify({
          email: emailAlias,
          amount: plan.amount,
          currency: 'NGN',
          callback_url: `${origin}/?paystack_callback=1`,
          metadata: { user_id: user.id, username: user.username, plan: input.plan, custom_fields: [{ display_name: 'Membership', variable_name: 'membership', value: 'CLASS CONNECT VIP' }] },
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.status || !result.data?.authorization_url) return send(res, 502, { error: result.message || 'Paystack could not initialize this payment.' });
      return send(res, 200, { authorizationUrl: result.data.authorization_url, reference: result.data.reference });
    }
    if (action === 'verify') {
      const reference = String(input.reference || '').trim();
      if (!reference || reference.length > 120) return send(res, 400, { error: 'A valid Paystack reference is required.' });
      const response = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`);
      const result = await response.json().catch(() => ({}));
      const tx = result.data;
      if (!response.ok || !result.status || tx?.status !== 'success') return send(res, 402, { error: 'Paystack has not confirmed a successful payment.' });
      if (String(tx.metadata?.user_id || '') !== user.id) return send(res, 403, { error: 'This payment does not belong to your account.' });
      const plan = plans[String(tx.metadata?.plan || '')];
      if (!plan || Number(tx.amount) !== plan.amount || String(tx.currency).toUpperCase() !== 'NGN') return send(res, 400, { error: 'The payment amount or plan does not match.' });
      const db = await readAccounts();
      const account = db.accounts.find((a) => a.id === user.id);
      if (!account) return send(res, 404, { error: 'Your account could not be found.' });
      account.vipPaymentRefs = Array.isArray(account.vipPaymentRefs) ? account.vipPaymentRefs : [];
      if (!account.vipPaymentRefs.includes(reference)) {
        const start = Math.max(Date.now(), Number(account.vipUntil || 0));
        account.vipUntil = start + plan.days * 86400000;
        account.vipPlan = tx.metadata.plan;
        account.vipPaymentRefs.push(reference);
        account.vipStyle = ['aurora', 'royal', 'ember', 'starlight'].includes(account.vipStyle) ? account.vipStyle : 'aurora';
        await writeGithubJson('class-connect-data/accounts.json', { version: 1, accounts: db.accounts }, db.sha, 'CLASS CONNECT VIP membership activation');
      }
      const { passwordHash, salt, vipPaymentRefs, ...safe } = account;
      return send(res, 200, { ok: true, user: safe, vipUntil: account.vipUntil });
    }
    return send(res, 400, { error: 'Unknown VIP payment action.' });
  } catch (error) {
    return send(res, 503, { error: error.message || 'VIP payment service is unavailable.' });
  }
}
