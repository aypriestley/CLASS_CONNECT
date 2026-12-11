import { createHmac, timingSafeEqual } from 'node:crypto';
export const env=(k,f='')=>process.env[k]||f;
export const provider=()=> (env('STORAGE_PROVIDER','github')||'github').toLowerCase();
export const MAX_BYTES={pdf:2.5*1024*1024,voice:2.5*1024*1024};
const ready=()=>!!(env('GITHUB_TOKEN')&&env('GITHUB_OWNER')&&env('GITHUB_REPO'));
export const send=(res,status,body,headers={})=>{res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','no-store');res.setHeader('x-content-type-options','nosniff');Object.entries(headers).forEach(([k,v])=>res.setHeader(k,v));res.end(JSON.stringify(body));};
const hits=new Map();
export function rateLimited(req,max=20,windowMs=60000){const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim(),now=Date.now(),list=(hits.get(ip)||[]).filter(t=>now-t<windowMs);list.push(now);hits.set(ip,list);return list.length>max;}
export function sameOrigin(req){const o=req.headers.origin;if(!o)return true;try{return new URL(o).host===req.headers.host}catch{return false}}
export function guard(req,res,{max=20}={}){if(req.method!=='POST'){res.setHeader('allow','POST');send(res,405,{error:'Use POST.'});return false}if(!sameOrigin(req)){send(res,403,{error:'Cross-site requests are not allowed.'});return false}if(rateLimited(req,max)){send(res,429,{error:'Too many requests. Please try again shortly.'},{'retry-after':'60'});return false}return true}
export async function readJson(req,maxBytes=4*1024*1024){if(req.body!==undefined&&req.body!==null){const raw=typeof req.body==='string'?req.body:Buffer.isBuffer(req.body)?req.body.toString('utf8'):null;if(raw!==null){if(Buffer.byteLength(raw)>maxBytes)throw new Error('Request body is too large.');try{return JSON.parse(raw||'{}')}catch{throw new Error('Invalid JSON request body.')}}if(typeof req.body==='object'){if(Buffer.byteLength(JSON.stringify(req.body))>maxBytes)throw new Error('Request body is too large.');return req.body}}let raw='';for await(const c of req){raw+=c;if(Buffer.byteLength(raw)>maxBytes)throw new Error('Request body is too large.')}try{return JSON.parse(raw||'{}')}catch{throw new Error('Invalid JSON request body.')}}
export function objectPath(key){const m=/^(att|voice):([0-9a-f-]{36})$/i.exec(String(key||''));return m?{kind:m[1]==='att'?'pdf':'voice',id:m[2].toLowerCase()}:null}
export function allowedType(kind,raw){const t=String(raw||'').split(';')[0].trim().toLowerCase();return kind==='pdf'?t==='application/pdf':/^audio\/(webm|ogg|mp4|mpeg|wav|aac|x-m4a)$/.test(t)}
function ghHeaders(accept='application/vnd.github+json'){return{accept,authorization:`Bearer ${env('GITHUB_TOKEN')}`,'x-github-api-version':'2022-11-28','user-agent':'class-connect-private-storage'}}
function ghUrl(path){return `https://api.github.com/repos/${encodeURIComponent(env('GITHUB_OWNER'))}/${encodeURIComponent(env('GITHUB_REPO'))}/contents/${path.split('/').map(encodeURIComponent).join('/')}`}
export async function readGithubJson(path){if(!ready())throw new Error('Private GitHub storage is not configured in Vercel.');const r=await fetch(`${ghUrl(path)}?ref=${encodeURIComponent(env('GITHUB_BRANCH','main'))}`,{headers:ghHeaders()});if(r.status===404)return{data:[],sha:null};if(!r.ok){const detail=await r.json().catch(()=>({}));throw new Error(`GitHub read failed (${r.status})${detail.message?`: ${detail.message}`:''}.`)}const x=await r.json();return{data:JSON.parse(Buffer.from(x.content.replace(/\n/g,''),'base64').toString('utf8')||'[]'),sha:x.sha}}
export async function writeGithubJson(path,data,sha,message='CLASS CONNECT data update'){const r=await fetch(ghUrl(path),{method:'PUT',headers:{...ghHeaders(),'content-type':'application/json'},body:JSON.stringify({message,content:Buffer.from(JSON.stringify(data,null,2)).toString('base64'),branch:env('GITHUB_BRANCH','main'),...(sha?{sha}:{})})});const x=await r.json().catch(()=>({}));if(!r.ok)throw new Error(x.message||`GitHub write failed (${r.status}).`);return x.content?.sha||null}
export async function githubUpload({path,contentBase64,message}){if(!ready())throw new Error('Private GitHub storage is not configured on Vercel.');const url=ghUrl(path),old=await fetch(`${url}?ref=${encodeURIComponent(env('GITHUB_BRANCH','main'))}`,{headers:ghHeaders()});let sha;if(old.ok)sha=(await old.json()).sha;else if(old.status!==404)throw new Error(`GitHub could not check the file (${old.status}).`);const r=await fetch(url,{method:'PUT',headers:{...ghHeaders(),'content-type':'application/json'},body:JSON.stringify({message,content:contentBase64,branch:env('GITHUB_BRANCH','main'),...(sha?{sha}:{})})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.message||`GitHub upload failed (${r.status}).`);return{sha:d.content?.sha||'',path}}
export async function githubDownload(path){const r=await fetch(`${ghUrl(path)}?ref=${encodeURIComponent(env('GITHUB_BRANCH','main'))}`,{headers:ghHeaders('application/vnd.github.raw+json')});if(!r.ok)throw new Error(`GitHub download failed (${r.status}).`);return Buffer.from(await r.arrayBuffer())}
function tokenFrom(req){return String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('cc_session='))?.slice(11)||''}
export async function verifyUser(req){try{const raw=tokenFrom(req),[p,s]=raw.split('.'),secret=env('AUTH_SECRET');if(!p||!s||secret.length<32)return null;const want=createHmac('sha256',secret).update(p).digest(),got=Buffer.from(s,'base64url');if(got.length!==want.length||!timingSafeEqual(want,got))return null;const token=JSON.parse(Buffer.from(p,'base64url').toString());if(token.exp<Date.now())return null;const {data}=await readGithubJson('class-connect-data/accounts.json');const accounts=Array.isArray(data)?data:(Array.isArray(data?.accounts)?data.accounts:[]);return accounts.find(a=>a.id===token.id)||null}catch{return null}}
export async function getProfile(id){const {data}=await readGithubJson('class-connect-data/accounts.json');const accounts=Array.isArray(data)?data:(Array.isArray(data?.accounts)?data.accounts:[]);return accounts.find(a=>a.id===id)||null}
export async function assertUploadAllowed(user,details){if(!user||!user.communityId)throw new Error('Your account must belong to a class community before uploading.');const v=details.visibility||'community';if(!['community','leaders','dm','group'].includes(v))throw new Error('Invalid file visibility.');if(v==='leaders'&&user.role!=='leader')throw new Error('Only leaders can upload to the leaders channel.');return{...user,community_id:user.communityId}}
const isShaConflict = (error) => /(?:409|sha|does not match|already exists|expected)/i.test(String(error?.message || error));
export async function saveFileMetadata(row){
 const path='class-connect-data/files.json';
 let lastError;
 for(let attempt=0;attempt<4;attempt++){
  const db=await readGithubJson(path);
  const rows=Array.isArray(db.data)?db.data:[];
  const i=rows.findIndex(x=>x.key===row.key);
  if(i>=0) rows[i]=row; else rows.push(row);
  try { await writeGithubJson(path,rows,db.sha); return; }
  catch(error){
   lastError=error;
   if(!isShaConflict(error)||attempt===3) throw error;
   await new Promise((resolve)=>setTimeout(resolve,40*(attempt+1)));
  }
 }
 throw lastError;
}
export async function canReadFile(user,key){const f=await getFileMetadata(key);return !!f&&f.community_id===user.communityId}
export async function getFileMetadata(key){const {data}=await readGithubJson('class-connect-data/files.json');return(Array.isArray(data)?data:[]).find(x=>x.key===key)||null}
export function createFileSignature({key,uid,exp}){const secret=env('FILE_URL_SECRET');if(secret.length<32)throw new Error('FILE_URL_SECRET must contain at least 32 characters.');return createHmac('sha256',secret).update(`${key}\n${uid}\n${exp}`).digest('hex')}
export function verifyFileSignature({key,uid,exp,sig}){const a=Buffer.from(String(sig||''),'hex'),b=Buffer.from(createFileSignature({key,uid,exp}),'hex');return a.length===b.length&&timingSafeEqual(a,b)}
export function safeFileName(v,f='attachment'){const x=String(v||f).replace(/[\\/\0-\x1f\x7f]/g,'_').replace(/\.\./g,'_').trim().slice(0,180);return x||f}
