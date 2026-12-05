import { useState } from "react";

interface SessionInfo {
  userId: string;
  orgId: string;
  orgName: string;
  email: string;
  displayName: string;
  role: string;
  team: string;
  requireMfa: boolean;
  mfaEnabled: boolean;
}

interface WorkspaceProjectView {
  id: string;
  name: string;
  revision: number;
  payloadSha256: string;
  ratesVisible: boolean;
  rates: Array<{
    code: string;
    description: string;
    quantity: number;
    unit: string;
    unitRateCents: number | null;
    supplierCostCents: number | null;
    marginPct: number | null;
    restrictedNotice?: string;
  }>;
  engineeringApprovedBy: string | null;
  revisions: Array<{
    revision: number;
    authorDisplayName: string;
    deviceLabel: string;
  }>;
}

interface TransmittalItem {
  transmittalId: string;
  subject: string;
  packageName: string;
  status: "draft" | "sent";
  receiptId: string | null;
  receiptSha256: string | null;
  recipients: Array<{ name: string; email: string; organization: string; accessLevel: string }>;
}

async function callApi(method: "GET" | "POST", pathOrBody: string | Record<string, unknown>) {
  if (method === "GET") {
    const res = await fetch(`/api/workspace-accounts?${pathOrBody as string}`, {
      credentials: "same-origin",
      cache: "no-store",
    });
    const ct = res.headers.get("content-type") ?? "";
    return {
      status: res.status,
      data: ct.includes("application/json") ? await res.json() : { text: await res.text() },
    };
  }
  const res = await fetch("/api/workspace-accounts", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(pathOrBody),
  });
  return { status: res.status, data: await res.json() };
}

export function WorkspaceAccountsPanel() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [statusMsg, setStatusMsg] = useState("Signed out — create an organization workspace or sign in.");
  const [orgName, setOrgName] = useState("Apex Builders Pty Ltd");
  const [email, setEmail] = useState("owner@apex.example");
  const [displayName, setDisplayName] = useState("Alex Owner");
  const [password, setPassword] = useState("WorkspacePass!2026");
  const [requireMfa, setRequireMfa] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);

  const [inviteEmail, setInviteEmail] = useState("viewer@apex.example");
  const [inviteRole, setInviteRole] = useState<"admin" | "engineer" | "estimator" | "viewer" | "guest">("viewer");
  const [lastInviteToken, setLastInviteToken] = useState("");
  const [acceptName, setAcceptName] = useState("Vera Viewer");
  const [acceptPassword, setAcceptPassword] = useState("ViewerPass!2026");

  const [projectName, setProjectName] = useState("Northgate Perimeter Fence");
  const [projectNote, setProjectNote] = useState("Rev 1 baseline takeoff");
  const [projectIdInput, setProjectIdInput] = useState("");
  const [activeProject, setActiveProject] = useState<WorkspaceProjectView | null>(null);
  const [csvPreview, setCsvPreview] = useState<string | null>(null);

  const [guestPackages, setGuestPackages] = useState<Array<{ shareId: string; packageName: string; packageContent: string }>>([]);
  const [connectorToken, setConnectorToken] = useState("");
  const [connectorId, setConnectorId] = useState("");
  const [connectorStatus, setConnectorStatus] = useState("");

  const [transmittals, setTransmittals] = useState<TransmittalItem[]>([]);
  const [lastDownloadToken, setLastDownloadToken] = useState("");
  const [downloadStatus, setDownloadStatus] = useState("");
  const [activityLogs, setActivityLogs] = useState<Array<{ id: string; action: string; outcome: string; detail: string }>>([]);

  const refreshSession = async () => {
    const res = await callApi("GET", "action=whoami");
    if (res.status === 200 && res.data.ok) {
      setSession(res.data.session);
      setStatusMsg(`Signed in as ${res.data.session.displayName} (${res.data.session.role}) in ${res.data.session.orgName}`);
    } else {
      setSession(null);
      setActiveProject(null);
      setCsvPreview(null);
      setGuestPackages([]);
      setTransmittals([]);
      setActivityLogs([]);
      setStatusMsg(res.data.error ?? "Signed out.");
    }
  };

  const handleCreateOrg = async () => {
    const res = await callApi("POST", {
      action: "create-org",
      orgName,
      ownerEmail: email,
      ownerName: displayName,
      password,
      requireMfa,
    });
    if (res.status === 201 && res.data.ok) {
      setMfaSecret(res.data.mfaSecret ?? null);
      setRecoveryCodes(res.data.recoveryCodes ?? []);
      await refreshSession();
    } else {
      setStatusMsg(`Create org failed (${res.status}): ${res.data.error}`);
    }
  };

  const handleSignIn = async () => {
    const res = await callApi("POST", { action: "sign-in", email, password, totpCode: totpCode || undefined });
    if (res.status === 200 && res.data.ok) {
      await refreshSession();
    } else {
      setStatusMsg(`Sign-in refused (${res.status}): ${res.data.error}`);
    }
  };

  const handleSignOut = async () => {
    await callApi("POST", { action: "sign-out" });
    setSession(null);
    setActiveProject(null);
    setCsvPreview(null);
    setGuestPackages([]);
    setTransmittals([]);
    setActivityLogs([]);
    setStatusMsg("Signed out and cleared private workspace views.");
  };

  const handleInvite = async () => {
    const res = await callApi("POST", { action: "create-invitation", email: inviteEmail, invitedRole: inviteRole, team: "Project Team" });
    if (res.status === 201 && res.data.ok) {
      setLastInviteToken(res.data.inviteToken);
      setStatusMsg(`Invitation issued for ${inviteEmail} strictly as ${inviteRole}.`);
    } else {
      setStatusMsg(`Invitation failed (${res.status}): ${res.data.error}`);
    }
  };

  const handleAcceptInvite = async () => {
    const res = await callApi("POST", {
      action: "accept-invitation",
      inviteToken: lastInviteToken,
      displayName: acceptName,
      password: acceptPassword,
    });
    if (res.status === 201 && res.data.ok) {
      setActiveProject(null);
      setCsvPreview(null);
      await refreshSession();
    } else {
      setStatusMsg(`Accept invitation failed (${res.status}): ${res.data.error}`);
    }
  };

  const handleCreateProject = async () => {
    const res = await callApi("POST", {
      action: "create-project",
      name: projectName,
      payload: { note: projectNote, lengthMm: 36000 },
      restrictedRates: [
        { code: "CB-1800", description: "Colorbond 1800 Panel", quantity: 15, unit: "ea", unitRateCents: 14500, supplierCostCents: 9100, marginPct: 37.2 },
      ],
      deviceLabel: "browser-session",
    });
    if (res.status === 201 && res.data.ok) {
      setProjectIdInput(res.data.project.id);
      setStatusMsg(`Created project ${res.data.project.id} (rev 1).`);
      const loaded = await callApi("GET", `action=project&id=${encodeURIComponent(res.data.project.id)}`);
      if (loaded.status === 200) setActiveProject(loaded.data.project);
    } else {
      setStatusMsg(`Create project refused (${res.status}): ${res.data.error}`);
    }
  };

  const handleSaveRevision = async () => {
    if (!activeProject) return;
    const res = await callApi("POST", {
      action: "save-revision",
      projectId: activeProject.id,
      expectedRevision: activeProject.revision,
      payload: { note: projectNote, lengthMm: 48000 },
      deviceLabel: "browser-session",
    });
    if (res.status === 200 && res.data.ok) {
      setStatusMsg(`Saved confirmed revision ${res.data.revision.revision} (${res.data.revision.payloadSha256.slice(0, 12)}).`);
      const loaded = await callApi("GET", `action=project&id=${encodeURIComponent(activeProject.id)}`);
      if (loaded.status === 200) setActiveProject(loaded.data.project);
    } else {
      setStatusMsg(`Save revision refused (${res.status}): ${res.data.error}`);
    }
  };

  const handleLoadProject = async () => {
    const res = await callApi("GET", `action=project&id=${encodeURIComponent(projectIdInput)}`);
    if (res.status === 200 && res.data.ok) {
      setActiveProject(res.data.project);
      setStatusMsg(`Loaded project ${res.data.project.name} rev ${res.data.project.revision}.`);
    } else {
      setActiveProject(null);
      setStatusMsg(`Read project refused (${res.status}): ${res.data.error}`);
    }
  };

  const handleApproveEngineering = async () => {
    if (!activeProject) return;
    const res = await callApi("POST", { action: "approve-engineering", projectId: activeProject.id });
    if (res.status === 200 && res.data.ok) {
      setStatusMsg(`Engineering approved by ${res.data.approval.approvedBy}.`);
      const loaded = await callApi("GET", `action=project&id=${encodeURIComponent(activeProject.id)}`);
      if (loaded.status === 200) setActiveProject(loaded.data.project);
    } else {
      setStatusMsg(`Engineering approval refused (${res.status}): ${res.data.error}`);
    }
  };

  const handleExportCsv = async () => {
    const id = activeProject?.id ?? projectIdInput;
    if (!id) return;
    const res = await callApi("GET", `action=export-csv&id=${encodeURIComponent(id)}`);
    if (res.status === 200 && res.data.ok) {
      setCsvPreview(res.data.export.csv);
      setStatusMsg(`Exported CSV (${res.data.export.ratesVisible ? "rates included" : "restricted rates redacted"}).`);
    } else {
      setCsvPreview(null);
      setStatusMsg(`Export refused (${res.status}): ${res.data.error}`);
    }
  };

  const handleGrantConnector = async () => {
    const res = await callApi("POST", { action: "grant-connector", provider: "autodesk-acc", scopes: ["read:drawings"] });
    if (res.status === 201 && res.data.ok) {
      setConnectorToken(res.data.grant.accessToken);
      setConnectorId(res.data.grant.connectorId);
      setConnectorStatus(`Granted ${res.data.grant.provider} [read:drawings] (${res.data.grant.connectorId})`);
    } else {
      setConnectorStatus(`Connector grant refused (${res.status}): ${res.data.error}`);
    }
  };

  const handleTestConnector = async (requiredScope: string) => {
    const res = await callApi("POST", { action: "connector-call", accessToken: connectorToken, requiredScope });
    setConnectorStatus(res.status === 200 ? `Allowed ${requiredScope}` : `Denied ${requiredScope} (${res.status}: ${res.data.code})`);
  };

  const handleRevokeConnector = async () => {
    const res = await callApi("POST", { action: "revoke-connector", connectorId });
    setConnectorStatus(res.status === 200 ? `Revoked connector ${connectorId}` : `Revoke failed (${res.status})`);
  };

  const handleCreateAndSendTransmittal = async () => {
    const id = activeProject?.id ?? projectIdInput;
    if (!id) return;
    const draft = await callApi("POST", {
      action: "create-transmittal",
      projectId: id,
      subject: "Tender Drawing Issue",
      packageName: "Tender-Package-Rev2.txt",
      packageContent: `Confirmed package for ${id}`,
      recipients: [{ name: "Consultant Reviewer", email: "reviewer@partner.example", organization: "Partner Eng", accessLevel: "read-only" }],
    });
    if (draft.status !== 201) {
      setDownloadStatus(`Draft failed (${draft.status}): ${draft.data.error}`);
      return;
    }
    const sent = await callApi("POST", { action: "send-transmittal", transmittalId: draft.data.transmittal.transmittalId });
    if (sent.status === 200) {
      setLastDownloadToken(sent.data.issued.downloadToken);
      setDownloadStatus(`Issued durable receipt ${sent.data.issued.receiptId} (${sent.data.issued.receiptSha256.slice(0, 12)})`);
      const list = await callApi("GET", "action=transmittals");
      if (list.status === 200) setTransmittals(list.data.transmittals);
    }
  };

  const handleTestDownload = async () => {
    if (!lastDownloadToken) return;
    const res = await callApi("GET", `action=download&token=${encodeURIComponent(lastDownloadToken)}`);
    setDownloadStatus(res.status === 200 ? `Downloaded (${res.status}): ${res.data.text}` : `Download refused (${res.status}): ${res.data.code}`);
  };

  const handleRevokeDownload = async () => {
    if (!lastDownloadToken) return;
    const res = await callApi("POST", { action: "revoke-download-link", downloadToken: lastDownloadToken });
    setDownloadStatus(res.status === 200 ? "Download link revoked." : `Revoke failed (${res.status})`);
  };

  const handleLoadActivity = async () => {
    const res = await callApi("GET", "action=activity");
    if (res.status === 200 && res.data.ok) {
      setActivityLogs(res.data.logs);
    }
    const g = await callApi("GET", "action=guest-packages");
    if (g.status === 200 && g.data.ok) {
      setGuestPackages(g.data.packages);
    }
  };

  return (
    <section
      className="workspace-accounts-panel"
      data-workspace-accounts-panel="true"
      style={{ marginTop: "14px", paddingTop: "12px", borderTop: "1px solid var(--border-subtle, #334155)", maxWidth: "100%", overflowWrap: "anywhere" }}
    >
      <h3>Organization accounts, RBAC, sync &amp; transmittals</h3>
      <p data-ws-status="true" role="status">{statusMsg}</p>

      <div style={{ display: "grid", gap: "8px", maxWidth: "100%" }}>
        <div className="settings-actions" style={{ flexWrap: "wrap", gap: "6px" }}>
          <input aria-label="Organization name" value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Organization" />
          <input aria-label="Account email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
          <input aria-label="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Name" />
          <input aria-label="Account password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
          <input aria-label="MFA TOTP code" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} placeholder="6-digit TOTP (if MFA)" />
          <label>
            <input type="checkbox" checked={requireMfa} onChange={(e) => setRequireMfa(e.target.checked)} /> Require org MFA
          </label>
        </div>

        <div className="settings-actions" style={{ flexWrap: "wrap", gap: "6px" }}>
          <button type="button" className="pill" data-ws-action="create-org" onClick={handleCreateOrg}>Create workspace</button>
          <button type="button" className="pill" data-ws-action="sign-in" onClick={handleSignIn}>Sign in</button>
          <button type="button" className="pill" data-ws-action="sign-out" onClick={handleSignOut}>Sign out</button>
          <button type="button" className="pill" data-ws-action="refresh-session" onClick={refreshSession}>Check session</button>
        </div>

        {session && (
          <div data-ws-session-card="true" data-ws-org-id={session.orgId} data-ws-role={session.role}>
            <strong>{session.orgName}</strong> · {session.displayName} ({session.email}) · Role: <code>{session.role}</code> · Team: {session.team}
            {mfaSecret && (
              <div data-ws-mfa-info="true">
                MFA enrolled · Recovery codes: {recoveryCodes.length}
              </div>
            )}
          </div>
        )}

        <div className="settings-actions" style={{ flexWrap: "wrap", gap: "6px" }}>
          <input aria-label="Invite email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="Staff email" />
          <select aria-label="Invite role" value={inviteRole} onChange={(e) => setInviteRole(e.target.value as any)}>
            <option value="viewer">viewer</option>
            <option value="estimator">estimator</option>
            <option value="engineer">engineer</option>
            <option value="admin">admin</option>
            <option value="guest">guest</option>
          </select>
          <button type="button" className="pill" data-ws-action="create-invite" onClick={handleInvite}>Issue invite</button>
          <input aria-label="Invite token" value={lastInviteToken} onChange={(e) => setLastInviteToken(e.target.value)} placeholder="Invite token" />
          <input aria-label="Invitee name" value={acceptName} onChange={(e) => setAcceptName(e.target.value)} placeholder="Invitee name" />
          <button type="button" className="pill" data-ws-action="accept-invite" onClick={handleAcceptInvite}>Accept invite</button>
        </div>

        <div className="settings-actions" style={{ flexWrap: "wrap", gap: "6px" }}>
          <input aria-label="Workspace project name" value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="Project name" />
          <input aria-label="Revision note" value={projectNote} onChange={(e) => setProjectNote(e.target.value)} placeholder="Revision note" />
          <input aria-label="Workspace project ID" value={projectIdInput} onChange={(e) => setProjectIdInput(e.target.value)} placeholder="Project ID" />
          <button type="button" className="pill" data-ws-action="create-project" onClick={handleCreateProject}>Create synced project</button>
          <button type="button" className="pill" data-ws-action="save-revision" onClick={handleSaveRevision}>Save confirmed rev</button>
          <button type="button" className="pill" data-ws-action="load-project" onClick={handleLoadProject}>Load project</button>
          <button type="button" className="pill" data-ws-action="approve-engineering" onClick={handleApproveEngineering}>Approve engineering</button>
          <button type="button" className="pill" data-ws-action="export-csv" onClick={handleExportCsv}>Export CSV</button>
        </div>

        {activeProject && (
          <div data-ws-project-card="true" data-ws-project-id={activeProject.id} data-ws-project-rev={activeProject.revision} data-ws-rates-visible={String(activeProject.ratesVisible)}>
            <strong>{activeProject.name}</strong> (rev {activeProject.revision} · sha {activeProject.payloadSha256.slice(0, 12)}) ·
            Rates: {activeProject.ratesVisible ? `${activeProject.rates[0]?.unitRateCents ?? 0}c` : "Restricted (hidden)"} ·
            Engineering: {activeProject.engineeringApprovedBy ?? "Pending"}
          </div>
        )}
        {csvPreview && (
          <pre data-ws-csv-preview="true" style={{ fontSize: "11px", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{csvPreview}</pre>
        )}

        <div className="settings-actions" style={{ flexWrap: "wrap", gap: "6px" }}>
          <button type="button" className="pill" data-ws-action="grant-connector" onClick={handleGrantConnector}>Grant connector (read:drawings)</button>
          <button type="button" className="pill" data-ws-action="test-connector-allow" onClick={() => handleTestConnector("read:drawings")}>Test read:drawings</button>
          <button type="button" className="pill" data-ws-action="test-connector-deny" onClick={() => handleTestConnector("write:pricing")}>Test write:pricing</button>
          <button type="button" className="pill" data-ws-action="revoke-connector" onClick={handleRevokeConnector}>Revoke connector</button>
        </div>
        {connectorStatus && <p data-ws-connector-status="true">{connectorStatus}</p>}

        <div className="settings-actions" style={{ flexWrap: "wrap", gap: "6px" }}>
          <button type="button" className="pill" data-ws-action="send-transmittal" onClick={handleCreateAndSendTransmittal}>Send transmittal + durable receipt</button>
          <button type="button" className="pill" data-ws-action="test-download" onClick={handleTestDownload}>Fetch download link</button>
          <button type="button" className="pill" data-ws-action="revoke-download" onClick={handleRevokeDownload}>Revoke download link</button>
          <button type="button" className="pill" data-ws-action="load-activity" onClick={handleLoadActivity}>Refresh activity &amp; shares</button>
        </div>
        {downloadStatus && <p data-ws-download-status="true">{downloadStatus}</p>}
        {transmittals.length > 0 && (
          <ul data-ws-transmittals="true">
            {transmittals.map((t) => (
              <li key={t.transmittalId}>
                {t.subject} [{t.status}] · Receipt: {t.receiptId ?? "none"} · Recipients: {t.recipients.map((r) => `${r.name} (${r.accessLevel})`).join(", ")}
              </li>
            ))}
          </ul>
        )}
        {guestPackages.length > 0 && (
          <ul data-ws-guest-packages="true">
            {guestPackages.map((g) => (
              <li key={g.shareId}>{g.packageName}: {g.packageContent}</li>
            ))}
          </ul>
        )}
        {activityLogs.length > 0 && (
          <p data-ws-activity-count={activityLogs.length}>Activity log entries: {activityLogs.length}</p>
        )}
      </div>
    </section>
  );
}
