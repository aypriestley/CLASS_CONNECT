// Example mode: swaps in an isolated sample community. Real data is kept aside untouched and restored on exit.
import { S, login } from './store.js';
import { seedExample } from '../data/seed.js';

let backup = null;
const KEYS = ['users', 'schools', 'departments', 'communities', 'data', 'notifs', 'session', 'flags'];

export function enterExample(role) {
  if (!S.sandbox) { backup = {}; KEYS.forEach((k) => (backup[k] = S[k])); }
  S.users = []; S.schools = []; S.departments = []; S.communities = []; S.data = {}; S.notifs = {}; S.flags = {}; S.session = null;
  S.sandbox = true;
  const ex = seedExample();
  login(role === 'leader' ? ex.ada.id : ex.john.id);
}
export function exitExample() {
  if (!S.sandbox || !backup) return;
  KEYS.forEach((k) => (S[k] = backup[k]));
  S.sandbox = false;
  backup = null;
}
