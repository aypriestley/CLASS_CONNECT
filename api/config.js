import { env, provider, send } from './_lib.js';
export default function handler(req,res){if(req.method!=='GET'){res.setHeader('allow','GET');return send(res,405,{error:'Use GET.'});}send(res,200,{provider:provider(),requireAuth:true,authConfigured:!!(env('GITHUB_TOKEN')&&env('GITHUB_OWNER')&&env('GITHUB_REPO')&&env('AUTH_SECRET'))});}
