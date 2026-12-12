import { readFileSync, existsSync } from 'node:fs';
import { readdirSync } from 'node:fs';
const fail=[]; const check=(ok,msg)=>{console.log(`${ok?'PASS':'FAIL'} ${msg}`);if(!ok)fail.push(msg)};
const auth=readFileSync('api/auth.js','utf8'), ui=readFileSync('js/views/public.js','utf8'), lib=readFileSync('api/_lib.js','utf8'), env=readFileSync('.env.example','utf8'), dataApi=readFileSync('api/class-data.js','utf8'), storage=readFileSync('js/core/storage.js','utf8');
check(!existsSync('supabase'),'Supabase directory removed');
check(!/SUPABASE_URL|SUPABASE_ANON_KEY|supabase-js/i.test([...readdirSync('js/core').map(f=>readFileSync(`js/core/${f}`,'utf8')),...readdirSync('api').filter(f=>f.endsWith('.js')).map(f=>readFileSync(`api/${f}`,'utf8'))].join('\n')),'No Supabase runtime references');
check(!/type=\"email\"|name=\"email\"|f\.email/.test(ui),'Registration and login do not request email');
check(/scrypt/.test(auth),'Passwords are hashed with scrypt');
check(/HttpOnly/.test(auth)&&/cc_session/.test(auth),'Login uses an HTTP-only session cookie');
check(/action==='delete'/.test(auth),'Signed-in account deletion endpoint exists');
check(/GITHUB_TOKEN/.test(lib)&&/class-connect-data\/accounts.json/.test(auth),'Private GitHub account storage is configured');
check(existsSync('api/class-data.js') && /class-connect-data\/communities/.test(dataApi),'Shared class-data API stores community records in GitHub');
check(/\/api\/class-data/.test(storage) && /setInterval/.test(storage),'Browser loads, autosaves and refreshes shared GitHub class data');
check(/AUTH_SECRET/.test(env)&&/FILE_URL_SECRET/.test(env),'Separate server secrets documented');
check(/ADMIN_SETUP_KEY/.test(env)&&/ADMIN_SETUP_KEY/.test(auth)&&/aypriestley/.test(auth),'Reserved aypriestley administrator requires a private setup key');
check(/That username is already taken/.test(auth)&&/toLowerCase\(\)/.test(auth),'Usernames are checked for case-insensitive duplicates');
check(/isAdmin/.test(readFileSync('js/core/store.js','utf8'))&&/isAdmin/.test(readFileSync('js/core/ui.js','utf8')),'Administrator has all leader permissions and diamond identity marker');
check(/hasActiveLeader/.test(auth)&&/status==='active'/.test(auth),'Only an existing active leader triggers approval for additional leaders');
check(/action==='review-leader'/.test(auth)&&/actor\.isAdmin \|\|/.test(auth)&&/actor\.communityId===target\.communityId/.test(auth),'Leader approval is restricted to same-community leaders, with a global platform-admin override');
check(/reviewLeaderApplication/.test(readFileSync('js/core/auth.js','utf8')),'Leader approval decisions are saved through the GitHub account API');
if(fail.length){console.error(`${fail.length} audit check(s) failed.`);process.exit(1)}
console.log('Static audit passed. Live GitHub/Vercel tests are still required.');

const presence=readFileSync('api/dm-presence.js','utf8'), chatui=readFileSync('js/core/chatui.js','utf8'), chatView=readFileSync('js/views/chat.js','utf8');
check(existsSync('api/dm-presence.js') && /lastSeen/.test(presence) && /typingUntil/.test(presence),'Private online, last-seen and typing presence API exists');
check(/presenceTargetId/.test(chatView) && /data-presence/.test(chatView) && /data-typing/.test(chatView),'Private chat headers show online/last-seen and typing status');
check(/setTyping\(true\)/.test(chatui) && /pollPresence/.test(chatui),'Private chats publish typing state and refresh presence');
check(/readAt/.test(chatui) && /readAt:/.test(chatView) && /read-receipt/.test(readFileSync('css/styles.css','utf8')),'Private messages show Seen when the other person opens the conversation');

const cleanup=readFileSync('api/cleanup-messages.js','utf8'), vercel=readFileSync('vercel.json','utf8');
check(/RETENTION_MS = 60 \* 24 \* 60 \* 60 \* 1000/.test(cleanup),'Message retention cutoff is 60 days');
check(/dms/.test(cleanup)&&/leaderChat/.test(cleanup)&&/group/.test(cleanup)&&/chat/.test(cleanup),'Cleanup covers general, private, leaders and group messages');
check(/deleteStoredFile/.test(cleanup)&&/class-connect-data\/files.json/.test(cleanup),'Expired PDF/voice attachment files and metadata are cleaned up');
check(/CRON_SECRET/.test(cleanup)&&/cleanup-messages/.test(vercel)&&/0 2 \* \* \*/.test(vercel),'Daily cleanup is protected and scheduled through Vercel Cron');

const vipApi=readFileSync('api/vip-payment.js','utf8'), vipLib=readFileSync('api/_vip.js','utf8'), webhook=readFileSync('api/paystack-webhook.js','utf8'), platformApi=readFileSync('api/platform-admin.js','utf8'), accountView=readFileSync('js/views/account.js','utf8'), uiCore=readFileSync('js/core/ui.js','utf8');
check(/monthly: \{ amount: 100000/.test(vipLib)&&/yearly: \{ amount: 1000000/.test(vipLib)&&/PAYSTACK_SECRET_KEY/.test(vipLib),'VIP monthly/yearly pricing is verified through Paystack server-side');
check(/vipUntil/.test(vipLib)&&/writeGithubJson/.test(vipLib)&&/activateVerifiedVipTransaction/.test(vipApi),'Verified VIP membership expiry is saved in private GitHub account storage');
check(existsSync('api/paystack-webhook.js')&&/bodyParser: false/.test(webhook)&&/x-paystack-signature/.test(webhook)&&/createHmac\('sha512'/.test(webhook)&&/verifyPaystackReference/.test(webhook),'Paystack webhook verifies the raw-body signature and independently verifies successful transactions');
check(/api\/paystack-webhook/.test(readFileSync('README.md','utf8'))&&/charge.success/.test(readFileSync('README.md','utf8')),'Paystack webhook setup URL and event are documented');
check(/data-a="vip-buy"/.test(accountView)&&/data-change="vip-style"/.test(accountView),'Account page includes Paystack VIP checkout and selectable VIP styles');
check(/isVip/.test(uiCore)&&/vip-name/.test(uiCore)&&/vip-spark/.test(readFileSync('js/core/icons.js','utf8')),'VIP username effects are visible wherever usernames are rendered');
check(/data-admin-remove-course/.test(readFileSync('js/views/leader.js','utf8'))&&/data-admin-inspect-community/.test(readFileSync('js/views/leader.js','utf8'))&&/remove-community/.test(platformApi)&&/actor\?\.isAdmin/.test(platformApi),'Platform administrator can inspect all community activity and remove invalid courses or communities');
check(/user\.isAdmin/.test(dataApi)&&/enforceMessagePrivileges/.test(dataApi),'Platform administrator has cross-community access and VIP message privileges are checked server-side');
check(/A-Za-z0-9\]\{3,20\}/.test(auth)&&/A-Za-z0-9\]\{3,20\}/.test(ui),'Usernames accept letters and numbers only');
check(/allowGhost: !!c\.features\.ghost/.test(readFileSync('js/views/chat.js','utf8')),'Ghost mode is available to leaders and students');

const platformView=readFileSync('js/views/leader.js','utf8');
check(/action === 'grant-vip'/.test(platformApi)&&/vipLifetime/.test(platformApi)&&/vipUntil/.test(platformApi),'Founding administrator can grant timed or lifetime VIP through the protected server API');
check(/data-admin-vip-form/.test(platformView)&&/value=\"lifetime\"/.test(platformView)&&/grant-vip/.test(platformView),'Platform Console includes username-based timed and lifetime free VIP controls');
check(/u\?\.isAdmin \|\| u\?\.vipLifetime/.test(uiCore)&&/actor\.vipLifetime/.test(dataApi),'Lifetime VIP applies to the founding administrator and is enforced for server-side message privileges');
