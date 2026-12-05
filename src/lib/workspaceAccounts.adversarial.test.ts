import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  createWorkspaceAccountsHttpHandler,
  createWorkspaceAccountsService,
  generateTotpCode,
} from "./workspaceAccounts.server.ts";

const migration = await readFile(new URL("../../migrations/0002_workspace_accounts.sql", import.meta.url), "utf8");

let db: PGlite;
const getSql = async () => ({
  async query<T>(sql: string, params?: unknown[]): Promise<T[]> {
    return (await db.query<T>(sql, params)).rows;
  },
});

async function apiPost(handler: ReturnType<typeof createWorkspaceAccountsHttpHandler>, body: Record<string, unknown>, token?: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await handler.post(
    new Request("http://127.0.0.1:8129/api/workspace-accounts", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, headers: res.headers, json: (await res.json()) as Record<string, any> };
}

async function apiGet(handler: ReturnType<typeof createWorkspaceAccountsHttpHandler>, query: string, token?: string) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await handler.get(
    new Request(`http://127.0.0.1:8129/api/workspace-accounts?${query}`, { method: "GET", headers }),
  );
  const ct = res.headers.get("content-type") ?? "";
  return {
    status: res.status,
    headers: res.headers,
    json: ct.includes("application/json") ? ((await res.json()) as Record<string, any>) : null,
    text: ct.includes("application/json") ? null : await res.text(),
  };
}

before(async () => {
  db = new PGlite();
  await db.exec(migration);
});

after(async () => {
  await db?.close();
});

test("A-01 / A-02 / Z-06: organization isolation, sign-in/sign-out, and cross-tenant refusal", async () => {
  const http = createWorkspaceAccountsHttpHandler(getSql);
  const alpha = await apiPost(http, {
    action: "create-org",
    orgName: "Alpha Builders Pty Ltd",
    ownerEmail: "owner@alpha.example",
    ownerName: "Alice Alpha",
    password: "AlphaPassword!2026",
  });
  assert.equal(alpha.status, 201);
  assert.match(alpha.headers.get("set-cookie") ?? "", /xray_ws_session=/);

  const beta = await apiPost(http, {
    action: "create-org",
    orgName: "Beta Civil Corp",
    ownerEmail: "owner@beta.example",
    ownerName: "Bob Beta",
    password: "BetaPassword!2026",
  });
  assert.equal(beta.status, 201);

  const created = await apiPost(
    http,
    {
      action: "create-project",
      name: "Alpha Confidential Tender",
      payload: { fenceLengthMm: 42000, site: "Gold Coast" },
      restrictedRates: [
        { code: "COL-1800", description: "Colorbond Panel", quantity: 18, unit: "ea", unitRateCents: 14500, supplierCostCents: 8900, marginPct: 38.6 },
      ],
    },
    alpha.json.sessionToken,
  );
  assert.equal(created.status, 201);
  const alphaProjId = created.json.project.id as string;

  // Company B cannot read, list, export, or mutate Company A's project (even with SQLi or forged orgId).
  const betaList = await apiGet(http, "action=projects", beta.json.sessionToken);
  assert.equal(betaList.status, 200);
  assert.equal(betaList.json!.projects.length, 0);

  const betaRead = await apiGet(http, `action=project&id=${encodeURIComponent(alphaProjId)}`, beta.json.sessionToken);
  assert.equal(betaRead.status, 403);
  assert.equal(betaRead.json!.code, "cross_tenant_denied");

  const betaSqli = await apiGet(http, `action=project&id=${encodeURIComponent("' OR 1=1 --")}`, beta.json.sessionToken);
  assert.equal(betaSqli.status, 403);

  const betaExport = await apiGet(http, `action=export-csv&id=${encodeURIComponent(alphaProjId)}`, beta.json.sessionToken);
  assert.equal(betaExport.status, 403);

  const betaWrite = await apiPost(
    http,
    { action: "save-revision", projectId: alphaProjId, expectedRevision: 1, payload: { hijacked: true }, orgId: alpha.json.org.id },
    beta.json.sessionToken,
  );
  assert.equal(betaWrite.status, 403);

  // Sign-out immediately revokes session & clears cookie.
  const signedOut = await apiPost(http, { action: "sign-out" }, alpha.json.sessionToken);
  assert.equal(signedOut.status, 200);
  assert.match(signedOut.headers.get("set-cookie") ?? "", /Max-Age=0/);

  const afterSignOut = await apiGet(http, `action=project&id=${encodeURIComponent(alphaProjId)}`, alpha.json.sessionToken);
  assert.equal(afterSignOut.status, 401);
});

test("A-03 / A-04 / A-05 / A-09 / A-11: role-scoped invitations, RBAC, rate redaction in screen+export, reassignment authorship, offboarding", async () => {
  const http = createWorkspaceAccountsHttpHandler(getSql);
  const owner = await apiPost(http, {
    action: "create-org",
    orgName: "Pacific Structures",
    ownerEmail: "lead@pacific.example",
    ownerName: "Priya Lead",
    password: "PacificPassword!2026",
  });
  const ownerTok = owner.json.sessionToken as string;

  // Invite viewer, estimator, engineer
  const invViewer = await apiPost(http, { action: "create-invitation", email: "view@pacific.example", invitedRole: "viewer", team: "Client Ops" }, ownerTok);
  const invEst = await apiPost(http, { action: "create-invitation", email: "est@pacific.example", invitedRole: "estimator", team: "Commercial" }, ownerTok);
  const invEng = await apiPost(http, { action: "create-invitation", email: "eng@pacific.example", invitedRole: "engineer", team: "Structural" }, ownerTok);
  assert.equal(invViewer.status, 201);

  // Accept viewer invite (attempting to smuggle role: "owner" must be ignored; strict invited role granted)
  const viewer = await apiPost(http, {
    action: "accept-invitation",
    inviteToken: invViewer.json.inviteToken,
    displayName: "Victor Viewer",
    password: "ViewerPassword!2026",
    role: "owner",
  });
  assert.equal(viewer.status, 201);
  assert.equal(viewer.json.user.role, "viewer");

  // Re-accepting single-use invite fails 410
  const replayInv = await apiPost(http, {
    action: "accept-invitation",
    inviteToken: invViewer.json.inviteToken,
    displayName: "Replay",
    password: "ReplayPassword!2026",
  });
  assert.equal(replayInv.status, 410);

  const estimator = await apiPost(http, { action: "accept-invitation", inviteToken: invEst.json.inviteToken, displayName: "Evan Estimator", password: "EstPassword!2026" });
  const engineer = await apiPost(http, { action: "accept-invitation", inviteToken: invEng.json.inviteToken, displayName: "Elena Engineer", password: "EngPassword!2026" });
  assert.equal(estimator.json.user.role, "estimator");
  assert.equal(engineer.json.user.role, "engineer");

  // Estimator creates project with restricted commercial rates
  const projRes = await apiPost(
    http,
    {
      action: "create-project",
      name: "Tower A Steel Frame",
      payload: { bays: 6, spanMm: 9000 },
      restrictedRates: [
        { code: "UB-310", description: "310UB40.4 Beam", quantity: 12, unit: "m", unitRateCents: 28500, supplierCostCents: 19200, marginPct: 32.6 },
      ],
    },
    estimator.json.sessionToken,
  );
  assert.equal(projRes.status, 201);
  const projId = projRes.json.project.id as string;

  // A-04: Viewer cannot edit; estimator cannot approve engineering; engineer approves cleanly
  const viewerEdit = await apiPost(http, { action: "save-revision", projectId: projId, expectedRevision: 1, payload: { bays: 99 } }, viewer.json.sessionToken);
  assert.equal(viewerEdit.status, 403);
  const estApprove = await apiPost(http, { action: "approve-engineering", projectId: projId }, estimator.json.sessionToken);
  assert.equal(estApprove.status, 403);
  const engApprove = await apiPost(http, { action: "approve-engineering", projectId: projId }, engineer.json.sessionToken);
  assert.equal(engApprove.status, 200);

  // A-05: Restricted rates visible to estimator, HIDDEN in screen AND CSV export for viewer
  const estRead = await apiGet(http, `action=project&id=${projId}`, estimator.json.sessionToken);
  assert.equal(estRead.json!.project.ratesVisible, true);
  assert.equal(estRead.json!.project.rates[0].unitRateCents, 28500);

  const viewerRead = await apiGet(http, `action=project&id=${projId}`, viewer.json.sessionToken);
  assert.equal(viewerRead.status, 200);
  assert.equal(viewerRead.json!.project.ratesVisible, false);
  assert.equal(viewerRead.json!.project.rates[0].unitRateCents, null);
  assert.equal(viewerRead.json!.project.rates[0].supplierCostCents, null);

  const viewerCsv = await apiGet(http, `action=export-csv&id=${projId}`, viewer.json.sessionToken);
  assert.equal(viewerCsv.status, 200);
  assert.equal(viewerCsv.json!.export.ratesVisible, false);
  assert.doesNotMatch(viewerCsv.json!.export.csv, /28500|19200|32\.6|unit_rate_cents/);

  const estCsv = await apiGet(http, `action=export-csv&id=${projId}`, estimator.json.sessionToken);
  assert.match(estCsv.json!.export.csv, /28500/);

  // A-09: Reassign estimator to another team — historical revision authorship stays preserved
  const reassigned = await apiPost(http, { action: "reassign-staff", userId: estimator.json.user.id, newTeam: "Bid Advisory" }, ownerTok);
  assert.equal(reassigned.status, 200);
  const afterReassign = await apiGet(http, `action=project&id=${projId}`, ownerTok);
  assert.equal(afterReassign.json!.project.revisions[0].authorDisplayName, "Evan Estimator");
  assert.equal(afterReassign.json!.project.engineeringApprovedBy, "Elena Engineer");

  // A-11: Offboarding estimator revokes active sessions and blocks fresh sign-in
  const off = await apiPost(http, { action: "offboard-staff", userId: estimator.json.user.id }, ownerTok);
  assert.equal(off.status, 200);
  assert.equal(off.json.offboarded, true);
  assert.ok(off.json.revokedSessions >= 1);

  const estOldSession = await apiGet(http, `action=project&id=${projId}`, estimator.json.sessionToken);
  assert.equal(estOldSession.status, 401);
  const estReSignIn = await apiPost(http, { action: "sign-in", email: "est@pacific.example", password: "EstPassword!2026" });
  assert.equal(estReSignIn.status, 403);
  assert.equal(estReSignIn.json.code, "user_offboarded");
});

test("A-08: enforced org MFA policy survives account recovery", async () => {
  const svc = createWorkspaceAccountsService(await getSql());
  const created = await svc.createOrganization({
    orgName: "Fortress Engineering",
    ownerEmail: "ciso@fortress.example",
    ownerName: "Cora Fortress",
    password: "FortressPassword!2026",
    requireMfa: true,
    ssoProvider: "okta-saml",
  });
  assert.ok(created.mfaSecret);
  assert.equal(created.recoveryCodes.length, 4);

  // Sign-in without TOTP is rejected
  await assert.rejects(
    svc.signIn({ email: "ciso@fortress.example", password: "FortressPassword!2026" }),
    (err: any) => err.status === 403 && err.code === "mfa_code_invalid",
  );

  // Sign-in with valid TOTP succeeds
  const nowMs = Date.now();
  const validCode = generateTotpCode(created.mfaSecret!, nowMs);
  const signedIn = await svc.signIn({ email: "ciso@fortress.example", password: "FortressPassword!2026", totpCode: validCode, nowMs });
  assert.ok(signedIn.sessionToken);

  // Account recovery resets password, revokes prior session, and KEEPS org MFA policy enforced (requires re-enrollment)
  const recovered = await svc.recoverAccount({
    email: "ciso@fortress.example",
    recoveryCode: created.recoveryCodes[0],
    newPassword: "NewFortressPassword!2026",
  });
  assert.equal(recovered.requireMfaStillEnforced, true);
  assert.equal(recovered.mfaReenrollRequired, true);
  assert.ok(recovered.newMfaSecret);

  // Old session is revoked immediately
  await assert.rejects(svc.whoAmI(signedIn.sessionToken), (err: any) => err.status === 401);

  // Cannot bypass MFA after recovery
  await assert.rejects(
    svc.signIn({ email: "ciso@fortress.example", password: "NewFortressPassword!2026" }),
    (err: any) => err.status === 403 && err.code === "mfa_reenroll_required",
  );

  // Re-enrolling with fresh TOTP restores access and keeps MFA required on future logins
  const freshCode = generateTotpCode(recovered.newMfaSecret!, nowMs);
  const reenrolled = await svc.completeMfaReenrollment({
    email: "ciso@fortress.example",
    password: "NewFortressPassword!2026",
    totpCode: freshCode,
    nowMs,
  });
  assert.equal(reenrolled.reenrolled, true);
  const who = await svc.whoAmI(reenrolled.sessionToken);
  assert.equal(who.requireMfa, true);
  assert.equal(who.mfaVerified, true);
});

test("A-06 / A-07 / B-06 / I-11 / V-05 / V-06 / V-07 / V-14: guest package boundary, cross-device sync, connector scopes+revocation, transmittals+receipts+expiring links", async () => {
  const http = createWorkspaceAccountsHttpHandler(getSql);
  const host = await apiPost(http, {
    action: "create-org",
    orgName: "Host Architects",
    ownerEmail: "host@arch.example",
    ownerName: "Hannah Host",
    password: "HostPassword!2026",
  });
  const hostTok = host.json.sessionToken as string;

  // Device B signs in separately as another authorized member of Host Architects
  const invColleague = await apiPost(http, { action: "create-invitation", email: "tablet@arch.example", invitedRole: "engineer", team: "Field" }, hostTok);
  const deviceB = await apiPost(http, { action: "accept-invitation", inviteToken: invColleague.json.inviteToken, displayName: "Toby Tablet", password: "TabletPassword!2026" });

  // External guest in Host org + external partner org
  const invGuest = await apiPost(http, { action: "create-invitation", email: "guest@consultant.example", invitedRole: "guest", team: "External" }, hostTok);
  const guest = await apiPost(http, { action: "accept-invitation", inviteToken: invGuest.json.inviteToken, displayName: "Gina Guest", password: "GuestPassword!2026" });

  // B-06: Device A creates rev 1 and saves confirmed rev 2; Device B opens the exact confirmed rev 2
  const p = await apiPost(
    http,
    { action: "create-project", name: "Civic Library", payload: { stage: "concept", sheets: 4 }, deviceLabel: "desktop-office" },
    hostTok,
  );
  const projectId = p.json.project.id as string;
  const rev2 = await apiPost(
    http,
    { action: "save-revision", projectId, expectedRevision: 1, payload: { stage: "tender", sheets: 8, roofPitchDeg: 22.5 }, deviceLabel: "desktop-office" },
    hostTok,
  );
  assert.equal(rev2.status, 200);
  assert.equal(rev2.json.revision.revision, 2);

  const deviceBRead = await apiGet(http, `action=project&id=${projectId}`, deviceB.json.sessionToken);
  assert.equal(deviceBRead.status, 200);
  assert.equal(deviceBRead.json!.project.revision, 2);
  assert.equal(deviceBRead.json!.project.payloadSha256, rev2.json.revision.payloadSha256);
  assert.equal(deviceBRead.json!.project.payload.roofPitchDeg, 22.5);

  // A-06 & V-14: Guest cannot read direct project; sees ONLY explicitly shared package
  const guestDirect = await apiGet(http, `action=project&id=${projectId}`, guest.json.sessionToken);
  assert.equal(guestDirect.status, 403);
  const share = await apiPost(
    http,
    { action: "share-guest-package", projectId, guestEmail: "guest@consultant.example", packageName: "Tender-Drawings-Rev2.txt", packageContent: "Sheet A101 Rev2 (no commercial rates)" },
    hostTok,
  );
  assert.equal(share.status, 201);
  const guestPkgs = await apiGet(http, "action=guest-packages", guest.json.sessionToken);
  assert.equal(guestPkgs.json!.packages.length, 1);
  assert.equal(guestPkgs.json!.packages[0].packageName, "Tender-Drawings-Rev2.txt");

  // A-07: Revoking guest session immediately blocks access
  const revokeSess = await apiPost(http, { action: "revoke-sessions", userId: guest.json.user.id }, hostTok);
  assert.equal(revokeSess.status, 200);
  const guestAfterRevoke = await apiGet(http, "action=guest-packages", guest.json.sessionToken);
  assert.equal(guestAfterRevoke.status, 401);

  // I-11: Connector grant with read:drawings allows read:drawings, denies write:pricing, denies after revoke
  const grant = await apiPost(http, { action: "grant-connector", provider: "autodesk-acc", scopes: ["read:drawings"] }, hostTok);
  assert.equal(grant.status, 201);
  const conTok = grant.json.grant.accessToken as string;
  const okScope = await apiPost(http, { action: "connector-call", accessToken: conTok, requiredScope: "read:drawings" });
  assert.equal(okScope.status, 200);
  const deniedScope = await apiPost(http, { action: "connector-call", accessToken: conTok, requiredScope: "write:pricing" });
  assert.equal(deniedScope.status, 403);
  assert.equal(deniedScope.json.code, "insufficient_scope");
  const revCon = await apiPost(http, { action: "revoke-connector", connectorId: grant.json.grant.connectorId }, hostTok);
  assert.equal(revCon.status, 200);
  const afterRevCon = await apiPost(http, { action: "connector-call", accessToken: conTok, requiredScope: "read:drawings" });
  assert.equal(afterRevCon.status, 401);
  assert.equal(afterRevCon.json.code, "token_revoked");

  // V-05 / V-06 / V-07: Recipient distribution list -> durable server receipt -> valid download -> revoke -> 403 + expired -> 410
  const draft = await apiPost(
    http,
    {
      action: "create-transmittal",
      projectId,
      subject: "Structural Issue Rev 2",
      packageName: "Civic-Library-Rev2.txt",
      packageContent: "Verified Structural Issue Package Rev 2",
      recipients: [
        { name: "Gina Guest", email: "guest@consultant.example", organization: "Consultant Structural", accessLevel: "guest-package" },
      ],
    },
    hostTok,
  );
  assert.equal(draft.status, 201);
  assert.equal(draft.json.transmittal.status, "draft");
  assert.equal(draft.json.transmittal.receiptId, null);

  const issued = await apiPost(http, { action: "send-transmittal", transmittalId: draft.json.transmittal.transmittalId }, hostTok);
  assert.equal(issued.status, 200);
  assert.equal(issued.json.issued.status, "sent");
  assert.match(issued.json.issued.receiptId, /^rcpt_/);
  assert.equal(issued.json.issued.receiptSha256.length, 64);

  const dlTok = issued.json.issued.downloadToken as string;
  const dlValid = await apiGet(http, `action=download&token=${encodeURIComponent(dlTok)}`);
  assert.equal(dlValid.status, 200);
  assert.equal(dlValid.text, "Verified Structural Issue Package Rev 2");

  const revDl = await apiPost(http, { action: "revoke-download-link", downloadToken: dlTok }, hostTok);
  assert.equal(revDl.status, 200);
  const dlAfterRevoke = await apiGet(http, `action=download&token=${encodeURIComponent(dlTok)}`);
  assert.equal(dlAfterRevoke.status, 403);

  // Expired download link returns 410
  const expiredDraft = await apiPost(
    http,
    {
      action: "create-transmittal",
      projectId,
      subject: "Short-lived Issue",
      packageName: "Short.txt",
      packageContent: "Ephemeral",
      recipients: [{ name: "Toby", email: "tablet@arch.example", organization: "Host Architects", accessLevel: "read-only" }],
    },
    hostTok,
  );
  const expiredIssued = await apiPost(
    http,
    { action: "send-transmittal", transmittalId: expiredDraft.json.transmittal.transmittalId, linkTtlMs: -1000 },
    hostTok,
  );
  const dlExpired = await apiGet(http, `action=download&token=${encodeURIComponent(expiredIssued.json.issued.downloadToken)}`);
  assert.equal(dlExpired.status, 410);

  // V-14: Immutable activity log records allowed and denied cross-boundary actions
  const activity = await apiGet(http, "action=activity", hostTok);
  assert.equal(activity.status, 200);
  assert.ok(activity.json!.logs.some((l: any) => l.action === "share_package" && l.outcome === "allow"));
  assert.ok(activity.json!.logs.some((l: any) => l.action === "download" && l.outcome === "deny"));
});
