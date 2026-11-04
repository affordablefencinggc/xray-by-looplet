import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
const root=process.cwd();
const base='proof/growth/2026-10-30-electrical-n05-lighting';
const archiveRoot='C:/Users/danie/AppData/Local/Temp/xray-codex-b-n05-2026-10-30/raw';
const entries=[
 {input:`${base}/h0/lighting-import-and-reference-red.log`,output:`${base}/h0/lighting-import-and-reference-red.ascii.log`,archive:'h0-lighting-red-raw.log'},
 {input:`${base}/h0/electrical-form-reference-red.log`,output:`${base}/h0/electrical-form-reference-red.ascii.log`,archive:'h0-form-red-raw.log'},
 {input:`${base}/h2/merged-gates/focused-tests.raw.log`,output:`${base}/h2/merged-gates/focused-tests.log`,archive:'focused-tests-raw.log'},
 {input:`${base}/h2/merged-gates/source-tests.raw.log`,output:`${base}/h2/merged-gates/source-tests.log`,archive:'source-tests-raw.log'},
 {input:`${base}/h2/merged-gates/planning-tests.raw.log`,output:`${base}/h2/merged-gates/planning-tests.log`,archive:'planning-tests-raw.log'},
 {input:`${base}/h2/merged-gates/proof-expiry-default.raw.log`,output:`${base}/h2/merged-gates/proof-expiry-default.log`,archive:'expiry-default-raw.log'},
 {input:`${base}/h2/merged-gates/proof-expiry-register.raw.log`,output:`${base}/h2/merged-gates/proof-expiry-register.log`,archive:'expiry-register-raw.log'},
 {input:`${base}/h2/merged-gates/tsc-exact.raw.log`,output:`${base}/h2/merged-gates/tsc-exact.log`,archive:'tsc-exact-raw.log'},
 {input:`${base}/h2/merged-gates/build.stdout.log`,output:`${base}/h2/merged-gates/build.stdout.log`,archive:'build-stdout-raw.log'},
 {input:`${base}/h2/merged-gates/build.stderr.log`,output:`${base}/h2/merged-gates/build.stderr.log`,archive:'build-stderr-raw.log'},
 {input:`${base}/h1/server-r5/dev-server.stdout.log`,output:`${base}/h1/server-r5/dev-server.stdout.log`,archive:'server-r5-stdout-raw.log'},
 {input:`${base}/h1/server-r5/dev-server.stderr.log`,output:`${base}/h1/server-r5/dev-server.stderr.log`,archive:'server-r5-stderr-raw.log'},
];
const sha256=b=>createHash('sha256').update(b).digest('hex');
const normalize=s=>s.replace(/\u2714|\u2713/g,'PASS').replace(/\u2716|\u2717/g,'FAIL').replace(/\u2139/g,'INFO').replace(/\u26a0/gi,'WARN').replace(/\u001b\[[0-?]*[ -/]*[@-~]/g,'').replace(/\r\n/g,'\n').replace(/[^\x00-\x7f]/g,c=>`\\u${c.codePointAt(0).toString(16).padStart(4,'0')}`).replace(/[ \t]+(?=\n|$)/g,'').replace(/\n+$/,'\n');
mkdirSync(archiveRoot,{recursive:true});
const manifest=[];
for(const e of entries){
 const input=resolve(root,e.input),output=resolve(root,e.output),archive=resolve(archiveRoot,e.archive);
 assert.ok(input.startsWith(root+sep)&&output.startsWith(root+sep),'repository paths must remain in the clone');
 assert.ok(archive.startsWith(resolve(archiveRoot)+sep),'archive path must stay in the task temp folder');
 assert.ok(existsSync(input),'missing raw log '+e.input);
 const alias=e.input===e.output;
 const raw=alias&&existsSync(archive)?readFileSync(archive):readFileSync(input);
 if(existsSync(archive)) assert.equal(sha256(readFileSync(archive)),sha256(raw),'raw archive mismatch '+e.archive); else copyFileSync(input,archive);
 const ascii=Buffer.from(normalize(raw.toString('utf8')),'ascii');
 assert.ok(!ascii.some(b=>b>=128),'normalization left non-ASCII output '+e.output);
 writeFileSync(output,ascii);
 manifest.push({source:e.input,normalized:e.output,rawArchive:archive,rawBytes:raw.length,rawSha256:sha256(raw),normalizedBytes:ascii.length,normalizedSha256:sha256(ascii)});
}
const out=`${base}/h2/merged-gates/log-normalization.json`;
writeFileSync(resolve(root,out),JSON.stringify({schema:'xray.ascii-log-normalization/v1',archiveRoot,entries:manifest},null,2)+'\n','ascii');
console.log(`PASS normalized ${manifest.length} logs to ASCII; raw bytes and hashes retained in the local temp archive.`);
