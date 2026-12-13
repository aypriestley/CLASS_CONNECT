import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { guard } from '../server/handlers/_lib.js';
import authHandler from '../server/handlers/auth.js';
import classDataHandler from '../server/handlers/class-data.js';
import { visibleClassData, enforceDmWriteAccess, preservePrivateData, enforceMessagePrivileges, enforceLeaderOnlyAreas, enforceDiscussionWriteAccess, mergeSharedData } from '../server/handlers/class-data.js';
import { appendMessageAndPersist } from '../js/core/chat-persistence.js';
const api=readFileSync('api/[...path].js','utf8');
assert.match(api,/bodyParser:\s*false/,'Raw request body remains available for Paystack webhook signature verification');
for(const route of ['auth','class-data','cleanup-messages','dm-presence','download-url','github-download','file-download','paystack-webhook','platform-admin','upload-file','vip-payment'])assert.ok(api.includes(`${route}:`)||api.includes(`'${route}':`),`API route ${route} remains dispatched`);
const lib=readFileSync('server/handlers/_lib.js','utf8');
for(const table of ['cc_accounts','cc_communities','cc_community_data','cc_leader_approvals','cc_dm_presence','cc_files','cc_vip_payments','cc_platform_settings','cc_notifications'])assert.ok(lib.includes(table),`Supabase table ${table} referenced`);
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
const announcementSource=readFileSync('js/views/announcements.js','utf8');
const assignmentSource=readFileSync('js/views/assignments.js','utf8');
const storageSource=readFileSync('js/core/storage.js','utf8');
assert.match(announcementSource,/ann-replies/,'Announcement detail exposes a reply action');
assert.match(announcementSource,/await saveState\(\)/,'Announcement replies wait for server persistence before success');
assert.match(assignmentSource,/await saveState\(\)/,'Assignment replies wait for server persistence before success');
assert.match(announcementSource,/subscribe\(/,'An open announcement reply panel refreshes on remote updates');
assert.match(assignmentSource,/subscribe\(/,'An open assignment reply panel refreshes on remote updates');
assert.match(storageSource,/pullFlightKey/,'A forced login reload waits for an in-flight background sync');
assert.match(storageSource,/visibilitychange[\s\S]*refreshRemoteForCurrentUser/,'Returning to the foreground immediately refreshes shared notifications and data');
assert.match(storageSource,/addEventListener\('focus'[\s\S]*refreshRemoteForCurrentUser/,'Focusing a resumed app triggers an immediate shared-data refresh');
assert.match(readFileSync('js/app.js','utf8'),/pendingLiveRender[\s\S]*focusout/,'Live updates deferred during typing are rendered when the field loses focus');
assert.match(announcementSource,/data-ann-reply-count[\s\S]*refreshAnnouncementReplyCount\(id\)/,'Posting an announcement reply immediately refreshes its displayed count');
assert.match(assignmentSource,/data-as-reply-count[\s\S]*refreshAssignmentReplyCount\(id\)/,'Posting an assignment reply immediately refreshes the academics-card count');
assert.match(readFileSync('js/app.js','utf8'),/subscribe\([\s\S]*?updateBadge/,'Live server state refreshes notification and inbox badges');
assert.doesNotMatch(chatUiSource,/Recorder|toggleVoice|data-c="mic"|aria-label="Play voice note"/,'Chat UI no longer exposes audio recording or playback');
assert.doesNotMatch(chatSource,/allowVoice:\s*true/,'No chat screen enables voice sending');
for(const expression of [/appendMessageAndPersist\(d\.chat/,/appendMessageAndPersist\(g\.messages/,/appendMessageAndPersist\(d\.leaderChat/])assert.match(chatSource,expression,'Every shared chat type persists messages before reporting success');
assert.match(chatUiSource,/canUseGhost\(\)/,'Ghost Mode is gated by VIP status in the chat composer');
const pwaSource=readFileSync('js/core/pwa.js','utf8');
assert.match(pwaSource,/beforeinstallprompt/,'PWA captures native install prompts');
assert.match(pwaSource,/navigator\.serviceWorker\.register\('\/sw\.js'\)/,'PWA registers its service worker');
assert.doesNotMatch(pwaSource,/addEventListener\('load'/,'PWA setup does not wait for a load event that may have already fired');
assert.match(readFileSync('sw.js','utf8'),/cc-v21-foreground-reply-count-fix/,'PWA cache version changes when application behavior changes');
const authSource=readFileSync('js/core/auth.js','utf8');
const signOutSource=authSource.slice(authSource.indexOf('export async function signOutAccount()'));
assert.ok(signOutSource.indexOf('await saveState()')>=0&&signOutSource.indexOf('await saveState()')<signOutSource.indexOf("api('logout')"),'Logout flushes class data before clearing the session');
assert.match(authSource,/signInAccount[\s\S]*?await loadState\(\)/,'Successful sign-in reloads shared class data after restoring the user');
const routerSource=readFileSync('js/core/router.js','utf8');
assert.match(routerSource,/history\.replaceState/,'In-app route changes replace rather than accumulate history entries');
assert.match(routerSource,/ccBackGuard/,'The first browser Back action is reserved for returning to the app interface');
assert.match(routerSource,/addEventListener\('popstate'/,'Browser Back is handled by the app router');
assert.match(readFileSync('js/app.js','utf8'),/start\([\s\S]*?\(\) => me\(\) \? '\/home' : '\/'/,'Browser Back returns signed-in users to Home and guests to the landing screen');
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
const assignmentBefore={assignments:[{id:'as-1',title:'Shared assignment',by:leaderId,replies:[{id:'reply-a',authorId:studentId,text:'First',ts:1}]}],announcements:[{id:'an-1',title:'Notice',by:leaderId,replies:[{id:'reply-b',authorId:studentId,text:'One',ts:1}]}]};
const staleAssignment={assignments:[{id:'as-1',title:'Shared assignment',by:leaderId,replies:[{id:'reply-c',authorId:otherId,text:'Second',ts:2}]}],announcements:[{id:'an-1',title:'Notice',by:leaderId,replies:[{id:'reply-d',authorId:otherId,text:'Two',ts:2}]}]};
const mergedDiscussion=mergeSharedData(assignmentBefore,staleAssignment);
assert.deepEqual(mergedDiscussion.assignments[0].replies.map(r=>r.id).sort(),['reply-a','reply-c'],'A stale assignment reply save preserves concurrent replies');
assert.deepEqual(mergedDiscussion.announcements[0].replies.map(r=>r.id).sort(),['reply-b','reply-d'],'A stale announcement reply save preserves concurrent replies');
assert.throws(()=>enforceLeaderOnlyAreas(student,assignmentBefore,{...assignmentBefore,assignments:[{...assignmentBefore.assignments[0],title:'Forged'}]}),/Only approved leaders/,'Students cannot edit leader-owned assignment content');
assert.doesNotThrow(()=>enforceLeaderOnlyAreas(student,assignmentBefore,{...assignmentBefore,assignments:[{...assignmentBefore.assignments[0],replies:[...assignmentBefore.assignments[0].replies,{id:'reply-student',authorId:studentId,text:'Reply',ts:3}]}]}),'Students can add discussion replies to assignments');
assert.throws(()=>enforceDiscussionWriteAccess(student,assignmentBefore,{...assignmentBefore,assignments:[{...assignmentBefore.assignments[0],replies:[...assignmentBefore.assignments[0].replies,{id:'forged-reply',authorId:otherId,text:'Forged',ts:4}]}]}),/signed-in account/,'Users cannot post replies as another community member');
const otherAuthoredReply={...assignmentBefore.assignments[0].replies[0],authorId:otherId};
assert.throws(()=>enforceDiscussionWriteAccess(student,{...assignmentBefore,assignments:[{...assignmentBefore.assignments[0],replies:[otherAuthoredReply]}]},{...assignmentBefore,assignments:[{...assignmentBefore.assignments[0],replies:[{...otherAuthoredReply,text:'Tampered'}]}]}),/another person’s discussion reply/,'Users cannot change someone else’s reply');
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
  {id:otherId,username:'otherstudent',role:'student',status:'active',is_admin:false,community_id:liveCommunityId,account_data:{prefs:{announcements:false,assignments:false}}},
];
let storedCommunity={community_id:liveCommunityId,data:{chat:[],leaderChat:[],dms:{}},updated_by:null,updated_at:new Date(Date.now()-5000).toISOString()};
let notificationRows=[];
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
  assert.ok(studentRead.body.notifications.some(n=>n.type==='dm'),'A private-message notification is persisted to the other user, not just the sender');
  const beforeDiscussion=storedCommunity.data;
  const notice={id:'announcement-notification-test',title:'Test notice',body:'Test',by:leaderId,ts:20,pinned:false,attachments:[],replies:[{id:'announcement-reply-old-1',authorId:leaderId,text:'Earlier reply one',ts:18},{id:'announcement-reply-old-2',authorId:leaderId,text:'Earlier reply two',ts:19}]};
  const assignment={id:'assignment-notification-test',title:'Test assignment',by:leaderId,ts:21,due:Date.now()+86400000,attachments:[],replies:[{id:'assignment-reply-old-1',authorId:leaderId,text:'Earlier reply one',ts:18},{id:'assignment-reply-old-2',authorId:leaderId,text:'Earlier reply two',ts:19}]};
  const contentWrite=await invokeClassData(leaderId,'POST',{communityId:liveCommunityId,community:{id:liveCommunityId,school:'Test',dept:'CS',level:100,status:'published'},data:{...beforeDiscussion,announcements:[notice],assignments:[assignment]},notifications:[],sha:storedCommunity.updated_at});
  assert.equal(contentWrite.status,200,'A leader can publish discussion-enabled announcements and assignments');
  const contentRead=await invokeClassData(studentId,'GET',undefined,{communityId:liveCommunityId});
  assert.ok(contentRead.body.notifications.some(n=>n.type==='announcement'),'A new announcement generates a persistent notification for community members');
  assert.ok(contentRead.body.notifications.some(n=>n.type==='assignment'),'A new assignment generates a persistent notification for community members');
  const updatedAnnouncements=contentRead.body.data.announcements.map(item=>({...item,replies:item.id===notice.id?[...item.replies,{id:'announcement-reply-test',authorId:studentId,text:'A reply',ts:30}]:item.replies}));
  const updatedAssignments=contentRead.body.data.assignments.map(item=>({...item,replies:item.id===assignment.id?[...item.replies,{id:'assignment-reply-test',authorId:studentId,text:'Another reply',ts:31}]:item.replies}));
  const replyWrite=await invokeClassData(studentId,'POST',{communityId:liveCommunityId,community:{id:liveCommunityId,school:'Test',dept:'CS',level:100,status:'published'},data:{...contentRead.body.data,announcements:updatedAnnouncements,assignments:updatedAssignments},notifications:contentRead.body.notifications,sha:contentRead.body.sha});
  assert.equal(replyWrite.status,200,'Students can reply to announcements and assignments without changing leader content');
  const leaderRead=await invokeClassData(leaderId,'GET',undefined,{communityId:liveCommunityId});
  assert.equal(leaderRead.body.data.announcements[0].replies.length,3,'A new announcement reply appears alongside the two existing replies');
  assert.ok(leaderRead.body.data.announcements[0].replies.some(r=>r.id==='announcement-reply-test'),'The announcement author can see the third student reply');
  assert.equal(leaderRead.body.data.assignments[0].replies.length,3,'A new assignment reply appears alongside the two existing replies');
  assert.ok(leaderRead.body.data.assignments[0].replies.some(r=>r.id==='assignment-reply-test'),'The assignment author can see the third student reply');
  assert.ok(leaderRead.body.notifications.some(n=>n.type==='announcement'&&n.title==='New reply on announcement'&&n.route==='/announcements/'+notice.id),'An announcement reply notification has the correct type and deep link');
  assert.ok(leaderRead.body.notifications.filter(n=>n.title.startsWith('New reply')).length>=2,'Replies generate notifications for content authors');
  const otherRead=await invokeClassData(otherId,'GET',undefined,{communityId:liveCommunityId});
  assert.equal(otherRead.body.notifications.filter(n=>n.type==='announcement'||n.type==='assignment').length,0,'Notification preferences are respected on server-generated events');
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
