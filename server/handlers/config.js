import { env, send } from './_lib.js';
export default function handler(req,res){if(req.method!=='GET'){res.setHeader('allow','GET');return send(res,405,{error:'Use GET.'});}const ready=!!(env('SUPABASE_URL')&&env('SUPABASE_SERVICE_ROLE_KEY')&&env('AUTH_SECRET'));send(res,200,{remoteConfigured:ready,requireAuth:true,authConfigured:ready});}
