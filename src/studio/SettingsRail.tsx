import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { Expand, Minimize, X, UserRound } from "lucide-react";
import { useStudio } from "./store";
import { RAIL_WIDTHS_CHANGED_EVENT, DEFAULT_RAILS, RAIL_LAYOUT_KEY, readRailWidths } from "./railLayout";
import { useCurrentUserState } from "../lib/auth/use-current-user";
import { authEnabled, signOut } from "../lib/auth/client";
import { getDiscipline, listDisciplines } from "../lib/disciplines";
import { UnitChoice } from "./UnitChoice";
import { useBillableHours } from "./billing/billableHoursStore";

const FramingSettingsSection = lazy(() =>
  import("./FramingSettings").then((mod) => ({ default: mod.FramingSettingsSection })),
);
import { AboutBuildSection } from "./AboutBuildSection";
import { AdminVerificationPanel } from "./AdminVerificationPanel";
import { ROLE_PRESETS, loadRolePreset, saveRolePreset, type RolePreset } from "./rolePreset";
import {
  TERMINOLOGY_KEYS,
  TERMINOLOGY_PROFILES,
  getTerminologyProfile,
  loadTerminologyProfile,
  saveTerminologyProfile,
  type TerminologyProfileId,
} from "./terminology";
import { clearLastPanes } from "./lastPane";
import {
  AI_DATA_FLOW_STATEMENT,
  isProjectAiOff,
  setProjectAiOff,
  subscribeAiPrivacy,
} from "./aiPrivacy";
import { checkReferenceRows, type ReferenceRowProblem } from "./formChecks";
import { FormProblems } from "./FormProblems";
import {
  emptyReferencePriceSheet,
  persistReferencePriceSheet,
  ReferenceRatesNotSavedError,
  readReferencePriceSheet,
  type ReferencePriceSheet,
  type ReferencePriceSheetSession,
} from "./pricing/referencePriceSheet";

export type SettingsSection =
  "Appearance" | "Layout" | "Measurement" | "Framing" | "Discipline" | "Price sheets" | "Administration" | "Account" | "About this build";
export function AccountButton({ onClick }: { onClick: () => void }) {
  const { user, isPending } = useCurrentUserState();
  // #183: Never display a broken "Log in" button when cloud accounts / auth are disabled.
  if (!authEnabled) return null;
  const real = user && !user.isDevFallback ? user : null;
  return (
    <button
      className="account-button"
      onClick={onClick}
      aria-label={real ? "Your account" : "Log in"}
    >
      <span className="account-avatar">
        {real?.primaryEmail?.[0]?.toUpperCase() ?? <UserRound size={15} />}
      </span>
      <span>{isPending ? "Account…" : (real?.primaryEmail ?? "Log in")}</span>
    </button>
  );
}

export function SettingsRail({
  section,
  setSection,
  onClose,
  onOpenPlan,
}: {
  section: SettingsSection;
  setSection: (s: SettingsSection) => void;
  onClose: () => void;
  onOpenPlan: () => void;
}) {
  const s = useStudio(),
    { user } = useCurrentUserState();
  const discipline = getDiscipline(s.discipline);
  const real = user && !user.isDevFallback ? user : null;
  const settingsProjectId = s.job.id;
  const projectWorkspaceSettingsReady =
    s.workspaceSettingsProjectId === settingsProjectId &&
    s.persistenceHydrated &&
    !s.persistenceRecoveryBlocked &&
    s.hydrationStatus === "ready";
  const [error, setError] = useState("");
  const [widths, setWidths] = useState(DEFAULT_RAILS);
  const [rolePreset, setRolePreset] = useState<RolePreset>(() => loadRolePreset());
  /** False when the browser would not keep the last "where the app opens" choice: it holds for this visit only. */
  const [roleKept, setRoleKept] = useState(true);
  const [terminology, setTerminology] = useState<TerminologyProfileId>(() => loadTerminologyProfile());
  const [terminologyKept, setTerminologyKept] = useState(true);
  const aiOff = useSyncExternalStore(
    subscribeAiPrivacy,
    () => isProjectAiOff(settingsProjectId),
    () => false,
  );
  const [aiOffKept, setAiOffKept] = useState(true);
  const billableSettings = useBillableHours((state) => state.settings);
  const updateBillableSettings = useBillableHours((state) => state.updateSettings);
  useEffect(() => { setAiOffKept(true); }, [settingsProjectId]);
  useEffect(() => {
    try { setWidths(readRailWidths(localStorage.getItem(RAIL_LAYOUT_KEY))); } catch { /* defaults */ }
    const update = (event: Event) => setWidths(readRailWidths(JSON.stringify((event as CustomEvent).detail)));
    window.addEventListener(RAIL_WIDTHS_CHANGED_EVENT, update);
    return () => window.removeEventListener(RAIL_WIDTHS_CHANGED_EVENT, update);
  }, []);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  const resize = (side: "left" | "right", value: number) => {
    const next = { ...widths, [side]: value };
    setWidths(next);
    window.dispatchEvent(new CustomEvent("xray:rail-layout", { detail: next }));
  };
  const wide = widths.right > DEFAULT_RAILS.right;
  return (
    <aside className="workspace-settings" data-wide={wide} aria-label="Settings">
      <header>
        <div>
          <span className="kicker">Workspace configuration</span>
          <h2>Settings</h2>
        </div>
        <button
          className="pill"
          aria-label={wide ? "Narrow settings" : "Expand settings"}
          onClick={() => resize("right", wide ? DEFAULT_RAILS.right : 600)}
        >
          {wide ? <Minimize size={16} /> : <Expand size={16} />}
        </button>
        <button className="pill" aria-label="Close settings" onClick={onClose}>
          <X size={16} />
        </button>
      </header>
      <nav aria-label="Settings sections">
        {(
          [
            "Appearance",
            "Layout",
            "Measurement",
            "Framing",
            "Discipline",
            "Price sheets",
            "Administration",
            ...(authEnabled ? (["Account"] as const) : []),
            "About this build",
          ] as SettingsSection[]
        ).map((name) => (
          <button
            key={name}
            aria-pressed={section === name}
            onClick={() => {
              setSection(name);
              if (name === "Price sheets") resize("right", 600);
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      <div className="settings-content">
        {s.workspaceSettingsSaveError && (
          <p role="alert" data-testid="settings-save-warning">
            Your last choice shows for this visit only and will not be there after a reload. {s.workspaceSettingsSaveError}
          </p>
        )}
        {section === "Appearance" && (
          <>
            <h3>Themes & model appearance</h3>
            <p>Set the workspace colour scheme.</p>
            <div className="settings-actions">
              <button
                className="pill"
                aria-pressed={s.skin === "paper"}
                disabled={!projectWorkspaceSettingsReady}
                onClick={() => s.setSkin("paper", settingsProjectId)}
              >
                Cream
              </button>
              <button
                className="pill"
                aria-pressed={s.skin === "navy"}
                disabled={!projectWorkspaceSettingsReady}
                onClick={() => s.setSkin("navy", settingsProjectId)}
              >
                Charcoal
              </button>
            </div>
            {!projectWorkspaceSettingsReady && <p role="status">Loading workspace appearance for this project…</p>}
            <p>
              Solid-model colours, lighting, background effects and wire settings are available in
              the model’s Visual settings.
            </p>
            <button
              className="pill"
              onClick={() => {
                s.setPane("model");
                onClose();
              }}
            >
              Open model appearance
            </button>
            <h3 style={{ marginTop: "18px" }}>Billable hours &amp; proof logs</h3>
            <p>
              Automatically tracks active project hours, stops after 15 minutes of inactivity, and saves per-project backend logs on this device.
            </p>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <input
                type="checkbox"
                data-testid="settings-billable-visible"
                checked={billableSettings.visible}
                onChange={(e) => updateBillableSettings({ visible: e.target.checked })}
              />
              <span>Show Billable Hours tracker in the bottom-right footer</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <input
                type="checkbox"
                checked={billableSettings.captureProofEvery20m}
                onChange={(e) => updateBillableSettings({ captureProofEvery20m: e.target.checked })}
              />
              <span>Embed a workspace proof screenshot every 20 minutes</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <input
                type="checkbox"
                checked={billableSettings.allowConcurrentAutopilot}
                onChange={(e) => updateBillableSettings({ allowConcurrentAutopilot: e.target.checked })}
              />
              <span>Allow concurrent multi-project &amp; multi-customer billing in Autopilot mode</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <input
                type="checkbox"
                checked={billableSettings.includeRatesInExports}
                onChange={(e) => updateBillableSettings({ includeRatesInExports: e.target.checked })}
              />
              <span>Include hourly rates in exports &amp; handoffs (off = hours &amp; proof only for supervisors / CRM)</span>
            </label>
          </>
        )}
        {section === "About this build" && <AboutBuildSection />}
        {section === "Layout" && (
          <>
            <h3>Where the app opens</h3>
            <p>Pick the screen you work in most. This only chooses where the app opens: every screen stays available and your project is the same one.</p>
            <div className="settings-actions" role="group" aria-label="Role preset">
              {ROLE_PRESETS.map((preset) => (
                <button key={preset.id} className="pill" aria-pressed={rolePreset === preset.id} title={preset.detail}
                  onClick={() => { setRolePreset(preset.id); saveRolePreset(preset.id); clearLastPanes(localStorage); setRoleKept(loadRolePreset() === preset.id); }}>{preset.label}</button>
              ))}
            </div>
            <p role="status">{ROLE_PRESETS.find((preset) => preset.id === rolePreset)?.detail} {roleKept
              ? "Kept on this device for this browser profile; there are no accounts yet."
              : `This choice is for this visit only: this browser could not keep it, so after a reload the app will open on ${ROLE_PRESETS[0].opensOn} again. Free some space (for example delete old projects or backups) and choose it again.`}</p>
            <h3>Menu widths</h3>
            <p>Drag either inner menu edge, or set its default width here.</p>
            {(["left", "right"] as const).map((side) => (
              <label key={side}>
                {side === "left" ? "Left menu" : "Right menu"}
                <input
                  type="range"
                  aria-label={`${side} menu width`}
                  min={side === "left" ? 200 : 320}
                  max={side === "left" ? 440 : 600}
                  value={widths[side]}
                  onChange={(e) => resize(side, Number(e.target.value))}
                />
                <output>{widths[side]} px</output>
              </label>
            ))}
            <button
              className="pill"
              onClick={() => {
                setWidths(DEFAULT_RAILS);
                window.dispatchEvent(
                  new CustomEvent("xray:rail-layout", { detail: DEFAULT_RAILS }),
                );
              }}
            >
              Reset menu widths
            </button>
            <p>
              The bottom diagnostics header can be dragged upward, clicked to open, and clicked
              again to collapse.
            </p>
          </>
        )}
        {section === "Measurement" && (
          <>
            <UnitChoice />
            <h3>Drawing controls</h3>
            <label>
              <input
                type="checkbox"
                checked={s.snappingEnabled}
                disabled={!projectWorkspaceSettingsReady}
                onChange={() => s.toggleSnapping(settingsProjectId)}
              />
              Snap to vectors
            </label>
            <label>
              <input
                type="checkbox"
                checked={s.showSrc}
                disabled={!projectWorkspaceSettingsReady}
                onChange={() => s.toggle("showSrc", settingsProjectId)}
              />
              Show source vectors
            </label>
            <label>
              <input
                type="checkbox"
                checked={s.showMan}
                disabled={!projectWorkspaceSettingsReady}
                onChange={() => s.toggle("showMan", settingsProjectId)}
              />
              Show manual markups
            </label>
            {!projectWorkspaceSettingsReady && <p role="status">Loading drawing controls for this project…</p>}
            <button
              className="pill"
              onClick={() => {
                s.setPane("measure");
                onClose();
              }}
            >
              Open calibration & measurement
            </button>
            <p>
              Scale is calibrated against each drawing. Changing display settings never changes its
              measured dimensions.
            </p>
          </>
        )}
        {section === "Framing" && (
          <Suspense fallback={<p role="status">Loading framing settings…</p>}>
            <FramingSettingsSection />
          </Suspense>
        )}
        {section === "Discipline" && (
          <>
            <h3>Takeoff discipline</h3>
            <p>Choose which trade pack guides the takeoff. Auto-detect runs each registered pack that matches the drawing.</p>
            <div className="settings-discipline-options" role="group" aria-label="Takeoff discipline">
              {listDisciplines().map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="pill"
                  aria-pressed={s.discipline === item.id}
                  title={`${item.audience} — ${item.blurb}`}
                  onClick={() => s.setDiscipline(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="settings-discipline-summary"><strong>{discipline.audience}</strong><br />{discipline.blurb}</p>
            <h3>Terminology &amp; localization</h3>
            <p>Choose regional or trade display labels. Display labels only: stored project data, schema keys, quantities and exports remain identical.</p>
            <div className="settings-discipline-options" role="group" aria-label="Terminology dialect" data-terminology-profile={terminology}>
              {TERMINOLOGY_PROFILES.map((profile) => (
                <button
                  key={profile.id}
                  type="button"
                  className="pill"
                  aria-pressed={terminology === profile.id}
                  title={`${profile.region} — ${profile.detail}`}
                  onClick={() => {
                    setTerminology(profile.id);
                    const saved = saveTerminologyProfile(profile.id);
                    setTerminologyKept(saved && loadTerminologyProfile() === profile.id);
                  }}
                >
                  {profile.label}
                </button>
              ))}
            </div>
            <p role="status" data-terminology-status>
              <strong>{getTerminologyProfile(terminology).region}</strong>: {getTerminologyProfile(terminology).detail}{" "}
              {terminologyKept ? "Saved on this device; project data unchanged." : "Could not persist in browser storage."}
            </p>
            <dl className="settings-terminology-preview" data-terminology-preview={terminology}>
              {TERMINOLOGY_KEYS.map((key) => (
                <div key={key}>
                  <dt>{getTerminologyProfile("standard").terms[key]}</dt>
                  <dd>{getTerminologyProfile(terminology).terms[key]}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        {section === "Price sheets" && <PriceSheets projectId={s.job.id} />}
        {section === "Administration" && (
          <>
            <h3>{AI_DATA_FLOW_STATEMENT.title}</h3>
            <div
              data-testid="ai-privacy-card"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                padding: "12px",
                borderRadius: "8px",
                border: "1px solid var(--color-line)",
                background: "var(--color-card)",
              }}
            >
              <label>
                <input
                  type="checkbox"
                  data-testid="project-ai-off-toggle"
                  aria-label="Turn AI off for this project"
                  checked={aiOff}
                  onChange={(e) => {
                    const next = e.target.checked;
                    const saved = setProjectAiOff(settingsProjectId, next);
                    setAiOffKept(saved && isProjectAiOff(settingsProjectId) === next);
                  }}
                />
                <span>
                  <strong>AI off for this project</strong> (local-only mode)
                </span>
              </label>
              <p role="status" data-testid="project-ai-off-status" style={{ margin: 0, color: "var(--color-ink)" }}>
                {aiOff
                  ? "AI is OFF for this project. Zero drawing or project bytes leave this machine for any AI service."
                  : "AI is ON for this project. Drawing or project data is sent only when you invoke an AI feature."}
                {!aiOffKept ? " Browser storage could not save this choice." : ""}
              </p>
              <div
                data-testid="ai-data-flow-statement"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  paddingTop: "8px",
                  borderTop: "1px solid var(--color-line)",
                }}
              >
                <strong style={{ fontSize: "13px", color: "var(--color-ink)" }}>Data-flow statement</strong>
                <p style={{ margin: 0 }}>{AI_DATA_FLOW_STATEMENT.summary}</p>
                <p style={{ margin: 0 }}>{AI_DATA_FLOW_STATEMENT.whenAiOn}</p>
                <ul style={{ margin: 0, paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "6px", color: "var(--color-muted)", lineHeight: 1.55 }}>
                  {AI_DATA_FLOW_STATEMENT.providers.map((provider) => (
                    <li key={provider.name}>
                      <strong style={{ color: "var(--color-ink)" }}>{provider.name}:</strong> {provider.uses}
                    </li>
                  ))}
                </ul>
                <p style={{ margin: 0 }}>{AI_DATA_FLOW_STATEMENT.localOnlyNote}</p>
              </div>
            </div>
            <h3>Project & diagnostics</h3>
            <p>
              Saved work: {s.hydrationStatus}. Source: {s.activePlanBinary?.name ?? "No plan open"}.
            </p>
            <AdminVerificationPanel />
            <div className="settings-actions">
              <button className="pill" onClick={onOpenPlan}>
                Open plan
              </button>
              <button className="pill" onClick={() => { s.toggle("capsOpen"); onClose(); }}>
                Capabilities & live checklist
              </button>
              <button
                className="pill"
                onClick={() => {
                  s.setPane("proof");
                  onClose();
                }}
              >
                Evidence & proof
              </button>
              <button
                className="pill"
                onClick={() => {
                  s.setPane("components");
                  onClose();
                }}
              >
                Material import & backups
              </button>
            </div>
            <p>
              Organization permissions and shared administration require a connected account
              service.
            </p>
          </>
        )}
        {section === "Account" && (
          <>
            <h3>{real ? "Your account" : "Log in to X-Ray"}</h3>
            <div className="settings-account-card">
              <span className="account-avatar">
                <UserRound size={20} />
              </span>
              <strong>{real?.primaryEmail ?? "Not signed in"}</strong>
            </div>
            {real ? (
              <button
                className="pill"
                onClick={() => void signOut().catch((e) => setError(String(e)))}
              >
                Log out
              </button>
            ) : (
              <p>
                {authEnabled
                  ? "Account sign-in is awaiting its configured provider."
                  : "This desktop workspace has no connected account service yet. Your plans remain saved on this device. Email sign-in will be available once the account service is connected."}
              </p>
            )}
            {error && <p role="alert">{error}</p>}
          </>
        )}
      </div>
    </aside>
  );
}

type PriceRow = ReferencePriceSheet["rows"][number];
type PriceSheetUiState = { session: ReferencePriceSheetSession; status: string };
function PriceSheets({ projectId }: { projectId: string }) {
  const [state, setState] = useState<PriceSheetUiState | null>(null);
  // What the last press of Save price sheet refused, by line and box. Typing in any line clears it: a refusal belongs to what was typed when it was shown.
  const [refused, setRefused] = useState<ReferenceRowProblem[]>([]);
  const invalid = (row: number, field: ReferenceRowProblem["field"]) => refused.some((p) => p.row === row && p.field === field) || undefined;
  // Rendering is synchronous, while the storage read is an effect. Keep the
  // old state hidden during that handoff rather than momentarily showing A's
  // rates in B's settings panel.
  const current = state?.session.projectId === projectId ? state : null;
  const session = current?.session ?? null;
  const value = session?.value ?? emptyReferencePriceSheet();
  const { rows, currency } = value;
  const status = current?.status ?? (session ? "" : "Loading project reference rates…");
  const unavailable = session === null || session.blocked;
  useEffect(() => {
    let active = true;
    const loaded = readReferencePriceSheet(localStorage, projectId);
    if (active) setState({ session: loaded, status: loaded.error ?? "" });
    return () => { active = false; };
  }, [projectId]);
  const update = (change: (value: ReferencePriceSheet) => ReferencePriceSheet) => {
    setRefused([]);
    setState(previous => !previous || previous.session.projectId !== projectId ? previous : {
      session: { ...previous.session, value: change(previous.session.value) }, status: "",
    });
  };
  const save = () => {
    const found = checkReferenceRows(rows);
    if (found.length) {
      setRefused(found);
      setState(previous => !previous || previous.session.projectId !== projectId ? previous : { ...previous, status: "" });
      return;
    }
    // The global store check protects a click captured on the outgoing panel
    // before React removes it during a project switch.
    if (useStudio.getState().job.id !== projectId || !session || session.blocked) return;
    try {
      const saved = persistReferencePriceSheet(localStorage, session, { currency, rows });
      if (useStudio.getState().job.id !== projectId) return;
      setState(previous => !previous || previous.session.projectId !== projectId ? previous : { session: saved, status: "Project reference rates saved on this device." });
    } catch (error) {
      // A full browser and a newer copy in another window are different problems with different next steps: say which one it was.
      const why = error instanceof ReferenceRatesNotSavedError ? error.message : "Could not save. Your previous project reference rates are preserved.";
      setState(previous => !previous || previous.session.projectId !== projectId ? previous : { ...previous, status: why });
    }
  };
  return (
    <>
      <h3>Reference price sheet</h3>
      <p>
        Maintain supplier rates for this project. These reference rates are not automatically applied to
        takeoff quantities or quotes.
      </p>
      <label>
        Currency
        <select
          value={currency}
          disabled={unavailable}
          onChange={(e) => {
            update(value => ({ ...value, currency: e.target.value as ReferencePriceSheet["currency"] }));
          }}
        >
          {["AUD", "NZD", "USD", "GBP", "EUR"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <div className="settings-price-list">
        {rows.map((r, i) => (
          <div key={r.id}>
            <input
              aria-label={`Description ${i + 1}`}
              aria-invalid={invalid(i, "description")}
              aria-describedby={invalid(i, "description") ? "price-sheet-problems" : undefined}
              placeholder="Material or service"
              maxLength={200}
              value={r.description}
              disabled={unavailable}
              onChange={(e) => {
                update(value => ({ ...value, rows: value.rows.map((v) => (v.id === r.id ? { ...v, description: e.target.value } : v)) }));
              }}
            />
            <input
              aria-label={`Unit ${i + 1}`}
              aria-invalid={invalid(i, "unit")}
              aria-describedby={invalid(i, "unit") ? "price-sheet-problems" : undefined}
              placeholder="m, m², each"
              maxLength={30}
              value={r.unit}
              disabled={unavailable}
              onChange={(e) => {
                update(value => ({ ...value, rows: value.rows.map((v) => (v.id === r.id ? { ...v, unit: e.target.value } : v)) }));
              }}
            />
            <input
              aria-label={`Rate ${i + 1}`}
              aria-invalid={invalid(i, "rate")}
              aria-describedby={invalid(i, "rate") ? "price-sheet-problems" : undefined}
              type="number"
              min="0"
              step="0.01"
              value={r.rate}
              disabled={unavailable}
              onChange={(e) => {
                update(value => ({ ...value, rows: value.rows.map((v) => (v.id === r.id ? { ...v, rate: e.target.value } : v)) }));
              }}
            />
            <button
              className="pill"
              aria-label={`Remove rate ${i + 1}`}
              disabled={unavailable}
              onClick={() => {
                update(value => ({ ...value, rows: value.rows.filter((v) => v.id !== r.id) }));
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="settings-actions">
        <button
          className="pill"
          disabled={unavailable || rows.length >= 1000}
          onClick={() => {
            update(value => ({ ...value, rows: [
              ...value.rows,
              { id: crypto.randomUUID(), description: "", unit: "each", rate: "" },
            ] }));
          }}
        >
          Add rate
        </button>
        <button className="pill-dark" disabled={unavailable} onClick={save}>
          Save price sheet
        </button>
      </div>
      <FormProblems id="price-sheet-problems" headline="Not saved. What you typed is still here." problems={refused.map((p) => p.message)} />
      <p role="status">{status}</p>
    </>
  );
}
