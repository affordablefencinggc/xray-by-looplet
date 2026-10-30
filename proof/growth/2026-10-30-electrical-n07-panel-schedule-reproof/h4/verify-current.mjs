import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const proofRoot = path.resolve(here, "..");
const latestPin = "7683fbe5d2223dae570a744277ac999d5ba56e5d";
const browserPin = "7ffa125d3ef542b6fa724e1fe6419f0ed91a7561";
const expectedBranch = "feature/electrical-n07-panel-schedule-reproof";
const checks = [];
function insist(condition, name) { assert.ok(condition, `FAIL ${name}`); checks.push(name); }
function json(relative) { return JSON.parse(readFileSync(path.join(here, relative), "utf8").replace(/^\uFEFF/, "")); }
function read(relative) { return readFileSync(path.join(here, relative), "utf8"); }
function sha(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function git(args) { return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim(); }
function exitCode(relative) { return Number(read(relative).trim()); }
function sumTests(relative) {
  const log = read(relative);
  const values = (name) => [...log.matchAll(new RegExp(String.fromCodePoint(0x2139) + " " + name + " (\\d+)", "g"))].map((m) => Number(m[1]));
  const tests = values("tests"), pass = values("pass"), fail = values("fail"), skipped = values("skipped");
  return { batches: tests.length, tests: tests.reduce((a,b)=>a+b,0), pass: pass.reduce((a,b)=>a+b,0), fail: fail.reduce((a,b)=>a+b,0), skipped: skipped.reduce((a,b)=>a+b,0), aligned: tests.length === pass.length && tests.length === fail.length && tests.length === skipped.length };
}
function png(relative) {
  const bytes = readFileSync(path.join(proofRoot, "h3", relative));
  assert.ok(bytes.length >= 24 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])), `PNG signature: ${relative}`);
  return { bytes: bytes.length, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), sha256: sha(bytes) };
}
function listPngs(dir) {
  return readdirSync(dir).flatMap((name) => { const target=path.join(dir,name); return statSync(target).isDirectory()?listPngs(target):(name.toLowerCase().endsWith(".png")?[target]:[]); });
}
function checkRuns(manifest, checksPerRun, label) {
  insist(manifest.runs.length === 2, `${label}: two runs`);
  for (let i=0;i<2;i+=1) {
    const run=manifest.runs[i];
    insist(run.name === (i===0?"desktop-1280x800":"tablet-834x1112"), `${label}: viewport ${i+1}`);
    insist(run.viewport.width === (i===0?1280:834) && run.viewport.height === (i===0?800:1112), `${label}: dimensions ${i+1}`);
    insist(run.checks.length === checksPerRun && run.checks.every((item)=>item.pass===true), `${label}: checks ${i+1}`);
  }
}

insist(git(["branch","--show-current"])===expectedBranch,"feature branch");
insist(git(["merge-base","HEAD",latestPin])===latestPin,"wave-29 integration base");
insist(git(["merge-base","HEAD","c38f0390751e7a5a9a2eeef3debee755395db18a"])==="c38f0390751e7a5a9a2eeef3debee755395db18a","proof checkout descends from wave-29 merge");
insist(git(["diff","--quiet",latestPin,"HEAD","--","PROFESSIONAL-A-Z-CHECKLIST.md","public/industry-coverage","scripts/src-test-files.json","proof/master-plan.json"])==="","chief-owned files unchanged from wave-29 base");
const changed=git(["diff","--name-only",latestPin,"HEAD"]).split(/\r?\n/).filter(Boolean);
insist(changed.every((name)=>name.startsWith("proof/growth/2026-10-30-electrical-n07-panel-schedule-reproof/")||name==="walkthrough.md"||name==="codex-work/deliveries/feature-electrical-n07-panel-schedule-reproof.md"),"branch changes confined to proof and handoff paths");
insist(git(["diff","--quiet",browserPin,latestPin,"--","src/studio/industries/electrical"])==="","no electrical source or test paths changed from wave 28 to wave 29");

const schedule=JSON.parse(readFileSync(path.join(proofRoot,"h3/browser/green.json"),"utf8"));
insist(schedule.testedCodeCommit===browserPin&&schedule.source.runtimeSourceCommit===browserPin,"H3 browser pin recorded as wave 28");
for (const [file,expectedHash] of Object.entries(schedule.source.runtimeFileSha256)) {
  insist(sha(readFileSync(path.join(root,file)))===expectedHash,`H3 runtime file unchanged: ${file}`);
  insist(git(["diff","--quiet",browserPin,latestPin,"--",file])==="",`wave 29 leaves H3 runtime file unchanged: ${file}`);
}
const redFirst=JSON.parse(readFileSync(path.join(proofRoot,"h3/red-first-results.json"),"utf8"));
insist(redFirst.unitExitCode===1&&redFirst.browserExitCode===0&&redFirst.unitFailureExpected&&redFirst.browserExpectedRedAssertionsPassed&&redFirst.sourceRestored&&redFirst.originalSha256===redFirst.restoredSha256,"red-first mutation, expected results and exact restore");
const red=JSON.parse(readFileSync(path.join(proofRoot,"h3/red-harness.json"),"utf8"));
insist(String(red.result).includes("EXPECTED RED")&&red.browserErrors.length===0,"expected-red browser receipt");
checkRuns(red,6,"expected-red");
const wording=JSON.parse(readFileSync(path.join(proofRoot,"h3/green-harness.json"),"utf8"));
insist(wording.result==="PASS"&&wording.browserErrors.length===0,"green wording receipt");
checkRuns(wording,6,"green wording");
insist(schedule.result==="PASS"&&schedule.browserErrors.length===0,"green schedule receipt");
checkRuns(schedule,8,"green schedule");
insist(schedule.networkDiagnostics.length===4&&schedule.networkDiagnostics.every((item)=>item.includes("/api/pricing-research net::ERR_ABORTED")),"only expected navigation-cancelled pricing calls");
insist(schedule.mvaAudit.length===2&&schedule.mvaAudit.every((item)=>item.readOnlyLease&&item.savedScheduleRows===null&&item.calculatedResultVisible===false),"MVA lease limits stay explicit");

const captures=[red,wording,schedule].flatMap((item)=>item.screenshots);
insist(captures.length===18&&new Set(captures.map((item)=>item.file)).size===18,"18 accepted H3 captures");
const review=readFileSync(path.join(proofRoot,"h3/capture-review.md"),"utf8");
for(const capture of captures){
  const actual=png(capture.file);
  insist(actual.bytes===capture.bytes&&actual.width===capture.width&&actual.height===capture.height&&actual.sha256===capture.sha256,`capture hashes and dimensions: ${capture.file}`);
  insist(review.split(`\`${capture.file}\``).length===2,`capture visual review row: ${capture.file}`);
}
const setup=["attempt-1/runs-red/desktop-1280x800/00-phase-unknown.png","attempt-1/runs-red/desktop-1280x800/01-after-reload.png","attempt-1/runs-red/tablet-834x1112/00-phase-unknown.png","attempt-1/runs-red/tablet-834x1112/01-after-reload.png"];
for(const capture of setup){
  const actual=png(capture);
  insist(actual.width===(capture.includes("desktop")?1280:834)&&actual.height===(capture.includes("desktop")?800:1112),`setup capture dimensions: ${capture}`);
  insist(review.split(`\`${capture}\``).length===2,`setup capture visual review row: ${capture}`);
}
insist(listPngs(path.join(proofRoot,"h3")).length===22,"all 22 opened H3 images remain enumerated");

const focused=sumTests("focused-tests.log");
insist(focused.tests===96&&focused.pass===96&&focused.fail===0&&focused.skipped===0,"current focused tests 96/96");
const source=sumTests("source-tests.log");
insist(source.batches===14&&source.aligned&&source.tests===5602&&source.pass===5601&&source.fail===0&&source.skipped===1,"current source suite 5601 pass, 1 skip, 0 fail of 5602");
insist(exitCode("tsc.exit.txt")===0&&read("tsc.log").trim()==="","current exact npx tsc --noEmit exit 0");
const planning=sumTests("planning-tests.log");
insist(planning.tests===70&&planning.pass===70&&planning.fail===0&&planning.skipped===0,"current planning tests 70/70");
const build=JSON.parse(readFileSync(path.join(here,"build-cpu-cap.json"),"utf8").replace(/^\uFEFF/,""));
insist(build.sourceCommit==="c38f0390751e7a5a9a2eeef3debee755395db18a"&&build.exitCode===0&&build.hardCapPercent===20&&build.capReadBackBeforeResume&&build.activeJobProcessesAfterExit===0,"current build 0 under verified 20 percent hard cap");
insist(exitCode("proof-expiry.exit.txt")===0&&exitCode("proof-expiry-register.exit.txt")===0,"current expiry commands exit 0");
const expiry=read("proof-expiry.log");
insist(expiry.includes("20 verified rows: 20 current, 0 expired, 0 unpinned")&&expiry.includes("38 partial rows with a pinned proof: 2 fresh, 36 stale"),"current default expiry 20 current, 0 expired");
const register=read("proof-expiry-register.log");
insist(register.includes("54 ticked rows outside the pricing-rows package: 54 current, 0 expired")&&register.includes("0 name no code commit, 0 list no files, 0 name a commit this repository does not have"),"current register expiry 54 current, 0 expired, 0 invalid");
const server=JSON.parse(readFileSync(path.join(proofRoot,"h3/dev-server-process.json"),"utf8"));
insist(server.status==="stopped"&&server.stopVerified===true&&server.port===8117,"owned H3 server documented stopped");
insist(readFileSync(path.join(proofRoot,"h3/attempt-1/RESULTS.md"),"utf8").includes("/api/auth/get-session")&&readFileSync(path.join(proofRoot,"h3/server-diagnostic.log"),"utf8").includes("\"failed\": []"),"setup failure excluded; corrected server diagnostic clean");
const fixture=readFileSync(path.join(proofRoot,"h3/browser/phase-schedule.mjs"),"utf8");
for(const row of ["C1,DB-1,1,9,,L1,L1,CB-SYN-1,37,SYNTHETIC TEST TABLE - not a standard,SYNTH-REV-A","C2,DB-1,2,3,,L2,L2,,,,","C3,DB-1,3,6,,3-phase,not stated,,,,","C4,DB-1,4,1,,L3,L3,,,,"])insist(fixture.includes(`  \"${row}\"`),`fixture row ${row.slice(0,2)}`);
const phase=[11,5,3];
const imbalance=(Math.max(...phase)-Math.min(...phase))/Math.max(...phase)*100;
insist(9+3+6+1===19&&phase.join(",")==="11,5,3"&&Math.round(imbalance*10)/10===72.7,"manual arithmetic matches synthetic fixture");
const notes=readFileSync(path.join(proofRoot,"h4/README.md"),"utf8");
insist(notes.includes("N-07 remains partial and unchecked")&&notes.includes("54 ticked rows current, 0 expired")&&notes.includes("no electrical source or test paths changed"),"H4 README explains current state and carry-forward basis");
console.log(`PASS ${checks.length} N-07 wave-29 verification checks`);
for(const name of checks)console.log(`PASS ${name}`);
