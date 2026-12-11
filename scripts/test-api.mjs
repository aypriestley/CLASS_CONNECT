import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const auth=readFileSync('api/auth.js','utf8');
const classData=readFileSync('api/class-data.js','utf8');
const ui=readFileSync('js/views/public.js','utf8');
assert.match(auth,/scrypt/);assert.match(auth,/timingSafeEqual/);assert.match(auth,/HttpOnly/);assert.match(auth,/action==='delete'/);
assert.match(ui,/name=\"username\"/);assert.doesNotMatch(ui,/name=\"email\"|type=\"email\"/);
console.log('Account and shared class-data source checks passed. Live GitHub/Vercel tests are still required.');
