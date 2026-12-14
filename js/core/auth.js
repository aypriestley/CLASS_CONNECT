import { S, blankData, defaultPrefs, login as setLocalSession, logout as clearLocalSession } from './store.js';
import { clearBlobCache, saveState, loadState, resetSyncState } from './storage.js';
let activeUser=null, lastAuthError='';
const api=async(action,body={})=>{const r=await fetch('/api/auth',{method:action==='me'?'GET':'POST',credentials:'include',headers:{'content-type':'application/json'},body:action==='me'?undefined:JSON.stringify({action,...body})});const d=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(d.error||'Account request failed.');e.status=r.status;e.code=String(d.code||'');throw e;}return d;};
function clearAuthenticatedState(){activeUser=null;resetSyncState();clearBlobCache();S.users=[];S.data={};S.notifs={};clearLocalSession();}
function populateDirectory(directory){if(!directory)return;S.schools=directory.schools||[];S.departments=directory.departments||[];S.communities=(directory.communities||[]).map(c=>({...c,createdAt:Date.now(),courses:c.courses||['General'],features:c.features||{},settings:c.settings||{}}));if(Array.isArray(directory.users))S.users=directory.users.map(u=>({...u,prefs:{...defaultPrefs(),...(u.prefs||{})}}));}
const ADMIN_VIEW_KEY='cc_admin_view';
export const adminViewCommunity=()=>{try{return sessionStorage.getItem(ADMIN_VIEW_KEY)||'';}catch{return '';}};
/** The platform manager (aypriestley) steps into any community. Only the browser's view changes; the account itself is untouched. */
export function adminEnterCommunity(cid){try{if(cid)sessionStorage.setItem(ADMIN_VIEW_KEY,cid);else sessionStorage.removeItem(ADMIN_VIEW_KEY);}catch{}location.hash='#/home';location.reload();}
function applyUser(raw,directory){if(!raw)return null;let u={...raw,prefs:{...defaultPrefs(),...(raw.prefs||{})},communityId:raw.communityId||null};if(directory)populateDirectory(directory);if(u.isAdmin){const view=adminViewCommunity();const vc=view&&S.communities.find(x=>x.id===view);if(vc)u={...u,communityId:vc.id,school:vc.school,dept:vc.dept,schoolId:vc.schoolId,deptId:vc.deptId,level:vc.level};}activeUser={id:u.id,username:u.username};if(directory){const at=S.users.findIndex(x=>x.id===u.id);if(at>=0)S.users[at]={...S.users[at],...u};else S.users.push(u);}else{const at=S.users.findIndex(x=>x.id===u.id);if(at>=0)S.users[at]={...S.users[at],...u};else S.users=[u];}if(u.communityId){S.data[u.communityId]=S.data[u.communityId]||blankData();if(!S.communities.some(c=>c.id===u.communityId)){S.communities.push({id:u.communityId,schoolId:u.schoolId,deptId:u.deptId,school:u.school,dept:u.dept,level:Number(u.level),status:u.communityStatus||'setup',founderId:u.id,setupStep:u.setupStep||1,description:'',courses:['General'],features:{questions:true,answers:true,announcements:true,ghost:true,reviewAnswers:true},settings:{}});}}S.notifs[u.id]=S.notifs[u.id]||[];setLocalSession(u.id);return u;}
export const authConfigured=()=>true;
export const getAuthUser=()=>activeUser;
export const authStatusMessage=()=>lastAuthError;
export async function refreshDirectory(){return true;}
export async function hydrateSignedInUser(){try{const d=await api('me');if(d.directory)populateDirectory(d.directory);if(!d.user){clearAuthenticatedState();return null;}lastAuthError='';return applyUser(d.user,d.directory);}catch(e){lastAuthError=e.message;clearAuthenticatedState();return null;}}
function refreshAfterAuth(user){loadState().catch(e=>{lastAuthError=e.message||'Could not load class data.';}).finally(()=>{if(activeUser?.id===user.id)window.dispatchEvent(new Event('cc:auth-hydrated'));});}
export async function signUpAccount(details){const d=await api('register',details);resetSyncState();const user=applyUser(d.user,d.directory);refreshAfterAuth(user);return {needsVerification:false,user,recoveryCode:d.recoveryCode||''};}
export async function resolveInvite(code){const d=await api('resolve-invite',{code});return d.community;}
export async function getInviteCode(communityId){const d=await api('invite-code',communityId?{communityId}:{});return d.code;}
export async function publishCommunity(communityId, setupStep = 6){return api('publish-community',{communityId,setupStep});}
export async function resetPassword(email,recoveryCode,newPassword){const d=await api('forgot-reset',{email,recoveryCode,newPassword});resetSyncState();const user=applyUser(d.user,d.directory);await loadState();return {user,recoveryCode:d.recoveryCode};}
export async function setRecovery(email,password){const d=await api('set-recovery',{email,password});applyUser(d.user);return d.recoveryCode;}
export async function signInAccount(username,password){const d=await api('login',{username,password});resetSyncState();const user=applyUser(d.user,d.directory);refreshAfterAuth(user);return user;}
export async function signOutAccount(){
 const pendingSave=saveState().catch(()=>false);
 api('logout').catch(()=>{});
 clearAuthenticatedState();
 await pendingSave;
}
export async function deleteAccount(){await api('delete');clearAuthenticatedState();}
export async function updateRemoteUsername(username){const d=await api('update',{username});applyUser(d.user);}
export async function reviewLeaderApplication(userId, decision){const d=await api('review-leader',{userId,decision});if(Array.isArray(d.users))S.users=d.users.map(u=>({...u,prefs:{...defaultPrefs(),...(u.prefs||{})}}));return d.user;}
export async function updateRemotePrefs(prefs){const u=S.users.find(x=>x.id===S.session);if(u)u.prefs=prefs;}
export async function joinCommunity(communityId){const u=S.users.find(x=>x.id===S.session);if(!u)throw new Error('Sign in first.');u.communityId=communityId;return u;}
export async function resubmitLeaderApplication(){throw new Error('Leader application updates need shared class records, which are not available in this account workflow.');}
export async function initAuth(){try{await hydrateSignedInUser();return true;}catch(e){lastAuthError=e.message;clearAuthenticatedState();return true;}}

export async function startVipPayment(plan){const r=await fetch('/api/vip-payment',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({action:'initialize',plan})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Paystack checkout could not be started.');return d.authorizationUrl;}
export async function verifyVipPayment(reference){const r=await fetch('/api/vip-payment',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({action:'verify',reference})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Payment verification failed.');if(d.user)applyUser(d.user);return d.user;}
export async function updateVipStyle(vipStyle){const d=await api('update-vip-style',{vipStyle});applyUser(d.user);return d.user;}
