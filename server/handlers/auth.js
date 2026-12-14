import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHmac, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { env, send, readJson, guard, getAccounts, upsertAccount, removeSelfAccount, createLeaderApproval, updateLeaderApproval, inviteCode } from './_lib.js';
const scrypt = promisify(scryptCb);
const ADMIN_USERNAME = 'aypriestley';
const cookieName = 'cc_session';
async function readDb(){return{accounts:await getAccounts(),sha:null};}
const secret = () => { const s=env('AUTH_SECRET'); if(s.length<32) throw new Error('Set AUTH_SECRET in Vercel to a random value of at least 32 characters.'); return s; };
function makeToken(user) { const payload=Buffer.from(JSON.stringify({id:user.id, exp:Date.now()+3650*86400000})).toString('base64url'); const sig=createHmac('sha256',secret()).update(payload).digest('base64url'); return `${payload}.${sig}`; }
function readToken(req) { const raw=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1); if(!raw)return null; const [p,s]=raw.split('.'); if(!p||!s)return null; const expected=createHmac('sha256',secret()).update(p).digest(); let got; try{got=Buffer.from(s,'base64url')}catch{return null} if(got.length!==expected.length||!timingSafeEqual(got,expected))return null; try{const v=JSON.parse(Buffer.from(p,'base64url').toString()); return v.exp>Date.now()?v:null}catch{return null} }
function setCookie(res, token) { res.setHeader('set-cookie', `${cookieName}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=34560000`); }
function clearCookie(res) { res.setHeader('set-cookie', `${cookieName}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`); }
const publicUser = u => { const {passwordHash, salt, vipPaymentRefs, recoveryHash, recoverySalt, email, ...safe}=u; return {...safe, hasRecovery:!!recoveryHash}; };
const EMAIL_RE=/^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const cleanEmail=v=>String(v||'').trim().toLowerCase();
const RC_ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newRecoveryCode=()=>{const b=randomBytes(16);let s='';for(let i=0;i<16;i++)s+=RC_ALPHABET[b[i]%32];return s.match(/.{4}/g).join('-');};
const normRecovery=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
async function setRecoveryCode(account){const code=newRecoveryCode();const h=await hashPassword(normRecovery(code));account.recoverySalt=h.salt;account.recoveryHash=h.passwordHash;return code;}
async function recoveryMatches(account,code){if(!account?.recoveryHash||!account?.recoverySalt)return false;const got=Buffer.from(await scrypt(normRecovery(code),account.recoverySalt,64));const stored=Buffer.from(account.recoveryHash,'hex');return got.length===stored.length&&timingSafeEqual(got,stored);}
// One person, one account. Usernames are case-insensitively unique platform-wide,
// matching the cc_accounts_username_unique database constraint.
const roleName = r => r === 'leader' ? 'Leader' : 'Student';
const wantedRole = input => input.role === 'leader' ? 'leader' : 'student';
export const oneAccountMessage = 'You already have a CLASS CONNECT account. Nobody can have two accounts.';
const normCourse = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
const isFutaComputerScience = (school, dept) => normCourse(school) === 'federal university of technology akure' && normCourse(dept) === 'computer science';
const directoryId = (kind,key) => `${kind}_${createHash('sha256').update(String(key)).digest('hex').slice(0,24)}`;
const usernameTaken = (res,username) => send(res,409,{code:'USERNAME_TAKEN',error:`The username “${username}” already exists. Please choose another username.`});
const isUsernameConflict = error => error?.code === '23505' && /username/i.test(error?.constraint || '');
async function saveAccountOrRespond(res,account){try{await upsertAccount(account);return true;}catch(error){if(isUsernameConflict(error)){usernameTaken(res,account.username);return false;}throw error;}}
function makeDirectory(accounts, currentUser = null) {
 const seen = new Map();
 for (const a of accounts) {
  if ((a.role !== 'leader' && !a.isAdmin) || !a.communityId) continue;
  if (!seen.has(a.communityId)) seen.set(a.communityId, {id:a.communityId,schoolId:a.schoolId,deptId:a.deptId,level:a.level,school:a.school,dept:a.dept,status:a.communityStatus||'setup',hasActiveLeader:accounts.some(x=>x.communityId===a.communityId&&x.role==='leader'&&x.status==='active'),founderId:accounts.find(x=>x.communityId===a.communityId&&x.founding&&x.status==='active')?.id||null,description:'',courses:['General'],features:{questions:true,answers:true,announcements:true,ghost:true,reviewAnswers:true},settings:{},setupStep:a.setupStep||1});
 }
 const communities=[...seen.values()];
 const schoolIds=new Map(), deptIds=new Map();
 for(const c of communities){
  const schoolKey=normCourse(c.school)||`id:${c.schoolId||''}`;
  if(!schoolIds.has(schoolKey))schoolIds.set(schoolKey,c.schoolId||directoryId('school',schoolKey));
  c.schoolId=schoolIds.get(schoolKey);
  const deptKey=`${c.schoolId}\0${normCourse(c.dept)||`id:${c.deptId||''}`}`;
  if(!deptIds.has(deptKey))deptIds.set(deptKey,c.deptId||directoryId('department',deptKey));
  c.deptId=deptIds.get(deptKey);
 }
 const schools=[...new Map(communities.map(c=>[c.schoolId,{id:c.schoolId,name:c.school,key:String(c.school||'').toLowerCase()}])).values()];
 const departments=[...new Map(communities.map(c=>[c.deptId,{id:c.deptId,schoolId:c.schoolId,name:c.dept,key:String(c.dept||'').toLowerCase()}])).values()];
 const users=currentUser?.isAdmin ? accounts.map(publicUser) : (currentUser?.communityId ? accounts.filter(a=>a.communityId===currentUser.communityId).map(publicUser) : []);
 return {schools,departments,communities,users};
}
async function hashPassword(password,salt=randomBytes(16).toString('hex')) { const key=await scrypt(password,salt,64); return {salt,passwordHash:Buffer.from(key).toString('hex')}; }
async function handler(req,res) {
 if(req.method==='GET') { try { const token=readToken(req); const {accounts}=await readDb(); const user=token?accounts.find(a=>a.id===token.id):null; return send(res,200,{user:user?publicUser(user):null,directory:makeDirectory(accounts,user)}); } catch(e){console.error('[auth] account bootstrap failed:',e);return send(res,503,{error:'We could not load your account right now. Please try again.'});} }
 let input; try{input=await readJson(req,20000)}catch(e){return send(res,400,{error:e.message})}
 if(!guard(req,res,{max:12,skipRateLimit:String(input.action||'')==='logout'}))return;
 const action=String(input.action||'');
 try {
  if(action==='logout'){clearCookie(res);return send(res,200,{ok:true});}
  const token=readToken(req);
  if(action==='delete'){
   if(!token)return send(res,401,{error:'Please log in first.'});
   if(!await removeSelfAccount(token.id))return send(res,403,{error:'This account cannot be deleted. Sign in again or contact support.'});
   clearCookie(res);return send(res,200,{ok:true});
  }
  const db=await readDb();
  if(action==='register'){
   const username=String(input.username||'').trim(); const password=String(input.password||'');
   if(!/^[A-Za-z0-9]{3,20}$/.test(username))return send(res,400,{error:'Username must be 3–20 letters and numbers only.'});
   if(password.length<8 || !/[A-Za-z]/.test(password)||!/[0-9]/.test(password))return send(res,400,{error:'Password must be at least 8 characters and include a letter and a number.'});
   const email=cleanEmail(input.email);
   if(!EMAIL_RE.test(email))return send(res,400,{error:'Enter a valid email address. It is used to recover your account and to make sure each person has only one account.'});
   if(db.accounts.some(a=>cleanEmail(a.email)===email))return send(res,409,{error:'That email already belongs to a CLASS CONNECT account. Nobody can have two accounts.'});
   // One account per person: someone who is already signed in cannot register another account.
   const sessionAccount=token?db.accounts.find(a=>a.id===token.id):null;
   if(sessionAccount)return send(res,403,{error:oneAccountMessage});
   // Check the same case-insensitive, platform-wide rule as the database before doing password work.
   if(db.accounts.some(a=>String(a.username||'').toLowerCase()===username.toLowerCase()))return usernameTaken(res,username);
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
   const bootstrapLeader = role==='leader' && isFutaComputerScience(school, dept);
   if(role==='leader'){
     if(!school || !dept || !Number.isInteger(level) || level<100) return send(res,400,{error:'Choose a valid school, department and level.'});
     const sameSchool=db.accounts.find(a=>normCourse(a.school)===normCourse(school)&&a.schoolId);
     const sameDept=db.accounts.find(a=>normCourse(a.school)===normCourse(school)&&normCourse(a.dept)===normCourse(dept)&&a.deptId);
     const sameCourse=db.accounts.filter(a=>a.role==='leader'&&a.communityId&&normCourse(a.school)===normCourse(school)&&normCourse(a.dept)===normCourse(dept)&&Number(a.level)===level);
     const activeLeader=sameCourse.find(a=>a.status==='active');
     community=activeLeader || sameCourse[0] || null;
     if(activeLeader && !wantsAdmin && !bootstrapLeader) status='pending';
     else { founding=!bootstrapLeader; status='active'; }
     if(!community) community={communityId:randomBytes(16).toString('hex'),schoolId:null,deptId:null,communityStatus:'setup',setupStep:1};
     schoolId=sameSchool?.schoolId||community.schoolId||randomBytes(8).toString('hex');
     deptId=sameDept?.deptId||community.deptId||randomBytes(8).toString('hex');
     community.schoolId=schoolId;community.deptId=deptId;
   } else {
     community=db.accounts.find(a=>a.role==='leader'&&a.communityId===input.communityId);
     if(!community) return send(res,400,{error:'That class community could not be found. Ask a class leader to create it first.'});
     schoolId=community.schoolId;deptId=community.deptId;
   }
   const fullCommunityPerms={announcements:true,resources:true,questions:true,answers:true,assignments:true,inbox:true,moderation:true,ghost:true,groups:true,members:true,applications:true,settings:true};
   const user={id:randomBytes(16).toString('hex'),username,role,status,founding:wantsAdmin?true:founding,isAdmin:wantsAdmin,bootstrapLeader,perms:wantsAdmin||bootstrapLeader?fullCommunityPerms:{},prefs:{assignments:true,announcements:true,academics:true,messages:true,updates:true},communityId:role==='leader'?community.communityId:community.communityId,school:role==='leader'?school:community.school,dept:role==='leader'?dept:community.dept,schoolId,deptId,level,position:String(input.position||''),customPosition:String(input.customPosition||''),communityStatus:role==='leader'?(community.communityStatus||'setup'):(community.communityStatus||'setup'),setupStep:community.setupStep||1,joined:Date.now(),salt,passwordHash};
   user.email=email; const recoveryCode=await setRecoveryCode(user);
   if(!await saveAccountOrRespond(res,user))return;
   db.accounts.push(user); if(role==='leader'&&status==='pending') await createLeaderApproval({communityId:user.communityId,applicantId:user.id}); setCookie(res,makeToken(user)); return send(res,201,{user:publicUser(user),recoveryCode,directory:makeDirectory(db.accounts,user)});
  }
  if(action==='login'){
   const username=String(input.username||'').trim().toLowerCase();
   // Usernames are globally unique (case-insensitively), so at most one account can match.
   let user=null;
   for(const candidate of db.accounts.filter(a=>a.username.toLowerCase()===username)){
    const got=Buffer.from(await scrypt(String(input.password||''),candidate.salt,64)); const stored=Buffer.from(candidate.passwordHash,'hex');
    if(got.length===stored.length&&timingSafeEqual(got,stored)){user=candidate;break;}
   }
   if(!user)return send(res,401,{error:'Incorrect username or password.'});
   setCookie(res,makeToken(user)); return send(res,200,{user:publicUser(user),directory:makeDirectory(db.accounts,user)});
  }
  if(action==='resolve-invite'){
   const code=String(input.code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
   const ids=[...new Set(db.accounts.map(a=>a.communityId).filter(Boolean))];
   const id=ids.find(x=>inviteCode(x)===code);
   if(!code||!id)return send(res,404,{error:'That invite link or code is not valid.'});
   const owner=db.accounts.find(a=>a.communityId===id);
   return send(res,200,{community:{id,schoolId:owner.schoolId,deptId:owner.deptId,level:Number(owner.level),school:owner.school,dept:owner.dept}});
  }
  if(action==='forgot-reset'){
   const email=cleanEmail(input.email), password=String(input.newPassword||'');
   if(password.length<8||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password))return send(res,400,{error:'Password must be at least 8 characters and include a letter and a number.'});
   const account=db.accounts.find(a=>cleanEmail(a.email)===email);
   if(!account||!(await recoveryMatches(account,input.recoveryCode)))return send(res,401,{error:'The email or recovery code is not correct.'});
   const h=await hashPassword(password);account.salt=h.salt;account.passwordHash=h.passwordHash;
   const recoveryCode=await setRecoveryCode(account);
   await upsertAccount(account);setCookie(res,makeToken(account));
   return send(res,200,{user:publicUser(account),recoveryCode,directory:makeDirectory(db.accounts,account)});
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
   const authorised=actor.isAdmin || (actor.role==='leader'&&actor.status==='active'&&actor.communityId===target.communityId&&(actor.founding||actor.bootstrapLeader||actor.perms?.applications===true));
   if(!authorised)return send(res,403,{error:'Only an authorised community leader or the platform administrator can decide this application.'});
   target.status=decision==='approve'?'active':'rejected';
   if(decision==='approve')target.perms=target.perms||{};
   await upsertAccount(target); await updateLeaderApproval({communityId:target.communityId,applicantId:target.id,approverId:actor.id,status:decision==='approve'?'approved':'rejected'});
   return send(res,200,{ok:true,user:publicUser(target),users:db.accounts.filter(a=>a.communityId===actor.communityId).map(publicUser)});
  }
  if(action==='invite-code'){
   const actor=db.accounts[index];
   const isLead=actor.isAdmin||(actor.role==='leader'&&actor.status==='active');
   const cid=actor.isAdmin&&input.communityId?String(input.communityId):actor.communityId;
   if(!isLead||!cid||!db.accounts.some(a=>a.communityId===cid))return send(res,403,{error:'Only an approved leader can share an invite for their community.'});
   return send(res,200,{code:inviteCode(cid),communityId:cid});
  }
  if(action==='publish-community'){
   const actor=db.accounts[index];
   const cid=String(input.communityId||actor.communityId||'');
   const authorised=actor.isAdmin || (actor.role==='leader'&&actor.status==='active'&&actor.communityId===cid&&(actor.founding||actor.bootstrapLeader||actor.perms?.settings));
   if(!authorised)return send(res,403,{error:'Only the founding leader or platform administrator can publish this community.'});
   const step=Math.max(1,Math.min(6,Number(input.setupStep)||6));
   for(const account of db.accounts){
    if(account.communityId===cid&&account.role==='leader'){
     account.communityStatus='published';
     account.setupStep=step;
     await upsertAccount(account);
    }
   }
   return send(res,200,{ok:true,communityId:cid,status:'published',setupStep:step});
  }
  if(action==='set-recovery'){
   const actor=db.accounts[index];
   const candidate=Buffer.from(await scrypt(String(input.password||''),actor.salt,64));const stored=Buffer.from(actor.passwordHash,'hex');
   if(candidate.length!==stored.length||!timingSafeEqual(candidate,stored))return send(res,401,{error:'Your current password is not correct.'});
   const email=cleanEmail(input.email);
   if(!EMAIL_RE.test(email))return send(res,400,{error:'Enter a valid email address.'});
   if(db.accounts.some((a,i)=>i!==index&&cleanEmail(a.email)===email))return send(res,409,{error:'That email already belongs to another account. Nobody can have two accounts.'});
   actor.email=email;const recoveryCode=await setRecoveryCode(actor);
   await upsertAccount(actor);
   return send(res,200,{user:publicUser(actor),recoveryCode});
  }
  if(action==='update-vip-style'){
   const style=String(input.vipStyle||'');
   if(!['aurora','royal','ember','starlight'].includes(style))return send(res,400,{error:'Choose a valid VIP look.'});
   const user=db.accounts[index];
   if(!(user.isAdmin||user.vipLifetime||Number(user.vipUntil||0)>Date.now()))return send(res,403,{error:'An active VIP membership is required to change your VIP look.'});
   user.vipStyle=style;
   await upsertAccount(user);
   return send(res,200,{user:publicUser(user)});
  }
  if(action==='update'){
   if(input.role!==undefined&&!db.accounts[index].isAdmin&&String(input.role)!==db.accounts[index].role)return send(res,403,{error:'An account role cannot be changed.'});
   const username=String(input.username||'').trim();
   if(db.accounts[index].isAdmin)return send(res,403,{error:'The administrator username is reserved and cannot be changed.'});
   if(!/^[A-Za-z0-9]{3,20}$/.test(username))return send(res,400,{error:'Invalid username.'});
   if(username.toLowerCase()===ADMIN_USERNAME)return send(res,409,{error:'That username is reserved.'});
   if(db.accounts.some((a,i)=>i!==index&&String(a.username||'').toLowerCase()===username.toLowerCase()))return usernameTaken(res,username);
   db.accounts[index].username=username;
   if(!await saveAccountOrRespond(res,db.accounts[index]))return;
   return send(res,200,{user:publicUser(db.accounts[index])});
  }
  return send(res,400,{error:'Unknown account action.'});
 }catch(e){console.error('[auth] request failed:',e);return send(res,503,{error:'We could not complete that request right now. Please try again.'});}
}
export default handler;
