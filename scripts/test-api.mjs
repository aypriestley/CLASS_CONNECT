import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { guard } from '../server/handlers/_lib.js';
import authHandler from '../server/handlers/auth.js';
import classDataHandler from '../server/handlers/class-data.js';
import { visibleClassData, enforceDmWriteAccess, preservePrivateData, enforceMessagePrivileges, mergeSharedData, enforceLeaderOnlyAreas, enforceDiscussionWriteAccess } from '../server/handlers/class-data.js';
import { mergeMessageNotifications } from '../server/handlers/push.js';
import { appendMessageAndPersist } from '../js/core/chat-persistence.js';
globalThis.location ||= { protocol: 'https:' };
const { S, registeredSchools, registeredDepts, registeredLevels } = await import('../js/core/store.js');
const api=readFileSync('api/[...path].js','utf8');
assert.match(api,/bodyParser:\s*false/,'Raw request body remains available for Paystack webhook signature verification');
for(const route of ['auth','class-data','cleanup-messages','dm-presence','download-url','github-download','file-download','paystack-webhook','platform-admin','push','upload-file','vip-payment'])assert.ok(api.includes(`${route}:`)||api.includes(`'${route}':`),`API route ${route} remains dispatched`);
const lib=readFileSync('server/handlers/_lib.js','utf8');
for(const table of ['cc_accounts','cc_communities','cc_community_data','cc_leader_approvals','cc_dm_presence','cc_files','cc_vip_payments','cc_platform_settings','cc_notifications','cc_push_subscriptions'])assert.ok(lib.includes(table),`Supabase table ${table} referenced`);
const vip=readFileSync('server/handlers/_vip.js','utf8');
assert.match(vip,/recordVipPayment/);assert.match(vip,/tx\.status !== 'success'/);
const payment=readFileSync('server/handlers/vip-payment.js','utf8');
assert.match(payment,/verifyPaystackReference/);assert.match(payment,/PAYSTACK_SECRET_KEY/);
const auth=readFileSync('server/handlers/auth.js','utf8');
assert.match(auth,/aypriestley/);assert.match(auth,/vipLifetime/);
assert.match(auth,/cc_accounts_username_unique/,'Registration matches the platform-wide username constraint');
assert.match(auth,/USERNAME_TAKEN/,'Username conflicts have a stable client error code');
assert.match(auth,/i!==index&&String\(a\.username\|\|''\)\.toLowerCase\(\)===username\.toLowerCase\(\)/,'Profile username updates check platform-wide conflicts');
const publicAuth=readFileSync('js/views/public.js','utf8');
assert.match(publicAuth,/USERNAME_TAKEN[\s\S]*fieldErr\(f, 'username', e\.message\)/,'Registration shows a duplicate username on the username field');
assert.match(publicAuth,/data-a="cancel-leader-application"/,'Pending leaders can cancel their application');
assert.match(publicAuth,/await deleteAccount\(\)/,'Cancelling a pending leader application removes only the signed-in account');
const usernameMigration=readFileSync('supabase-username-global-unique.sql','utf8');
assert.match(usernameMigration,/create unique index if not exists cc_accounts_username_unique[\s\S]*lower\(username\)/i,'The checked-in SQL rule is case-insensitive and global');
assert.doesNotMatch(usernameMigration,/create\s+unique\s+index\s+if\s+not\s+exists\s+cc_accounts_username_per_community/i,'The SQL file no longer reinstates the conflicting per-community policy');
{
 const keys=['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','AUTH_SECRET'];
 const oldEnv=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 const oldFetch=globalThis.fetch;
 process.env.SUPABASE_URL='https://class-connect-test.supabase.co';
 process.env.SUPABASE_SERVICE_ROLE_KEY='test-service-role-key-long-enough';
 process.env.AUTH_SECRET='test-auth-secret-that-is-long-enough-for-the-test';
 const makeRes=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},end(body){this.body=body;}});
 const makeReq=body=>({method:'POST',headers:{host:'class-connect.local',origin:'http://class-connect.local','x-forwarded-for':'198.51.100.10'},body});
 const register={action:'register',username:'Ayeni',password:'StrongPass123',email:'new-person@example.com',role:'leader',schoolName:'New University',departmentName:'Electrical Engineering',level:100,position:'Class Representative'};
 try{
  let calls=0;
  globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify([{id:'existing-user',username:'Ayeni',password_hash:'x',password_salt:'y',role:'leader',status:'active',is_admin:false,community_id:'another-community',account_data:{email:'existing@example.com'}}]),{status:200,headers:{'content-type':'application/json'}});};
  const knownConflict=makeRes();
  await authHandler(makeReq(register),knownConflict);
  const knownBody=JSON.parse(knownConflict.body);
  assert.equal(knownConflict.statusCode,409);
  assert.equal(knownBody.code,'USERNAME_TAKEN');
  assert.match(knownBody.error,/Ayeni.*already exists/i);
  assert.doesNotMatch(knownBody.error,/supabase|23505|cc_accounts/i);
  assert.equal(calls,1,'Known username conflicts stop before any account write');

  calls=0;
  globalThis.fetch=async(url,options={})=>{
   calls++;
   if(options.method==='POST')return new Response(JSON.stringify({code:'23505',details:'Key (lower(username))=(newleader) already exists.',hint:null,message:'duplicate key value violates unique constraint "cc_accounts_username_unique"'}),{status:409,headers:{'content-type':'application/json'}});
   return new Response('[]',{status:200,headers:{'content-type':'application/json'}});
  };
  const raceConflict=makeRes();
  await authHandler(makeReq({...register,username:'NewLeader'}),raceConflict);
  const raceBody=JSON.parse(raceConflict.body);
  assert.equal(raceConflict.statusCode,409);
  assert.equal(raceBody.code,'USERNAME_TAKEN');
  assert.match(raceBody.error,/NewLeader.*already exists/i);
  assert.doesNotMatch(raceBody.error,/supabase|23505|cc_accounts|constraint/i,'Database race details never reach the user');
  assert.equal(calls,2,'Race test reads accounts and attempts one insert');
 } finally {
  globalThis.fetch=oldFetch;
  for(const key of keys){if(oldEnv[key]===undefined)delete process.env[key];else process.env[key]=oldEnv[key];}
 }
}
{
 const oldEnv={url:process.env.SUPABASE_URL,key:process.env.SUPABASE_SERVICE_ROLE_KEY,secret:process.env.AUTH_SECRET},oldFetch=globalThis.fetch;
 const accountId='self-delete-test';process.env.SUPABASE_URL='https://class-connect-test.supabase.co';process.env.SUPABASE_SERVICE_ROLE_KEY='test-service-role-key-long-enough';process.env.AUTH_SECRET='test-auth-secret-that-is-long-enough-for-the-test';
 try{
  const payload=Buffer.from(JSON.stringify({id:accountId,exp:Date.now()+3600000})).toString('base64url');const sig=createHmac('sha256',process.env.AUTH_SECRET).update(payload).digest('base64url');
  let calls=0;globalThis.fetch=async(url,options={})=>{calls++;assert.equal(options.method,'DELETE','Self-delete performs no full account read');assert.match(String(url),/id=eq\.self-delete-test/);assert.match(String(url),/is_admin=eq\.false/);assert.match(String(url),/username=not\.ilike\.aypriestley/);return new Response(JSON.stringify([{id:accountId}]),{status:200,headers:{'content-type':'application/json'}});};
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},end(body){this.body=body;}};
  await authHandler({method:'POST',headers:{host:'class-connect.local',origin:'http://class-connect.local','x-forwarded-for':'198.51.100.211',cookie:`cc_session=${payload}.${sig}`},body:{action:'delete'}},res);
  assert.equal(res.statusCode,200,'A signed-in non-admin can delete their account');assert.equal(calls,1,'Self-delete uses one database request');assert.match(res.headers['set-cookie'],/Max-Age=0/,'Successful deletion clears the session cookie');
 }finally{globalThis.fetch=oldFetch;for(const[k,v]of Object.entries({SUPABASE_URL:oldEnv.url,SUPABASE_SERVICE_ROLE_KEY:oldEnv.key,AUTH_SECRET:oldEnv.secret})){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
}
{
 const oldEnv={url:process.env.SUPABASE_URL,key:process.env.SUPABASE_SERVICE_ROLE_KEY,secret:process.env.AUTH_SECRET},oldFetch=globalThis.fetch;
 process.env.SUPABASE_URL='https://class-connect-test.supabase.co';process.env.SUPABASE_SERVICE_ROLE_KEY='test-service-role-key-long-enough';process.env.AUTH_SECRET='test-auth-secret-that-is-long-enough-for-the-test';
 const accounts=[
  {id:'leader-1',username:'LeaderOne',password_hash:'x',password_salt:'y',role:'leader',status:'active',is_admin:false,community_id:'community-1',school:'Federal University of Technology Akure',department:'Electrical Engineering',level:100,account_data:{schoolId:'school-one',deptId:'dept-electrical',communityStatus:'published',founding:true}},
  {id:'leader-2',username:'LeaderTwo',password_hash:'x',password_salt:'y',role:'leader',status:'active',is_admin:false,community_id:'community-2',school:'Federal university of Technology Akure',department:'Computer Science',level:100,account_data:{schoolId:'school-duplicate',deptId:'dept-computer',communityStatus:'published',founding:true}},
 ];
 try{
  let saved=null;globalThis.fetch=async(_url,options={})=>{if(options.method==='POST'){saved=JSON.parse(options.body)[0];return new Response('',{status:201});}return new Response(JSON.stringify(accounts),{status:200,headers:{'content-type':'application/json'}});};
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},end(body){this.body=body;}};
  await authHandler({method:'POST',headers:{host:'class-connect.local',origin:'http://class-connect.local','x-forwarded-for':'198.51.100.212'},body:{action:'register',username:'NewLeader',password:'StrongPass123',email:'new-leader@example.com',role:'leader',schoolName:'FEDERAL UNIVERSITY OF TECHNOLOGY, AKURE',departmentName:'Mechatronics Engineering',level:100,position:'Class Representative'}},res);
  const body=JSON.parse(res.body);assert.equal(res.statusCode,201,'A leader can add a department under an existing school');assert.equal(saved.account_data.schoolId,'school-one','A new department reuses the existing school ID');assert.equal(body.directory.schools.length,1,'Case-variant legacy school records are presented as one school');assert.ok(body.directory.communities.every(c=>c.schoolId==='school-one'),'Directory communities use the canonical school ID');
 }finally{globalThis.fetch=oldFetch;for(const[k,v]of Object.entries({SUPABASE_URL:oldEnv.url,SUPABASE_SERVICE_ROLE_KEY:oldEnv.key,AUTH_SECRET:oldEnv.secret})){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
}
const cleanup=readFileSync('server/handlers/cleanup-messages.js','utf8');
assert.match(cleanup,/RETENTION_MS=60\*24\*60\*60\*1000/);assert.match(cleanup,/deleteStoredFile/);
console.log('API contract checks passed. Live Supabase, Paystack and Vercel tests require deployment credentials and are not simulated here.');
const persistedMessages=[];
const persistedMessage={id:'saved-message'};
await appendMessageAndPersist(persistedMessages,persistedMessage,async()=>true,'Save failed');
assert.deepEqual(persistedMessages,[persistedMessage],'A message remains in the list only after its save succeeds');
const rejectedMessages=[];
await assert.rejects(appendMessageAndPersist(rejectedMessages,{id:'rejected-message'},async()=>false,'Save failed'),/Save failed/);
assert.deepEqual(rejectedMessages,[],'A failed save removes the optimistic message so the composer can retry');
const chatSource=readFileSync('js/views/chat.js','utf8');
const chatUiSource=readFileSync('js/core/chatui.js','utf8');
assert.match(chatUiSource,/const failed = jobs\.filter[\s\S]*if\s*\(\s*!failed\.length\) \{ refresh\(true\); return; \}/,'Chat redraws after a message save completes');
assert.doesNotMatch(chatUiSource,/Recorder|toggleVoice|data-c="mic"|aria-label="Play voice note"/,'Chat UI no longer exposes audio recording or playback');
assert.doesNotMatch(chatSource,/allowVoice:\s*true/,'No chat screen enables voice sending');
for(const expression of [/appendMessageAndPersist\(d\.chat/,/appendMessageAndPersist\(live\(\)\.messages/,/appendMessageAndPersist\(d\.leaderChat/])assert.match(chatSource,expression,'Every shared chat type persists messages before reporting success');
assert.match(chatUiSource,/canUseGhost\(\)/,'Ghost Mode is gated by VIP status in the chat composer');
assert.match(chatUiSource,/cfg\.onEdit\(m\)/,'Message edits wait for their persistent save callback');
assert.match(chatUiSource,/m\.text = previous\.text/,'A failed message edit restores the original text');
assert.equal((chatSource.match(/onEdit: saveState/g)||[]).length,5,'General chat, groups, DMs and leaders lounge all persist message edits');
assert.match(readFileSync('css/styles.css','utf8'),/\.chat-item>\.li-t small\{[^}]*text-overflow:ellipsis;white-space:nowrap/,'Chat overview previews stay on one ellipsized line');
const paymentHandler=readFileSync('server/handlers/vip-payment.js','utf8');
assert.match(paymentHandler,/verifyPaystackReference\(reference\)/,'VIP membership is granted only after Paystack transaction verification');
assert.match(paymentHandler,/activateVerifiedVipTransaction\(tx\)/,'A verified successful checkout activates the account VIP period');
assert.match(readFileSync('js/app.js','utf8'),/await verifyVipPayment\(paystackReference\)/,'Successful checkout callbacks verify and apply the paid VIP membership');
const pwaSource=readFileSync('js/core/pwa.js','utf8');
assert.match(pwaSource,/beforeinstallprompt/,'PWA captures native install prompts');
assert.match(pwaSource,/navigator\.serviceWorker\.register\('\/sw\.js'\)/,'PWA registers its service worker');
assert.doesNotMatch(pwaSource,/addEventListener\('load'/,'PWA setup does not wait for a load event that may have already fired');
assert.match(readFileSync('sw.js','utf8'),/cc-v28-chat-preview-edit-fix/,'PWA cache version changes when install assets change');
assert.match(readFileSync('sw.js','utf8'),/addEventListener\('push'/,'Service worker displays background push notifications');
assert.match(pwaSource,/enablePushNotifications/,'Account can opt in to push notifications');
const storageSource=readFileSync('js/core/storage.js','utf8');
for(const event of ["'focus'","'pageshow'","'online'"])assert.ok(storageSource.includes(`addEventListener(${event}`),`Shared data refreshes on ${event.slice(1,-1)}`);
assert.match(storageSource,/visibilitychange[\s\S]*refreshRemoteForCurrentUser/,'Shared data refreshes when the app becomes visible');
assert.match(storageSource,/pullFlightKey/,'Foreground refreshes coalesce instead of being dropped during an in-flight pull');
const announcementView=readFileSync('js/views/announcements.js','utf8');
assert.match(announcementView,/ann-replies/,'Announcements expose a reply interface');
assert.match(announcementView,/await saveState\(\)/,'Announcement replies persist before showing success');
const assignmentView=readFileSync('js/views/assignments.js','utf8');
assert.match(assignmentView,/await saveState\(\)/,'Assignment replies persist before showing success');
assert.match(assignmentView,/data-as-reply-count/,'Assignment reply counts update immediately');
assert.match(assignmentView,/reply\.deleted = true[\s\S]*await saveState\(\)/,'Removing an assignment reply persists its tombstone before updating the visible count');
const authSource=readFileSync('js/core/auth.js','utf8');
assert.match(authSource,/const d=await api\('me'\);if\(d\.directory\)populateDirectory\(d\.directory\);if\(!d\.user\)/,'Signed-out devices retain the public community directory returned by auth bootstrap');
const signUpSource=authSource.slice(authSource.indexOf('export async function signUpAccount'),authSource.indexOf('export async function resolveInvite'));
assert.doesNotMatch(signUpSource,/await loadState\(/,'Successful sign-up does not wait for class-data hydration before returning');
assert.match(signUpSource,/refreshAfterAuth\(user\)/,'Sign-up starts background hydration after establishing the local session');
assert.match(readFileSync('js/app.js','utf8'),/cc:auth-hydrated[\s\S]*rerender\(\)/,'The active route refreshes when post-auth hydration finishes');
assert.match(publicAuth,/busy\(f, true, 'Creating account…'\)/,'Registration provides immediate progress feedback');
const signOutSource=authSource.slice(authSource.indexOf('export async function signOutAccount()'));
assert.ok(signOutSource.indexOf('clearAuthenticatedState()')<signOutSource.indexOf('await pendingSave'),'Logout clears the local session before waiting on network work');
const shellSource=readFileSync('js/core/shell.js','utf8');
const leaderSource=readFileSync('js/views/leader.js','utf8');
assert.doesNotMatch(shellSource,/manager-banner|dismiss-manager-banner/,'The platform-manager notice is absent from everyday app screens');
assert.match(leaderSource,/class="card platform-view-context"/,'The Platform Console shows the current community view');
assert.match(leaderSource,/data-a="admin-switch"/,'The community-switch action remains available inside Platform Console');
assert.match(leaderSource,/Switching changes only the manager’s view/,'The relocated control makes its view-only effect clear');
assert.match(leaderSource,/adminEnterCommunity\(el\.dataset\.cid\)/,'Community switching still uses the existing view-only helper');
const styleSource=readFileSync('css/styles.css','utf8');
assert.match(styleSource,/\.mode-banner\{[^}]*position:relative/,'Example-mode notices stay in normal document flow');
assert.match(styleSource,/\.main:has\(\.screen\.flush\)\{display:flex;flex-direction:column\}/,'Flush chat screens fit the remaining main viewport height');
assert.match(styleSource,/\.li\[data-admin-q\]\{flex-wrap:wrap/,'Platform Console account controls wrap on smaller screens');
assert.match(styleSource,/#platform-console \.stack>\.card>\.row\{flex-wrap:wrap/,'Community action rows wrap on smaller screens');
assert.match(styleSource,/\.topbar:has\(\[data-a="n-unread"\]\)\{align-items:flex-start;flex-wrap:wrap/,'Notifications heading and actions reflow at narrow phone widths');
assert.match(styleSource,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/,'Academic category cards can shrink below long intrinsic names');
assert.match(styleSource,/\.cat b\{font-size:15px;overflow-wrap:anywhere\}/,'Long academic category names wrap');
assert.match(styleSource,/\.pdf-big>div\{min-width:0;overflow-wrap:anywhere\}/,'PDF preview filenames wrap instead of overflowing');
const uiSource=readFileSync('js/core/ui.js','utf8');
assert.match(uiSource,/window\.matchMedia\?\.\('\(max-width: 859px\)'\)\?\.matches/,'Small-screen sheets avoid focusing form fields that open the keyboard');
assert.match(uiSource,/role="dialog" aria-modal="true" tabindex="-1"/,'Sheets have a focusable fallback target on mobile');
const routeEntry=(await import('../api/[...path].js')).default;
const response={headers:{},setHeader(k,v){this.headers[k]=v},end(v){this.body=v}};
await routeEntry({method:'GET',query:{path:'config'},headers:{}},response);
assert.equal(response.statusCode,200,'Catch-all routes the existing /api/config URL');
assert.equal(JSON.parse(response.body).remoteConfigured,false,'Public runtime config does not expose the backend provider');
const {VIP_PLANS}=await import('../server/handlers/_vip.js');
assert.equal(VIP_PLANS.monthly.amount,100000);assert.equal(VIP_PLANS.yearly.amount,1000000);
const studentId='11111111-1111-4111-8111-111111111111', leaderId='22222222-2222-4222-8222-222222222222', otherId='33333333-3333-4333-8333-333333333333';
const student={id:studentId,role:'student',status:'active',communityId:'community-1'};
const leader={id:leaderId,role:'leader',status:'active',communityId:'community-1',perms:{inbox:true}};
const studentAlert=mergeMessageNotifications({communityId:'community-1',nextData:{dms:{[studentId]:[{id:'new-dm',senderId:leaderId,ts:4,type:'text',text:'Welcome'}]}},accounts:[student,leader],notifications:{}});
assert.equal(studentAlert[studentId][0].route,'/contact-rep','Student DM notifications open the student representative chat');
const leaderAlert=mergeMessageNotifications({communityId:'community-1',nextData:{dms:{[studentId]:[{id:'new-dm-2',senderId:studentId,ts:5,type:'text',text:'Question'}]}},accounts:[student,leader],notifications:{}});
assert.equal(leaderAlert[leaderId][0].route,`/leader/inbox/${studentId}`,'Leader DM notifications open the correct inbox thread');
const oldMessage={id:'m1',senderId:studentId,ts:1,type:'text',text:'Hello'};
const original={dms:{[studentId]:[oldMessage],[otherId]:[{id:'m2',senderId:otherId,ts:2,type:'text',text:'Private'}]},leaderChat:[{id:'lc1'}]};
assert.deepEqual(Object.keys(visibleClassData(student,original).dms),[studentId],'Students can only read their own DM thread');
assert.deepEqual(visibleClassData(student,original).leaderChat,[],'Students cannot read leaders-only chat');
assert.equal(Object.keys(visibleClassData(leader,original).dms).length,2,'Inbox-authorized leaders can read community DM threads');
const ownMessage={id:'m3',senderId:studentId,ts:3,type:'text',text:'Saved'};
enforceDmWriteAccess(student,'community-1',original,{dms:{[studentId]:[oldMessage,ownMessage]}},[student,leader]);
assert.throws(()=>enforceDmWriteAccess(student,'community-1',original,{dms:{'not-a-user-id':[{id:'m6',senderId:studentId,ts:6,type:'text',text:'Invalid'}]}},[student,leader]),/Invalid private-message conversation/);
assert.throws(()=>enforceDmWriteAccess(student,'community-1',original,{dms:{[otherId]:[{id:'m4',senderId:studentId,ts:4,type:'text',text:'Forged'}]}},[student,leader]),/cannot read or change/i);
assert.deepEqual(preservePrivateData(student,original,{dms:{[studentId]:[oldMessage,ownMessage]}}).dms[otherId],original.dms[otherId],'Student saves preserve every other private thread');
const discussionBase={announcements:[{id:'an-merge',title:'Notice',by:leaderId,replies:[{id:'an-r1',authorId:studentId,text:'One',ts:1}]}],assignments:[{id:'as-merge',title:'Task',by:leaderId,replies:[{id:'as-r1',authorId:studentId,text:'One',ts:1}]}]};
const staleDiscussion={announcements:[{id:'an-merge',title:'Notice',by:leaderId,replies:[{id:'an-r2',authorId:otherId,text:'Two',ts:2}]}],assignments:[{id:'as-merge',title:'Task',by:leaderId,replies:[{id:'as-r2',authorId:otherId,text:'Two',ts:2}]}]};
const mergedDiscussion=mergeSharedData(discussionBase,staleDiscussion);
assert.deepEqual(mergedDiscussion.announcements[0].replies.map(r=>r.id).sort(),['an-r1','an-r2'],'Stale announcement saves preserve concurrent replies');
assert.deepEqual(mergedDiscussion.assignments[0].replies.map(r=>r.id).sort(),['as-r1','as-r2'],'Stale assignment saves preserve concurrent replies');
assert.doesNotThrow(()=>enforceLeaderOnlyAreas(student,discussionBase,{...discussionBase,announcements:[{...discussionBase.announcements[0],replies:[...discussionBase.announcements[0].replies,{id:'an-r3',authorId:studentId,text:'Three',ts:3}]}]}),'Students may reply without changing leader-owned announcement content');
assert.throws(()=>enforceLeaderOnlyAreas(student,discussionBase,{...discussionBase,assignments:[{...discussionBase.assignments[0],title:'Forged'}]}),/Only approved leaders/,'Students cannot edit leader-owned assignment content');
assert.doesNotThrow(()=>enforceDiscussionWriteAccess(student,discussionBase,{...discussionBase,assignments:[{...discussionBase.assignments[0],replies:[...discussionBase.assignments[0].replies,{id:'as-r3',authorId:studentId,text:'Reply',ts:3}]}]}),'Students may add a reply under their own identity');
assert.throws(()=>enforceDiscussionWriteAccess(student,discussionBase,{...discussionBase,assignments:[{...discussionBase.assignments[0],replies:[...discussionBase.assignments[0].replies,{id:'forged-r',authorId:otherId,text:'Forged',ts:3}]}]}),/signed-in account/,'Users cannot post discussion replies as another member');
assert.throws(()=>enforceDiscussionWriteAccess(student,{...discussionBase,assignments:[{...discussionBase.assignments[0],replies:[{id:'other-r',authorId:otherId,text:'Other',ts:1}]}]},{...discussionBase,assignments:[{...discussionBase.assignments[0],replies:[{id:'other-r',authorId:otherId,text:'Tampered',ts:2}]}]}),/another person’s discussion reply/,'Users cannot edit another member’s reply');
const leaderMessage={id:'m5',senderId:leaderId,ts:5,type:'text',text:'Reply'};
enforceDmWriteAccess(leader,'community-1',original,{dms:{[studentId]:[oldMessage,leaderMessage]}},[student,leader]);
const ghostAttempt={id:'ghost-test',senderId:studentId,ts:6,type:'text',text:'Anonymous',ghost:true};
assert.throws(()=>enforceMessagePrivileges(student,{chat:[]},{chat:[ghostAttempt]}),/Ghost Mode is a VIP feature/,'Non-VIP message sends cannot enable Ghost Mode');
assert.doesNotThrow(()=>enforceMessagePrivileges({...student,vipUntil:Date.now()+60000},{chat:[]},{chat:[ghostAttempt]}),'Active VIP members can send Ghost Mode messages');
const ordinaryMessage={id:'ordinary-test',senderId:studentId,ts:6,type:'text',text:'Existing post',ghost:false};
const editedMessage={...ordinaryMessage,text:'Updated post',editedAt:Date.now()};
assert.throws(()=>enforceMessagePrivileges(student,{chat:[ordinaryMessage]},{chat:[editedMessage]}),/Only VIP members can edit/,'Non-VIP accounts cannot edit an existing message');
assert.doesNotThrow(()=>enforceMessagePrivileges({...student,vipUntil:Date.now()+60000},{chat:[ordinaryMessage]},{chat:[editedMessage]}),'Active VIP members can edit their own text messages');
assert.throws(()=>enforceMessagePrivileges({...student,vipUntil:Date.now()-1},{chat:[ordinaryMessage]},{chat:[editedMessage]}),/Only VIP members can edit/,'Expired memberships cannot edit messages');
assert.throws(()=>enforceMessagePrivileges(student,{chat:[ordinaryMessage]},{chat:[{...ordinaryMessage,ghost:true}]}),/Ghost Mode is a VIP feature/,'Non-VIP users cannot switch an existing message into Ghost Mode');
const legacyGhost={id:'legacy-ghost',senderId:studentId,ts:7,type:'text',text:'Old anonymous message',ghost:true};
assert.doesNotThrow(()=>enforceMessagePrivileges(student,{chat:[legacyGhost]},{chat:[legacyGhost]}),'Existing Ghost Mode messages remain readable after the feature becomes VIP-only');
assert.deepEqual(visibleClassData(student,{chat:[legacyGhost]}).chat,[legacyGhost],'Legacy Ghost Mode messages remain visible to community members');
const savedEnv={url:process.env.SUPABASE_URL,key:process.env.SUPABASE_SERVICE_ROLE_KEY,secret:process.env.AUTH_SECRET,fetch:globalThis.fetch};
const liveCommunityId='abcdef0123456789abcdef0123456789';
const mockAccounts=[
  {id:studentId,username:'student',role:'student',status:'active',is_admin:false,community_id:liveCommunityId,account_data:{}},
  {id:leaderId,username:'leader',role:'leader',status:'active',is_admin:false,community_id:liveCommunityId,account_data:{founding:true,perms:{inbox:true}}},
  {id:otherId,username:'otherstudent',role:'student',status:'active',is_admin:false,community_id:liveCommunityId,account_data:{prefs:{announcements:false,assignments:false}}},
];
let notificationRows=[];
let storedCommunity={community_id:liveCommunityId,data:{chat:[],leaderChat:[],dms:{}},updated_by:null,updated_at:new Date(Date.now()-5000).toISOString()};
let classDataReadBarrier=null;
process.env.SUPABASE_URL='https://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY='test-service-role-key-0123456789';
process.env.AUTH_SECRET='test-auth-secret-0123456789-abcdef';
const mockResponse=(body=[],status=200)=>({ok:status>=200&&status<300,status,text:async()=>body===null||body===undefined?'':JSON.stringify(body)});
globalThis.fetch=async(input,options={})=>{
  const url=new URL(String(input));
  const table=url.pathname.split('/').pop();
  const method=options.method||'GET';
  if(table==='cc_accounts')return mockResponse(mockAccounts);
  if(table==='cc_community_data'){
    if(method==='GET'){
      const snapshot=storedCommunity?structuredClone(storedCommunity):null;
      if(classDataReadBarrier){const barrier=classDataReadBarrier;barrier.readers++;if(barrier.readers===2){classDataReadBarrier=null;barrier.release();}await barrier.promise;}
      return mockResponse(snapshot?[snapshot]:[]);
    }
    if(method==='PATCH'){
      const expected=url.searchParams.get('updated_at')?.replace(/^eq\./,'');
      if(!storedCommunity||storedCommunity.updated_at!==expected)return mockResponse([]);
      storedCommunity={...storedCommunity,...JSON.parse(options.body)};
      return mockResponse([{community_id:storedCommunity.community_id}]);
    }
    if(method==='POST'){
      if(storedCommunity)return mockResponse([]);
      storedCommunity=JSON.parse(options.body)[0];
      return mockResponse([storedCommunity]);
    }
  }
  if(table==='cc_communities')return mockResponse([]);
  if(table==='cc_notifications'){
    const userFilter=url.searchParams.get('user_id')?.replace(/^eq\./,'');
    const communityFilter=url.searchParams.get('community_id')?.replace(/^eq\./,'');
    if(method==='GET')return mockResponse(notificationRows.filter(n=>(!userFilter||n.user_id===userFilter)&&(!communityFilter||n.community_id===communityFilter)));
    if(method==='DELETE'){notificationRows=notificationRows.filter(n=>!((!userFilter||n.user_id===userFilter)&&(!communityFilter||n.community_id===communityFilter)));return mockResponse([]);}
    if(method==='POST'){notificationRows.push(...JSON.parse(options.body).map(n=>({...n,created_at:new Date().toISOString()})));return mockResponse([]);}
  }
  if(table==='cc_push_subscriptions')return mockResponse([]);
  return mockResponse({error:'Unexpected mocked Supabase request'},500);
};
const sessionFor=(id)=>{const payload=Buffer.from(JSON.stringify({id,exp:Date.now()+60000})).toString('base64url');return `${payload}.${createHmac('sha256',process.env.AUTH_SECRET).update(payload).digest('base64url')}`;};
const invokeClassData=async(id,method,body,query={})=>{
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},end(v){this.body=v;}};
  await classDataHandler({method,query,headers:{cookie:`cc_session=${sessionFor(id)}`,host:'class-connect.test',origin:'https://class-connect.test'},body},res);
  return {status:res.statusCode,body:JSON.parse(res.body)};
};
try{
  const firstSha=storedCommunity.updated_at;
  const generalMessage={id:'general-test',senderId:studentId,ts:10,type:'text',text:'General test'};
  const studentDm={id:'student-dm-test',senderId:studentId,ts:11,type:'text',text:'Private test'};
  const studentWrite=await invokeClassData(studentId,'POST',{communityId:liveCommunityId,community:{id:liveCommunityId,school:'Test',dept:'CS',level:100,status:'published'},data:{chat:[generalMessage],leaderChat:[],dms:{[studentId]:[studentDm]}},notifications:[],sha:firstSha});
  assert.equal(studentWrite.status,200,'A valid student chat/DM write is accepted by the class-data API');
  assert.equal(storedCommunity.data.chat.length,1,'General chat reaches the Supabase-backed store');
  assert.equal(storedCommunity.data.dms[studentId].length,1,'A student DM reaches the Supabase-backed store');
  let releaseReads;
  classDataReadBarrier={readers:0,promise:new Promise(resolve=>{releaseReads=resolve;}),release:()=>releaseReads()};
  const raceSha=storedCommunity.updated_at;
  const raceGeneral={id:'race-general',senderId:studentId,ts:14,type:'text',text:'Concurrent general chat'};
  const raceInbox={id:'race-inbox',senderId:studentId,ts:15,type:'text',text:'Concurrent inbox message'};
  const raceCommunity={id:liveCommunityId,school:'Test',dept:'CS',level:100,status:'published'};
  const raceDataA={...structuredClone(storedCommunity.data),chat:[...storedCommunity.data.chat,raceGeneral]};
  const raceDataB={...structuredClone(storedCommunity.data),dms:{...storedCommunity.data.dms,[studentId]:[...storedCommunity.data.dms[studentId],raceInbox]}};
  const racePayloadA={communityId:liveCommunityId,community:raceCommunity,data:raceDataA,notifications:[],sha:raceSha};
  const racePayloadB={communityId:liveCommunityId,community:raceCommunity,data:raceDataB,notifications:[],sha:raceSha};
  const raceResults=await Promise.all([invokeClassData(studentId,'POST',racePayloadA),invokeClassData(studentId,'POST',racePayloadB)]);
  assert.deepEqual(raceResults.map(r=>r.status).sort(),[200,409],'Concurrent writes to the same Supabase row cannot both overwrite one another');
  const rejectedRace=raceResults[0].status===409?racePayloadA:racePayloadB;
  const retryRace=await invokeClassData(studentId,'POST',rejectedRace);
  assert.equal(retryRace.status,200,'A stale client can retry after the server merges the latest shared data');
  assert.ok(storedCommunity.data.chat.some(m=>m.id===raceGeneral.id),'A concurrent General Chat message survives a competing inbox save');
  assert.ok(storedCommunity.data.dms[studentId].some(m=>m.id===raceInbox.id),'A concurrent inbox message survives a competing General Chat save');
  const savedChatBeforeGhost=storedCommunity.data.chat.length;
  const ghostWrite=await invokeClassData(studentId,'POST',{communityId:liveCommunityId,community:{id:liveCommunityId,school:'Test',dept:'CS',level:100,status:'published'},data:{...storedCommunity.data,chat:[...storedCommunity.data.chat,{id:'api-ghost-test',senderId:studentId,ts:13,type:'text',text:'Anonymous',ghost:true}]},notifications:[],sha:storedCommunity.updated_at});
  assert.equal(ghostWrite.status,403,'The class-data API rejects a non-VIP Ghost Mode message');
  assert.match(ghostWrite.body.error,/Ghost Mode is a VIP feature/);
  assert.equal(storedCommunity.data.chat.length,savedChatBeforeGhost,'A rejected non-VIP Ghost Mode message is not persisted');
  const leaderReply={id:'leader-dm-test',senderId:leaderId,ts:12,type:'text',text:'Reply test'};
  const leaderWrite=await invokeClassData(leaderId,'POST',{communityId:liveCommunityId,community:{id:liveCommunityId,school:'Test',dept:'CS',level:100,status:'published'},data:{...storedCommunity.data,dms:{[studentId]:[...storedCommunity.data.dms[studentId],leaderReply]}},notifications:[],sha:storedCommunity.updated_at});
  assert.equal(leaderWrite.status,200,'An inbox-authorized leader can reply to the student thread');
  const studentRead=await invokeClassData(studentId,'GET',undefined,{communityId:liveCommunityId});
  assert.equal(studentRead.status,200,'The student can reload shared class data');
  assert.equal(studentRead.body.data.dms[studentId].length,3,'The student receives the saved leader reply and concurrent inbox message on read-back');
  assert.ok(studentRead.body.data.dms[studentId].some(m=>m.id===leaderReply.id),'The leader inbox reply reaches the student on read-back');
  assert.deepEqual(Object.keys(studentRead.body.data.dms),[studentId],'The API still hides every other student DM thread');
  assert.ok(studentRead.body.notifications.some(n=>n.type==='dm'),'A private-message notification is persisted to the intended recipient');
  const beforeDiscussion=storedCommunity.data;
  const notice={id:'announcement-notification-test',title:'Test notice',body:'Test',by:leaderId,ts:20,pinned:false,attachments:[],replies:[{id:'announcement-reply-old-1',authorId:leaderId,text:'Earlier reply one',ts:18},{id:'announcement-reply-old-2',authorId:leaderId,text:'Earlier reply two',ts:19}]};
  const assignment={id:'assignment-notification-test',title:'Test assignment',by:leaderId,ts:21,due:Date.now()+86400000,attachments:[],replies:[{id:'assignment-reply-old-1',authorId:leaderId,text:'Earlier reply one',ts:18},{id:'assignment-reply-old-2',authorId:leaderId,text:'Earlier reply two',ts:19}]};
  const contentWrite=await invokeClassData(leaderId,'POST',{communityId:liveCommunityId,community:{id:liveCommunityId,school:'Test',dept:'CS',level:100,status:'published'},data:{...beforeDiscussion,announcements:[notice],assignments:[assignment]},notifications:[],sha:storedCommunity.updated_at});
  assert.equal(contentWrite.status,200,'A leader can publish discussion-enabled announcements and assignments');
  const contentRead=await invokeClassData(studentId,'GET',undefined,{communityId:liveCommunityId});
  assert.ok(contentRead.body.notifications.some(n=>n.type==='announcement'),'New announcements generate persistent notifications');
  assert.ok(contentRead.body.notifications.some(n=>n.type==='assignment'),'New assignments generate persistent notifications');
  assert.equal((await invokeClassData(otherId,'GET',undefined,{communityId:liveCommunityId})).body.notifications.filter(n=>n.type==='announcement'||n.type==='assignment').length,0,'Notification preferences are respected for server-generated events');
  const updatedAnnouncements=contentRead.body.data.announcements.map(item=>({...item,replies:item.id===notice.id?[...item.replies,{id:'announcement-reply-test',authorId:studentId,text:'A reply',ts:30}]:item.replies}));
  const updatedAssignments=contentRead.body.data.assignments.map(item=>({...item,replies:item.id===assignment.id?[...item.replies,{id:'assignment-reply-test',authorId:studentId,text:'Another reply',ts:31}]:item.replies}));
  const replyWrite=await invokeClassData(studentId,'POST',{communityId:liveCommunityId,community:{id:liveCommunityId,school:'Test',dept:'CS',level:100,status:'published'},data:{...contentRead.body.data,announcements:updatedAnnouncements,assignments:updatedAssignments},notifications:contentRead.body.notifications,sha:contentRead.body.sha});
  assert.equal(replyWrite.status,200,'Students can reply to announcements and assignments without changing leader content');
  const leaderRead=await invokeClassData(leaderId,'GET',undefined,{communityId:liveCommunityId});
  assert.equal(leaderRead.body.data.announcements.find(item=>item.id===notice.id).replies.length,3,'An announcement gains a third reply alongside two existing replies');
  assert.ok(leaderRead.body.data.announcements.find(item=>item.id===notice.id).replies.some(r=>r.id==='announcement-reply-test'),'The third announcement reply is readable after saving');
  assert.equal(leaderRead.body.data.assignments.find(item=>item.id===assignment.id).replies.length,3,'An assignment gains a third reply alongside two existing replies');
  assert.ok(leaderRead.body.data.assignments.find(item=>item.id===assignment.id).replies.some(r=>r.id==='assignment-reply-test'),'The third assignment reply is readable after saving');
  assert.ok(leaderRead.body.notifications.some(n=>n.type==='announcement'&&n.title==='New reply on announcement'&&n.route==='/announcements/'+notice.id),'Announcement reply notifications have the correct type and deep link');
  assert.ok(leaderRead.body.notifications.some(n=>n.type==='assignment'&&n.title==='New reply to assignment'),'Assignment reply notifications are persisted');
}finally{
  globalThis.fetch=savedEnv.fetch;
  if(savedEnv.url===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=savedEnv.url;
  if(savedEnv.key===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=savedEnv.key;
  if(savedEnv.secret===undefined)delete process.env.AUTH_SECRET;else process.env.AUTH_SECRET=savedEnv.secret;
}
const responseFactory=()=>({headers:{},setHeader(k,v){this.headers[k]=v},end(v){this.body=v}});
for(let i=0;i<15;i++){const res=responseFactory();await authHandler({method:'POST',headers:{host:'class-connect.test',origin:'https://class-connect.test','x-forwarded-for':'192.0.2.210'},body:{action:'logout'}},res);assert.equal(res.statusCode,200,'Repeated logout remains successful');}
const limitedReq={method:'POST',headers:{host:'class-connect.test',origin:'https://class-connect.test','x-forwarded-for':'192.0.2.210'}};
assert.equal(guard(limitedReq,responseFactory(),{max:1}),true,'Logout calls do not consume the auth action bucket');
const limitedRes=responseFactory();assert.equal(guard(limitedReq,limitedRes,{max:1}),false,'Non-logout auth actions remain rate limited');assert.equal(limitedRes.statusCode,429);
console.log('Catch-all dispatch and VIP price checks passed.');

// Regression checks for the chat and Back-button fixes.
assert.match(chatSource,/getMessages:\s*\(\)\s*=>\s*live\(\)\.messages/,'Group chat reads its messages fresh after every sync');
assert.doesNotMatch(chatSource,/getMessages:\s*\(\)\s*=>\s*g\.messages/,'Group chat never holds a stale group object');
assert.match(chatUiSource,/still inside the tap/,'Sending clears the box immediately and keeps the keyboard open');
const routerSource=readFileSync('js/core/router.js','utf8');
assert.match(routerSource,/export function back\(fallback = '\/'\) \{ go\(fallback, \{ replace: true \}\); \}/,'Header back arrows route directly to their declared parent');
assert.match(routerSource,/goingBack && to > 0/,'Phone Back normalizes nested screens to Home');
assert.match(routerSource,/without our ccIdx marker/,'Unstamped mobile history preserves Login and Sign Up routes');
const storeSource=readFileSync('js/core/store.js','utf8');
assert.match(storeSource,/joinableLevels = \(deptId\) => \[\.\.\.new Set\(/,'Published class levels are not duplicated in community selectors');
assert.match(storeSource,/registeredLevels = \(deptId\) => \[\.\.\.new Set\(/,'Registered class levels are not duplicated in registration selectors');
{
 const previous={schools:S.schools,departments:S.departments,communities:S.communities};
 S.schools=[{id:'draft-school',name:'Draft School'}];
 S.departments=[{id:'draft-dept',schoolId:'draft-school',name:'Draft Department'}];
 S.communities=[{id:'draft-community',schoolId:'draft-school',deptId:'draft-dept',level:100,status:'setup'}];
 assert.deepEqual(registeredSchools(),[],'A school with only an unpublished community is not registered publicly');
 assert.deepEqual(registeredDepts('draft-school'),[],'A department with only an unpublished community is not registered publicly');
 assert.deepEqual(registeredLevels('draft-dept'),[],'An unpublished level is not offered for student registration');
 S.communities[0].status='published';
 assert.equal(registeredSchools().length,1,'Publishing the community makes its school count');
 assert.equal(registeredDepts('draft-school').length,1,'Publishing the community makes its department count');
 assert.deepEqual(registeredLevels('draft-dept'),[100],'Publishing the community makes its level available');
 S.schools=previous.schools;S.departments=previous.departments;S.communities=previous.communities;
}
assert.match(readFileSync('js/core/ui.js','utf8'),/popstate/,'The phone Back button closes open sheets');
assert.match(readFileSync('js/core/ui.js','utf8'),/cc-sheet-history-pop/,'Sheet history consumption is announced to the router');
assert.match(readFileSync('js/core/router.js','utf8'),/sheetPops/,'Router ignores popstates already consumed by sheets');
assert.match(readFileSync('sw.js','utf8'),/chat-persistence\.js/,'Service worker caches the chat persistence module');
assert.match(readFileSync('js/core/dmstate.js','utf8'),/unreadChatCount/,'Chat badges include numeric unread message counts');
assert.match(readFileSync('js/core/storage.js','utf8'),/chatRead/,'Chat read stamps survive normalization and sync');
assert.match(readFileSync('js/views/account.js','utf8'),/void saveState\(\)/,'Notification read actions flush their state');
console.log('Chat and Back-button regression checks passed.');
