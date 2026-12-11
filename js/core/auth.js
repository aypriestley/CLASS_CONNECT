import { S, blankData, defaultPrefs, login as setLocalSession, logout as clearLocalSession } from './store.js';
import { clearBlobCache } from './storage.js';
let activeUser=null, lastAuthError='';
const api=async(action,body={})=>{const r=await fetch('/api/auth',{method:action==='me'?'GET':'POST',credentials:'include',headers:{'content-type':'application/json'},body:action==='me'?undefined:JSON.stringify({action,...body})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Account request failed.');return d;};
function clearAuthenticatedState(){activeUser=null;clearBlobCache();S.users=[];S.data={};S.notifs={};clearLocalSession();}
function populateDirectory(directory){if(!directory)return;S.schools=directory.schools||[];S.departments=directory.departments||[];S.communities=(directory.communities||[]).map(c=>({...c,createdAt:Date.now(),courses:c.courses||['General'],features:c.features||{},settings:c.settings||{}}));if(Array.isArray(directory.users))S.users=directory.users.map(u=>({...u,prefs:{...defaultPrefs(),...(u.prefs||{})}}));}
function applyUser(raw,directory){if(!raw)return null;const u={...raw,prefs:{...defaultPrefs(),...(raw.prefs||{})},communityId:raw.communityId||null};activeUser={id:u.id,username:u.username};if(directory){populateDirectory(directory);}else{const at=S.users.findIndex(x=>x.id===u.id);if(at>=0)S.users[at]={...S.users[at],...u};else S.users=[u];}if(u.communityId){S.data[u.communityId]=S.data[u.communityId]||blankData();if(!S.communities.some(c=>c.id===u.communityId)){S.communities.push({id:u.communityId,schoolId:u.schoolId,deptId:u.deptId,school:u.school,dept:u.dept,level:Number(u.level),status:u.communityStatus||'setup',founderId:u.id,setupStep:u.setupStep||1,description:'',courses:['General'],features:{questions:true,answers:true,announcements:true,ghost:true,reviewAnswers:true},settings:{}});}}S.notifs[u.id]=S.notifs[u.id]||[];setLocalSession(u.id);return u;}
export const authConfigured=()=>true;
export const getAuthUser=()=>activeUser;
export const authStatusMessage=()=>lastAuthError;
export async function refreshDirectory(){return true;}
export async function hydrateSignedInUser(){try{const d=await api('me');if(!d.user){clearAuthenticatedState();return null;}lastAuthError='';return applyUser(d.user,d.directory);}catch(e){lastAuthError=e.message;clearAuthenticatedState();return null;}}
export async function signUpAccount(details){const d=await api('register',details);const user=applyUser(d.user,d.directory);return {needsVerification:false,user};}
export async function signInAccount(username,password){const d=await api('login',{username,password});return applyUser(d.user,d.directory);}
export async function signOutAccount(){try{await api('logout');}finally{clearAuthenticatedState();}}
export async function deleteAccount(){await api('delete');clearAuthenticatedState();}
export async function updateRemoteUsername(username){const d=await api('update',{username});applyUser(d.user);}
export async function reviewLeaderApplication(userId, decision){const d=await api('review-leader',{userId,decision});if(Array.isArray(d.users))S.users=d.users.map(u=>({...u,prefs:{...defaultPrefs(),...(u.prefs||{})}}));return d.user;}
export async function updateRemotePrefs(prefs){const u=S.users.find(x=>x.id===S.session);if(u)u.prefs=prefs;}
export async function joinCommunity(communityId){const u=S.users.find(x=>x.id===S.session);if(!u)throw new Error('Sign in first.');u.communityId=communityId;return u;}
export async function resubmitLeaderApplication(){throw new Error('Leader application updates need shared class records, which are not part of this account-only GitHub storage setup yet.');}
export async function initAuth(){try{await hydrateSignedInUser();return true;}catch(e){lastAuthError=e.message;clearAuthenticatedState();return true;}}

export async function startVipPayment(plan){const r=await fetch('/api/vip-payment',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({action:'initialize',plan})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Paystack checkout could not be started.');return d.authorizationUrl;}
export async function verifyVipPayment(reference){const r=await fetch('/api/vip-payment',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({action:'verify',reference})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Payment verification failed.');if(d.user)applyUser(d.user);return d.user;}
export async function updateVipStyle(vipStyle){const d=await api('update-vip-style',{vipStyle});applyUser(d.user);return d.user;}
