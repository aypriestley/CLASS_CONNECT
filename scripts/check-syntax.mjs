import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const files=[];function walk(d){for(const x of readdirSync(d,{withFileTypes:true})){const p=`${d}/${x.name}`;if(x.isDirectory())walk(p);else if(p.endsWith('.js')||p.endsWith('.mjs'))files.push(p)}}for(const d of ['api','server','scripts','js','boot'])walk(d);
for(const file of files){const r=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});if(r.status!==0){process.stderr.write(`${file}\n${r.stderr}`);process.exit(r.status||1)}}
console.log(`Syntax check passed for ${files.length} JavaScript files.`);
