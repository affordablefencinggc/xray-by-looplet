import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { bounded, start } from "./clients.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
assert.equal(process.env.XRAY_P09_LOCAL_PG_PROOF, "1", "Use the --postgres capped fixture runner");
const context = "desktop-linux", image = "sha256:b8faeff7712663c2773a190181e1246e37e364b887611c04658c28b44e2408fe";
const owner = "xray-p09-" + randomUUID(), labelKey = "io.looplet.xray-proof-owner";
const label = labelKey + "=" + owner;
const name = { container: owner + "-db", network: owner + "-net", volume: owner + "-data" };
const created = new Set(), workers = new Set(), clients = new Set(), tunnels = new Set();
const safeEnv = Object.fromEntries(["SystemRoot","WINDIR","PATH","PATHEXT","COMSPEC","TEMP","TMP","USERPROFILE","APPDATA","LOCALAPPDATA","PROGRAMDATA","PROGRAMFILES"]
  .filter(k => process.env[k]).map(k => [k,process.env[k]]));
const adminPassword = randomBytes(32).toString("hex"), appPassword = randomBytes(32).toString("hex");
let container, relay, port, a, b, details, failure, phase = "creating the fixture";
const relayStats = { accepted: 0, clientBytes: 0, postgresBytes: 0, lastError: "" };
const redact = message => String(message).replaceAll(adminPassword, "[fixture credential]").replaceAll(appPassword, "[fixture credential]").replace(/postgres(?:ql)?:\/\/\S+/gi, "[fixture connection]");
function run(command, args, env = safeEnv) {
  const out = spawnSync(command, args, { cwd: root, env, encoding: "utf8", timeout: 20000, windowsHide: true });
  if (out.error || out.status !== 0) throw Error(redact((out.stderr || out.error?.message || "Local command failed").trim()));
  return out.stdout.trim();
}
const docker = (...args) => run("docker", ["--context", context, ...args]);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const dbName = "p09_fixture", names = ["p09_http_alpha","p09_http_beta"];
const dsn = (user, password, app) => "postgresql://" + user + ":" + password + "@127.0.0.1:" + port + "/" + dbName + "?sslmode=disable&application_name=" + app;
const adminDsn = app => dsn("p09_owner",adminPassword,app);
async function connect(app) {
  const client = new pg.Client({ connectionString: adminDsn(app), connectionTimeoutMillis: 9000 });
  try { await client.connect(); } catch (error) { await client.end().catch(() => {}); throw error; }
  clients.add(client); return client;
}
async function closeClient(client) { if (clients.has(client)) { clients.delete(client); await client.end(); } }
function own(kind) {
  const target = kind === "container" ? container ?? name.container : name[kind];
  const accessor = kind === "container" ? ".Config.Labels" : ".Labels";
  assert.equal(docker(kind, "inspect", "--format", '{{index ' + accessor + ' "' + labelKey + '"}}', target), owner);
  return target;
}
function absent(kind) {
  const result = spawnSync("docker", ["--context",context,kind,"inspect","--format","{{.Name}}",name[kind]], { env:safeEnv, encoding:"utf8", windowsHide:true });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no such|not found/i);
}
async function ready() {
  for (let attempt = 0; attempt < 35; attempt++) {
    try { docker("exec", own("container"), "pg_isready", "-h", "127.0.0.1", "-U", "p09_owner", "-d", dbName); return; }
    catch { if (docker("inspect","--format","{{.State.Running}}",own("container")) !== "true") throw Error("Disposable PostgreSQL container exited during startup: " + docker("logs","--tail","5",own("container"))); }
    await wait(300);
  }
  throw Error("Disposable PostgreSQL did not become ready");
}
async function relayPort() {
  // Some engines cannot forward a published port on an internal-only bridge.
  // This fallback pipes the unmodified PostgreSQL wire protocol via local Docker exec.
  relay = createServer(socket => {
    if (socket.remoteAddress !== "127.0.0.1") { socket.destroy(); return; }
    relayStats.accepted++;
    const shell = 'exec 3<>/dev/tcp/127.0.0.1/5432; cat <&3 & r=$!; trap "kill $r 2>/dev/null || true" EXIT; cat >&3';
    const tunnel = spawn("docker", ["--context",context,"exec","-i",container,"bash","-ceu",shell],
      { env:safeEnv, stdio:["pipe","pipe","pipe"],windowsHide:true });
    tunnels.add(tunnel);
    socket.on("data", part => { relayStats.clientBytes += part.length; });
    tunnel.stdout.on("data", part => { relayStats.postgresBytes += part.length; });
    tunnel.stderr.on("data", part => { relayStats.lastError = redact(String(part).slice(0,300)); });
    tunnel.on("exit", () => { tunnels.delete(tunnel); socket.destroy(); });
    tunnel.on("error", () => socket.destroy());
    tunnel.stdin.on("error", () => socket.destroy());
    socket.on("error", () => tunnel.kill());
    socket.on("close", () => { tunnel.stdin.end(); if (tunnel.exitCode === null) tunnel.kill(); });
    socket.pipe(tunnel.stdin); tunnel.stdout.pipe(socket);
  });
  relay.listen(0, "127.0.0.1");
  await once(relay, "listening");
  return relay.address().port;
}
const schema = "0001_pricing_research_budget.sql";
async function migrate() {
  const task = spawn(process.execPath, ["scripts/migrate.mjs"], { cwd:root, env:{...safeEnv,DATABASE_URL:adminDsn("p09_migration")}, stdio:["ignore","pipe","pipe"],windowsHide:true });
  let output="";
  task.stdout.on("data", part => { output += part; });
  task.stderr.on("data", part => { output += part; });
  try { const [code]=await bounded(once(task,"exit"),15000); if(code!==0) throw Error(redact(output)); return output; }
  finally { if(task.exitCode===null && task.signalCode===null) task.kill(); }
}
async function pair() {
  const out = [];
  for (const app of names) {
    const worker = await start("request-worker.mjs", ["postgres"], undefined, dsn("p09_worker",appPassword,app));
    workers.add(worker); out.push(worker);
  }
  return out;
}
async function stopWorker(worker) {
  const result=await worker.stop(); assert.equal(result.code,0); workers.delete(worker);
}
const request = (worker,id,extra={}) => bounded(worker.call("post",{id,...extra}).done,12000);
function check(result, status, sends, actual) {
  assert.deepEqual([result.status,result.dispatches],[status,sends]);
  if (status === 200) assert.deepEqual([result.actual,result.nominal],[actual,2]);
  return result;
}
async function snapshot(admin) {
  const balance = await admin.query("select accounted_credits::text as credits from public.pricing_research_budget_account where provider='firecrawl'");
  const requests = await admin.query("select request_key,reserved_credits::text as nominal,actual_credits::text as actual from public.pricing_research_budget_requests order by request_key");
  return { accounted: Number(balance.rows[0].credits),
    rows: requests.rows.map(row => ({ key: row.request_key, nominal: Number(row.nominal), actual: row.actual === null ? null : Number(row.actual) })) };
}

try {
  const contextEndpoint = run("docker", ["context","inspect",context,"--format","{{.Endpoints.docker.Host}}"]);
  assert.match(contextEndpoint, /^npipe:\/\/|^unix:\/\//);
  assert.equal(docker("image","inspect","postgres:17","--format","{{.Id}}"),image);
  for (const kind of ["volume","network","container"]) absent(kind);
  docker("volume","create","--label",label,name.volume); created.add("volume");
  docker("network","create","--internal","--driver","bridge","--label",label,name.network); created.add("network");
  assert.equal(docker("network","inspect","--format","{{.Internal}}",own("network")),"true");
  own("volume");
  container = run("docker",["--context",context,"run","--pull=never","--detach","--name",name.container,"--label",label,"--user","postgres",
    "--cap-drop","ALL","--security-opt","no-new-privileges=true","--read-only","--cpus","0.5","--memory","256m","--pids-limit","80",
    "--network",name.network,"--publish","127.0.0.1::5432","--mount","type=volume,source="+name.volume+",target=/var/lib/postgresql/data",
    "--tmpfs","/tmp:rw,nosuid,nodev,mode=1777,size=16m","--tmpfs","/var/run/postgresql:rw,nosuid,nodev,uid=999,gid=999,mode=0770,size=4m",
    "-e","POSTGRES_DB="+dbName,"-e","POSTGRES_USER=p09_owner","-e","POSTGRES_PASSWORD","-e","POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256 --auth-local=trust",
    image,"postgres","-c","shared_buffers=16MB","-c","max_connections=24"],{...safeEnv,POSTGRES_PASSWORD:adminPassword});
  created.add("container");
  own("container");
  const policy = docker("inspect","--format","{{.Image}} {{.Config.User}} {{.HostConfig.Privileged}} {{.HostConfig.ReadonlyRootfs}} {{.HostConfig.NanoCpus}} {{.HostConfig.Memory}} {{.HostConfig.PidsLimit}}",container);
  assert.equal(policy, image+" postgres false true 500000000 268435456 80");
  const published = JSON.parse(docker("inspect","--format","{{json .NetworkSettings.Ports}}",container))["5432/tcp"] ?? [];
  assert.ok(published.length <= 1);
  if (published.length) { assert.equal(published[0].HostIp,"127.0.0.1"); port=Number(published[0].HostPort); }
  await ready(); phase="connecting to the new database";
  let transport="loopback-only published port", admin;
  try { if (!port) throw Error("Internal bridge has no published binding"); admin=await connect("p09_observer"); }
  catch { port=await relayPort(); transport="loopback wire relay through local Docker exec"; admin=await connect("p09_observer"); }
  const version=(await admin.query("select version() as version, current_setting('server_version_num')::int as number, pg_postmaster_start_time() as started")).rows[0];
  assert.equal(Math.floor(version.number/10000),17);
  phase="running the real migrator";
  const firstMigration=await migrate(), secondMigration=await migrate();
  assert.ok(firstMigration.includes(schema)); assert.match(secondMigration,/up to date/i);
  assert.equal((await admin.query("select count(*)::int as n from _migrations where name=$1",[schema])).rows[0].n,1);
  const statement=(await admin.query("select format('CREATE ROLE p09_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L',$1::text) as ddl",[appPassword])).rows[0].ddl;
  await admin.query(statement);
  await admin.query("grant select,insert,update on public.pricing_research_budget_account, public.pricing_research_budget_requests to p09_worker");
  assert.equal((await admin.query("select rolsuper from pg_roles where rolname='p09_worker'")).rows[0].rolsuper,false);
  phase="starting the production HTTP workers";
  [a,b]=await pair();
  const appPids=await Promise.all([a.call("backend").done,b.call("backend").done]);
  assert.notEqual(appPids[0],appPids[1]);
  phase="observing both PostgreSQL backends waiting";
  const barrier=await connect("p09_row_lock");
  await barrier.query("begin");
  await barrier.query("select provider from public.pricing_research_budget_account where provider='firecrawl' for update");
  const alpha=a.call("post",{id:"pg-alpha",hold:true}), beta=b.call("post",{id:"pg-beta",hold:true});
  let blocked=[];
  for (let i=0;i<100;i++) {
    blocked=(await admin.query("select pid,application_name,wait_event_type,wait_event from pg_stat_activity where application_name=any($1::text[]) and state='active' and wait_event_type='Lock' and query like '%pricing_research_reserve%' order by application_name",[names])).rows;
    if(blocked.length===2) break;
    await wait(70);
  }
  assert.equal(blocked.length,2,"Both real PostgreSQL backend sessions must reach the account lock");
  assert.deepEqual(blocked.map(row=>row.pid),appPids);
  await barrier.query("commit"); await closeClient(barrier);
  const winner=await Promise.any([alpha.waitForDispatch().then(()=>0),beta.waitForDispatch().then(()=>1)]);
  const jobs=[alpha,beta], team=[a,b], ids=["pg-alpha","pg-beta"];
  const loser=1-winner;
  const refused=check(await jobs[loser].done,429,0);
  const duplicateWhileHeld=check(await request(team[loser],ids[winner]),409,0);
  jobs[winner].release();
  const missing=check(await jobs[winner].done,200,1,null);
  const saved=await snapshot(admin);
  assert.equal(saved.accounted,2); assert.deepEqual(saved.rows.map(row=>[row.nominal,row.actual]),[[2,null]]);
  const oldWorkerPids=team.map(worker=>worker.pid);
  await Promise.all(team.map(stopWorker)); await closeClient(admin);
  phase="restarting the database"; docker("restart","--timeout","5",own("container")); await ready();
  if (!relay) {
    const rebound=JSON.parse(docker("inspect","--format","{{json .NetworkSettings.Ports}}",own("container")))["5432/tcp"];
    assert.equal(rebound.length,1); assert.equal(rebound[0].HostIp,"127.0.0.1"); port=Number(rebound[0].HostPort);
  }
  phase="reconnecting to the restarted database"; admin=await connect("p09_observer");
  const restarted=(await admin.query("select pg_postmaster_start_time() as started")).rows[0].started;
  assert.ok(restarted>version.started,"The real PostgreSQL process must have restarted");
  const reopened=await snapshot(admin); assert.deepEqual(reopened,saved);
  [a,b]=await pair();
  assert.ok(!oldWorkerPids.includes(a.pid)&&!oldWorkerPids.includes(b.pid));
  const retry=check(await request(a,ids[winner]),409,0);
  const exhausted=check(await request(b,ids[loser]),429,0);
  await b.call("settle",{key:saved.rows[0].key,actual:0}).done;
  const zero=check(await request(a,ids[loser],{usage:0}),200,1,0);
  const zeroLedger=await snapshot(admin);
  assert.equal(zeroLedger.accounted,0); assert.deepEqual(zeroLedger.rows.map(row=>row.actual),[0,0]);
  const over=check(await request(b,"pg-over",{usage:3.5}),200,1,3.5);
  const capped=check(await request(a,"pg-final"),429,0);
  const final=await snapshot(admin);
  assert.equal(final.accounted,3.5); assert.equal(final.rows.length,3);
  assert.deepEqual(final.rows.map(row=>row.actual).sort(),[0,0,3.5]);
  await Promise.all([stopWorker(a),stopWorker(b)]); await closeClient(admin);
  details={ image, postgres:version.version, serverVersionNum:version.number, transport, localDockerEngine:true, internalBridge:true,
    cpu:0.5, memoryMiB:256, containerUser:"postgres", workerDatabaseSuperuser:false, activeProvider:"synthetic callback",
    migrationRecordedOnce:true, pools:appPids, blockedAtReserve:blocked, winner:ids[winner], refused, duplicateWhileHeld, missing,
    postgresRestarted:true, requestWorkersRestarted:true, reopenedIdenticalLedger:true, retry, exhausted, lateSettlementActual:0, zero, over, capped, final };
} catch (error) { failure=error; }
finally {
  // docker run can create a named container even when starting it fails.
  if (!created.has("container")) {
    const lookup=spawnSync("docker",["--context",context,"container","inspect","--format",'{{index .Config.Labels "'+labelKey+'"}}',name.container],
      {env:safeEnv,encoding:"utf8",windowsHide:true});
    if (lookup.status===0 && lookup.stdout.trim()===owner) created.add("container");
  }
  for (const worker of workers) await worker.stop(true).catch(()=>{});
  await Promise.allSettled([...clients].map(closeClient));
  if (relay) {
    const closed=once(relay,"close"); relay.close();
    for(const tunnel of tunnels) tunnel.kill();
    await bounded(closed,5000);
  }
  for (const kind of ["container","network","volume"]) if(created.has(kind)) {
    const target=own(kind);
    if(kind==="container") docker("rm","--force",target);
    else docker(kind,"rm",target);
    absent(kind);
  }
}
if(failure) {
  const sanitized=Error(redact(failure.message));
  sanitized.stack=phase+" "+JSON.stringify(relayStats)+"\n"+redact(failure.stack ?? failure.message);
  throw sanitized;
}
console.log(JSON.stringify({...details,cleanup:{containerAbsent:true,networkAbsent:true,volumeAbsent:true,workersExited:true}},null,2));
