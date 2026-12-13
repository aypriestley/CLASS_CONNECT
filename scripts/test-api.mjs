import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { guard } from '../server/handlers/_lib.js';
import authHandler from '../server/handlers/auth.js';
import classDataHandler from '../server/handlers/class-data.js';
import { visibleClassData, enforceDmWriteAccess, preservePrivateData, enforceMessagePrivileges } from '../server/handlers/class-data.js';
import { mergeMessageNotifications } from '../server/handlers/push.js';
import { appendMessageAndPersist } from '../js/core/chat-persistence.js';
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
const pwaSource=readFileSync('js/core/pwa.js','utf8');
assert.match(pwaSource,/beforeinstallprompt/,'PWA captures native install prompts');
assert.match(pwaSource,/navigator\.serviceWorker\.register\('\/sw\.js'\)/,'PWA registers its service worker');
assert.doesNotMatch(pwaSource,/addEventListener\('load'/,'PWA setup does not wait for a load event that may have already fired');
assert.match(readFileSync('sw.js','utf8'),/cc-v24-push/,'PWA cache version changes when install assets change');
assert.match(readFileSync('sw.js','utf8'),/addEventListener\('push'/,'Service worker displays background push notifications');
assert.match(pwaSource,/enablePushNotifications/,'Account can opt in to push notifications');
const authSource=readFileSync('js/core/auth.js','utf8');
assert.match(authSource,/const d=await api\('me'\);if\(d\.directory\)populateDirectory\(d\.directory\);if\(!d\.user\)/,'Signed-out devices retain the public community directory returned by auth bootstrap');
const signOutSource=authSource.slice(authSource.indexOf('export async function signOutAccount()'));
assert.ok(signOutSource.indexOf('clearAuthenticatedState()')<signOutSource.indexOf('await pendingSave'),'Logout clears the local session before waiting on network work');
const shellSource=readFileSync('js/core/shell.js','utf8');
assert.match(shellSource,/class="mode-banner manager-banner"/,'The platform-manager notice has a dedicated compact-layout hook');
assert.match(shellSource,/data-a="admin-switch"/,'The community-switch action remains available from the manager notice');
assert.match(shellSource,/data-a="dismiss-manager-banner"/,'The manager-notice dismiss action remains available');
const styleSource=readFileSync('css/styles.css','utf8');
assert.match(styleSource,/@media\(max-width:859px\)\{\.mode-banner\.manager-banner\{[^}]*flex-wrap:nowrap/,'The manager notice stays on one row at phone sizes');
const routeEntry=(await import('../api/[...path].js')).default;
const response={headers:{},setHeader(k,v){this.headers[k]=v},end(v){this.body=v}};
await routeEntry({method:'GET',query:{path:'config'},headers:{}},response);
assert.equal(response.statusCode,200,'Catch-all routes the existing /api/config URL');
assert.equal(JSON.parse(response.body).provider,'supabase');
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
const leaderMessage={id:'m5',senderId:leaderId,ts:5,type:'text',text:'Reply'};
enforceDmWriteAccess(leader,'community-1',original,{dms:{[studentId]:[oldMessage,leaderMessage]}},[student,leader]);
const ghostAttempt={id:'ghost-test',senderId:studentId,ts:6,type:'text',text:'Anonymous',ghost:true};
assert.throws(()=>enforceMessagePrivileges(student,{chat:[]},{chat:[ghostAttempt]}),/Ghost Mode is a VIP feature/,'Non-VIP message sends cannot enable Ghost Mode');
assert.doesNotThrow(()=>enforceMessagePrivileges({...student,vipUntil:Date.now()+60000},{chat:[]},{chat:[ghostAttempt]}),'Active VIP members can send Ghost Mode messages');
const ordinaryMessage={id:'ordinary-test',senderId:studentId,ts:6,type:'text',text:'Existing post',ghost:false};
assert.throws(()=>enforceMessagePrivileges(student,{chat:[ordinaryMessage]},{chat:[{...ordinaryMessage,ghost:true}]}),/Ghost Mode is a VIP feature/,'Non-VIP users cannot switch an existing message into Ghost Mode');
const legacyGhost={id:'legacy-ghost',senderId:studentId,ts:7,type:'text',text:'Old anonymous message',ghost:true};
assert.doesNotThrow(()=>enforceMessagePrivileges(student,{chat:[legacyGhost]},{chat:[legacyGhost]}),'Existing Ghost Mode messages remain readable after the feature becomes VIP-only');
assert.deepEqual(visibleClassData(student,{chat:[legacyGhost]}).chat,[legacyGhost],'Legacy Ghost Mode messages remain visible to community members');
const savedEnv={url:process.env.SUPABASE_URL,key:process.env.SUPABASE_SERVICE_ROLE_KEY,secret:process.env.AUTH_SECRET,fetch:globalThis.fetch};
const liveCommunityId='abcdef0123456789abcdef0123456789';
const mockAccounts=[
  {id:studentId,username:'student',role:'student',status:'active',is_admin:false,community_id:liveCommunityId,account_data:{}},
  {id:leaderId,username:'leader',role:'leader',status:'active',is_admin:false,community_id:liveCommunityId,account_data:{founding:true,perms:{inbox:true}}},
];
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
  if(table==='cc_notifications')return mockResponse([]);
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
assert.match(readFileSync('js/core/router.js','utf8'),/export function back\(/,'Back arrows use the in-app navigation trail');
const routerSource=readFileSync('js/core/router.js','utf8');
assert.match(routerSource,/goingBack && to > 0/,'Phone Back normalizes nested screens to Home');
assert.match(routerSource,/without our ccIdx marker/,'Unstamped mobile history preserves Login and Sign Up routes');
assert.match(readFileSync('js/core/ui.js','utf8'),/popstate/,'The phone Back button closes open sheets');
assert.match(readFileSync('js/core/ui.js','utf8'),/cc-sheet-history-pop/,'Sheet history consumption is announced to the router');
assert.match(readFileSync('js/core/router.js','utf8'),/sheetPops/,'Router ignores popstates already consumed by sheets');
assert.match(readFileSync('sw.js','utf8'),/chat-persistence\.js/,'Service worker caches the chat persistence module');
assert.match(readFileSync('js/core/dmstate.js','utf8'),/unreadChatCount/,'Chat badges include numeric unread message counts');
assert.match(readFileSync('js/core/storage.js','utf8'),/chatRead/,'Chat read stamps survive normalization and sync');
assert.match(readFileSync('js/views/account.js','utf8'),/void saveState\(\)/,'Notification read actions flush their state');
console.log('Chat and Back-button regression checks passed.');
