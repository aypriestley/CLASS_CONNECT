import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
import { env, send, readJson, guard } from './_lib.js';
const scrypt = promisify(scryptCb);
const DB_PATH = 'class-connect-data/accounts.json';
const ADMIN_USERNAME = 'aypriestley';
const cookieName = 'cc_session';
const githubReady = () => !!(env('GITHUB_TOKEN') && env('GITHUB_OWNER') && env('GITHUB_REPO'));
const headers = () => ({ accept: 'application/vnd.github+json', authorization: `Bearer ${env('GITHUB_TOKEN')}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'class-connect-auth' });
const dbUrl = () => `https://api.github.com/repos/${encodeURIComponent(env('GITHUB_OWNER'))}/${encodeURIComponent(env('GITHUB_REPO'))}/contents/${DB_PATH}`;
async function readDb() {
  if (!githubReady()) throw new Error('GitHub storage is not configured in Vercel.');
  const r = await fetch(`${dbUrl()}?ref=${encodeURIComponent(env('GITHUB_BRANCH','main'))}`, { headers: headers() });
  if (r.status === 404) return { accounts: [], sha: null };
  if (!r.ok) throw new Error(`Could not read the private GitHub account file (${r.status}).`);
  const x = await r.json();
  const raw = Buffer.from(x.content.replace(/\n/g,''), 'base64').toString('utf8');
  const data = JSON.parse(raw || '{}');
  return { accounts: Array.isArray(data.accounts) ? data.accounts : [], sha: x.sha };
}
async function writeDb(accounts, sha) {
  const body = { message: 'CLASS CONNECT account update', content: Buffer.from(JSON.stringify({ version: 1, accounts }, null, 2)).toString('base64'), branch: env('GITHUB_BRANCH','main'), ...(sha ? { sha } : {}) };
  const r = await fetch(dbUrl(), { method:'PUT', headers:{...headers(),'content-type':'application/json'}, body:JSON.stringify(body) });
  const d = await r.json().catch(()=>({}));
  if (!r.ok) throw new Error(d.message || `Could not save accounts to GitHub (${r.status}).`);
}
const secret = () => { const s=env('AUTH_SECRET'); if(s.length<32) throw new Error('Set AUTH_SECRET in Vercel to a random value of at least 32 characters.'); return s; };
function makeToken(user) { const payload=Buffer.from(JSON.stringify({id:user.id, exp:Date.now()+3650*86400000})).toString('base64url'); const sig=createHmac('sha256',secret()).update(payload).digest('base64url'); return `${payload}.${sig}`; }
function readToken(req) { const raw=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1); if(!raw)return null; const [p,s]=raw.split('.'); if(!p||!s)return null; const expected=createHmac('sha256',secret()).update(p).digest(); let got; try{got=Buffer.from(s,'base64url')}catch{return null} if(got.length!==expected.length||!timingSafeEqual(got,expected))return null; try{const v=JSON.parse(Buffer.from(p,'base64url').toString()); return v.exp>Date.now()?v:null}catch{return null} }
function setCookie(res, token) { res.setHeader('set-cookie', `${cookieName}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=34560000`); }
function clearCookie(res) { res.setHeader('set-cookie', `${cookieName}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`); }
const publicUser = u => { const {passwordHash, salt, vipPaymentRefs, ...safe}=u; return safe; };
// One account is exactly one role. The founding administrator (aypriestley) is the only account exempt from this rule.
const roleName = r => r === 'leader' ? 'Leader' : 'Student';
const wantedRole = input => input.role === 'leader' ? 'leader' : 'student';
export const roleLockMessage = (current, wanted) => `This account is already a ${roleName(current)}. One account cannot be both a Student and a Leader, so it cannot register as a ${roleName(wanted)}. Use a different username for a separate ${roleName(wanted)} account.`;
const normCourse = value => String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
function makeDirectory(accounts, currentUser = null) {
 const seen = new Map();
 for (const a of accounts) {
  if ((a.role !== 'leader' && !a.isAdmin) || !a.communityId) continue;
  if (!seen.has(a.communityId)) seen.set(a.communityId, {id:a.communityId,schoolId:a.schoolId,deptId:a.deptId,level:a.level,school:a.school,dept:a.dept,status:a.communityStatus||'setup',hasActiveLeader:accounts.some(x=>x.communityId===a.communityId&&x.role==='leader'&&x.status==='active'),founderId:(accounts.find(x=>x.communityId===a.communityId&&x.founding&&x.status==='active')||a).id,description:'',courses:['General'],features:{questions:true,answers:true,announcements:true,ghost:true,reviewAnswers:true},settings:{},setupStep:a.setupStep||1});
 }
 const communities=[...seen.values()];
 const schools=[...new Map(communities.map(c=>[c.schoolId,{id:c.schoolId,name:c.school,key:String(c.school||'').toLowerCase()}])).values()];
 const departments=[...new Map(communities.map(c=>[c.deptId,{id:c.deptId,schoolId:c.schoolId,name:c.dept,key:String(c.dept||'').toLowerCase()}])).values()];
 const users=currentUser?.isAdmin ? accounts.map(publicUser) : (currentUser?.communityId ? accounts.filter(a=>a.communityId===currentUser.communityId).map(publicUser) : []);
 return {schools,departments,communities,users};
}
async function hashPassword(password,salt=randomBytes(16).toString('hex')) { const key=await scrypt(password,salt,64); return {salt,passwordHash:Buffer.from(key).toString('hex')}; }
async function handler(req,res) {
 if(req.method==='GET') { try { const token=readToken(req); const {accounts}=await readDb(); const user=token?accounts.find(a=>a.id===token.id):null; return send(res,200,{user:user?publicUser(user):null,directory:makeDirectory(accounts,user)}); } catch(e){return send(res,503,{error:e.message});} }
 if(!guard(req,res,{max:12}))return;
 let input; try{input=await readJson(req,20000)}catch(e){return send(res,400,{error:e.message})}
 const action=String(input.action||'');
 try {
  if(action==='logout'){clearCookie(res);return send(res,200,{ok:true});}
  const token=readToken(req);
  const db=await readDb();
  if(action==='register'){
   const username=String(input.username||'').trim(); const password=String(input.password||'');
   if(!/^[A-Za-z0-9]{3,20}$/.test(username))return send(res,400,{error:'Username must be 3–20 letters and numbers only.'});
   if(password.length<8 || !/[A-Za-z]/.test(password)||!/[0-9]/.test(password))return send(res,400,{error:'Password must be at least 8 characters and include a letter and a number.'});
   const wantRole=wantedRole(input);
   // Role lock, enforced here on the server: a signed-in Student cannot create a Leader account (and vice versa).
   const sessionAccount=token?db.accounts.find(a=>a.id===token.id):null;
   if(sessionAccount&&!sessionAccount.isAdmin&&sessionAccount.role!==wantRole)return send(res,403,{error:roleLockMessage(sessionAccount.role,wantRole)});
   const existingAccount=db.accounts.find(a=>a.username.toLowerCase()===username.toLowerCase());
   if(existingAccount&&!existingAccount.isAdmin&&existingAccount.role!==wantRole)return send(res,409,{error:roleLockMessage(existingAccount.role,wantRole)});
   if(existingAccount)return send(res,409,{error:'That username is already taken.'});
   const wantsAdmin=username.toLowerCase()===ADMIN_USERNAME;
   if(wantsAdmin){
     const configured=env('ADMIN_SETUP_KEY');
     if(input.adminSetupKey!==configured||configured.length<24)return send(res,403,{error:'The administrator setup key is missing or incorrect. Ask the project owner to configure ADMIN_SETUP_KEY in Vercel.'});
     if(db.accounts.some(a=>a.isAdmin))return send(res,409,{error:'The administrator account has already been created.'});
   } else if(input.adminSetupKey) return send(res,400,{error:'The administrator setup key is only valid for the reserved administrator username.'});
   const {salt,passwordHash}=await hashPassword(password);
   const role=input.role==='leader'?'leader':'student';
   if(wantsAdmin&&role!=='leader')return send(res,400,{error:'The administrator account must be created through Leader Registration.'});
   const school=String(input.schoolName||'').trim(), dept=String(input.departmentName||'').trim(), level=Number(input.level||0);
   let community=null, schoolId=null, deptId=null, founding=false, status='active';
   if(role==='leader'){
     if(!school || !dept || !Number.isInteger(level) || level<100) return send(res,400,{error:'Choose a valid school, department and level.'});
     const sameCourse=db.accounts.filter(a=>a.role==='leader'&&a.communityId&&normCourse(a.school)===normCourse(school)&&normCourse(a.dept)===normCourse(dept)&&Number(a.level)===level);
     const activeLeader=sameCourse.find(a=>a.status==='active');
     community=activeLeader || sameCourse[0] || null;
     if(activeLeader && !wantsAdmin) status='pending';
     else { founding=true; status='active'; }
     if(!community) community={communityId:randomBytes(16).toString('hex'),schoolId:randomBytes(8).toString('hex'),deptId:randomBytes(8).toString('hex'),communityStatus:'setup',setupStep:1};
     schoolId=community.schoolId;deptId=community.deptId;
   } else {
     community=db.accounts.find(a=>a.role==='leader'&&a.communityId===input.communityId);
     if(!community) return send(res,400,{error:'That class community could not be found. Ask a class leader to create it first.'});
     schoolId=community.schoolId;deptId=community.deptId;
   }
   const user={id:randomBytes(16).toString('hex'),username,role,status,founding:wantsAdmin?true:founding,isAdmin:wantsAdmin,perms:wantsAdmin?{announcements:true,resources:true,questions:true,answers:true,assignments:true,inbox:true,moderation:true,ghost:true,groups:true,members:true,applications:true,settings:true}:{},prefs:{assignments:true,announcements:true,academics:true,messages:true,updates:true},communityId:role==='leader'?community.communityId:community.communityId,school:role==='leader'?school:community.school,dept:role==='leader'?dept:community.dept,schoolId,deptId,level,position:String(input.position||''),customPosition:String(input.customPosition||''),communityStatus:role==='leader'?(community.communityStatus||'setup'):(community.communityStatus||'setup'),setupStep:community.setupStep||1,joined:Date.now(),salt,passwordHash};
   db.accounts.push(user); await writeDb(db.accounts,db.sha); setCookie(res,makeToken(user)); return send(res,201,{user:publicUser(user),directory:makeDirectory(db.accounts,user)});
  }
  if(action==='login'){
   const username=String(input.username||'').trim().toLowerCase(); const user=db.accounts.find(a=>a.username.toLowerCase()===username);
   if(!user)return send(res,401,{error:'Incorrect username or password.'});
   const candidate=Buffer.from(await scrypt(String(input.password||''),user.salt,64)); const stored=Buffer.from(user.passwordHash,'hex');
   if(candidate.length!==stored.length||!timingSafeEqual(candidate,stored))return send(res,401,{error:'Incorrect username or password.'});
   setCookie(res,makeToken(user)); return send(res,200,{user:publicUser(user),directory:makeDirectory(db.accounts,user)});
  }
  if(!token)return send(res,401,{error:'Please log in first.'});
  const index=db.accounts.findIndex(a=>a.id===token.id); if(index<0){clearCookie(res);return send(res,401,{error:'Account not found. Please register again.'});}
  if(action==='review-leader'){
   const targetId=String(input.userId||'');
   const decision=String(input.decision||'');
   if(!['approve','reject'].includes(decision))return send(res,400,{error:'Choose approve or reject.'});
   const actor=db.accounts[index];
   const target=db.accounts.find(a=>a.id===targetId&&a.role==='leader'&&a.status==='pending');
   if(!target)return send(res,404,{error:'That pending leader application could not be found.'});
   const authorised=actor.isAdmin || (actor.role==='leader'&&actor.status==='active'&&actor.communityId===target.communityId&&(actor.founding||actor.perms?.applications===true));
   if(!authorised)return send(res,403,{error:'Only an authorised community leader or the platform administrator can decide this application.'});
   target.status=decision==='approve'?'active':'rejected';
   if(decision==='approve')target.perms=target.perms||{};
   await writeDb(db.accounts,db.sha);
   return send(res,200,{ok:true,user:publicUser(target),users:db.accounts.filter(a=>a.communityId===actor.communityId).map(publicUser)});
  }
  if(action==='update-vip-style'){
   const style=String(input.vipStyle||'');
   if(!['aurora','royal','ember','starlight'].includes(style))return send(res,400,{error:'Choose a valid VIP look.'});
   const user=db.accounts[index];
   if(!(user.isAdmin||user.vipLifetime||Number(user.vipUntil||0)>Date.now()))return send(res,403,{error:'An active VIP membership is required to change your VIP look.'});
   user.vipStyle=style;
   await writeDb(db.accounts,db.sha);
   return send(res,200,{user:publicUser(user)});
  }
  if(action==='delete'){db.accounts.splice(index,1);await writeDb(db.accounts,db.sha);clearCookie(res);return send(res,200,{ok:true});}
  if(action==='update'){if(input.role!==undefined&&!db.accounts[index].isAdmin&&String(input.role)!==db.accounts[index].role)return send(res,403,{error:'An account role cannot be changed. One account is either a Student or a Leader.'});const username=String(input.username||'').trim();if(db.accounts[index].isAdmin)return send(res,403,{error:'The administrator username is reserved and cannot be changed.'});if(!/^[A-Za-z0-9]{3,20}$/.test(username))return send(res,400,{error:'Invalid username.'});if(username.toLowerCase()===ADMIN_USERNAME)return send(res,409,{error:'That username is reserved.'});if(db.accounts.some((a,i)=>i!==index&&a.username.toLowerCase()===username.toLowerCase()))return send(res,409,{error:'That username is already taken.'});db.accounts[index].username=username;await writeDb(db.accounts,db.sha);return send(res,200,{user:publicUser(db.accounts[index])});}
  return send(res,400,{error:'Unknown account action.'});
 }catch(e){return send(res,503,{error:e.message||'Account service unavailable.'});}
}
export default handler;
