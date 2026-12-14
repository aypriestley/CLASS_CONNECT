// Public runtime settings. All credentials and provider details remain server-side.
export const CFG = { remoteConfigured: true, requireAuth: true };
const localFile=location.protocol==='file:';let configPromise;
export function loadConfig(){if(localFile)return Promise.resolve(CFG);if(!configPromise)configPromise=(async()=>{try{const r=await fetch('/api/config',{headers:{accept:'application/json'},cache:'no-store'});if(r.ok){const x=await r.json();Object.assign(CFG,x)}}catch{}return CFG})();return configPromise}
export const remoteOn=()=>CFG.remoteConfigured===true;
