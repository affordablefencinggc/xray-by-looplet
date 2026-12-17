"""mcp_control_plane.py — Unified Control Plane for X-Ray's External Python MCP Server.

Separates the governed Control Plane (project session binding, optimistic revision checks,
G0..G5 domain gates, progressive stage scoping, professional-authority firewall, and a
tamper-evident SHA-256 hash-chained audit journal) from the stateless Python Compute Plane
(`engine.run`, `build_quote_draft`, `write_marked_pdf`, `build_scene`, `build_presentation_model`).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
import hashlib
import json
import re
import threading
from typing import Any

VALID_STAGES: tuple[str, ...] = (
    "all",
    "core",
    "site",
    "design",
    "takeoff",
    "coord",
    "cost",
    "handover",
)

STAGE_BRIEFS: dict[str, str] = {
    "all": "Full external MCP toolset active. Bind a governed session and focus a stage for strict multi-step runs.",
    "core": "Session binding, G0-G5 readiness gates, stage switching, discipline discovery, and audit journal inspection.",
    "site": "Site & survey readiness verification before spatial geometry locks.",
    "design": "3D wireframe and presentation solid-scene generation from source plans.",
    "takeoff": "Deterministic PDF takeoff, two-point calibrated takeoff, and local Needle suggestions.",
    "coord": "Engineering hold verification and coordination checks.",
    "cost": "Unpriced draft quote-line mapping (rate/amount explicitly null).",
    "handover": "Atomic marked-up PDF publication and handover audit verification.",
}

TOOL_STAGE_MAP: dict[str, str] = {
    "engine_info": "core",
    "list_disciplines": "core",
    "bind_project_session": "core",
    "update_session_gates": "core",
    "read_gate_status": "core",
    "switch_stage": "core",
    "read_audit_journal": "core",
    "run_takeoff": "takeoff",
    "run_takeoff_calibrated": "takeoff",
    "needle_assist": "takeoff",
    "wireframe_scene": "design",
    "solid_scene": "design",
    "quote_draft": "cost",
    "marked_pdf": "handover",
}

_FORBIDDEN_AUTHORITY_RE = re.compile(
    r"(^|_)(approve|sign_off|certify|issue_quote|send_quote|release_hold|stamp)(_|$)",
    re.IGNORECASE,
)

GENESIS_HASH = "0" * 64


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _canonical_sha256(payload: Any) -> str:
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


class GateBlockedError(ValueError):
    """Raised when a governed MCP control-plane gate blocks tool execution."""

    def __init__(self, packet: dict[str, Any]):
        self.packet = packet
        super().__init__(json.dumps(packet, sort_keys=True))


@dataclass
class AuditEntry:
    seq: int
    ts: str
    tool: str
    stage: str
    project_id: str | None
    project_revision: int | None
    args_sha256: str
    outcome: str
    blocked_by: str | None
    prev_hash: str
    entry_hash: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "seq": self.seq,
            "ts": self.ts,
            "tool": self.tool,
            "stage": self.stage,
            "projectId": self.project_id,
            "projectRevision": self.project_revision,
            "argsSha256": self.args_sha256,
            "outcome": self.outcome,
            "blockedBy": self.blocked_by,
            "prevHash": self.prev_hash,
            "entryHash": self.entry_hash,
        }


class AuditJournal:
    """Append-only SHA-256 hash-chained audit journal for external MCP invocations."""

    def __init__(self, max_entries: int = 500):
        self._lock = threading.Lock()
        self._entries: list[AuditEntry] = []
        self._max_entries = max_entries

    def append(
        self,
        *,
        tool: str,
        stage: str,
        project_id: str | None,
        project_revision: int | None,
        args: dict[str, Any],
        outcome: str,
        blocked_by: str | None = None,
    ) -> AuditEntry:
        with self._lock:
            seq = len(self._entries) + 1
            prev_hash = self._entries[-1].entry_hash if self._entries else GENESIS_HASH
            ts = _utc_now()
            args_sha256 = _canonical_sha256(args)
            body = {
                "seq": seq,
                "ts": ts,
                "tool": tool,
                "stage": stage,
                "project_id": project_id,
                "project_revision": project_revision,
                "args_sha256": args_sha256,
                "outcome": outcome,
                "blocked_by": blocked_by,
                "prev_hash": prev_hash,
            }
            entry_hash = _canonical_sha256(body)
            entry = AuditEntry(
                seq=seq,
                ts=ts,
                tool=tool,
                stage=stage,
                project_id=project_id,
                project_revision=project_revision,
                args_sha256=args_sha256,
                outcome=outcome,
                blocked_by=blocked_by,
                prev_hash=prev_hash,
                entry_hash=entry_hash,
            )
            self._entries.append(entry)
            if len(self._entries) > self._max_entries:
                self._entries = self._entries[-self._max_entries :]
            return entry

    def verify(self) -> tuple[bool, str | None]:
        """Recompute every SHA-256 chain link; returns (True, None) iff untampered."""
        with self._lock:
            expected_prev = GENESIS_HASH
            for idx, entry in enumerate(self._entries):
                if idx == 0 and entry.seq > 1:
                    expected_prev = entry.prev_hash
                if entry.prev_hash != expected_prev:
                    return False, f"Hash chain break at seq {entry.seq}: prev_hash mismatch."
                body = {
                    "seq": entry.seq,
                    "ts": entry.ts,
                    "tool": entry.tool,
                    "stage": entry.stage,
                    "project_id": entry.project_id,
                    "project_revision": entry.project_revision,
                    "args_sha256": entry.args_sha256,
                    "outcome": entry.outcome,
                    "blocked_by": entry.blocked_by,
                    "prev_hash": entry.prev_hash,
                }
                recomputed = _canonical_sha256(body)
                if recomputed != entry.entry_hash:
                    return False, f"Tampered audit entry detected at seq {entry.seq}."
                expected_prev = entry.entry_hash
            return True, None

    def snapshot(self, limit: int = 25) -> dict[str, Any]:
        valid, error = self.verify()
        with self._lock:
            bounded = max(1, min(int(limit), 200))
            entries = [e.to_dict() for e in self._entries[-bounded:]]
            total = len(self._entries)
        return {
            "version": "xray.mcp-audit/1",
            "chainValid": valid,
            "chainError": error,
            "totalEntries": total,
            "entries": entries,
        }

    def clear(self) -> None:
        with self._lock:
            self._entries.clear()


@dataclass
class GovernedSession:
    bound: bool = False
    strict_gates: bool = False
    project_id: str | None = None
    project_revision: int = 1
    active_stage: str = "all"
    survey_signed: bool = False
    open_engineering_holds: int = 0
    unresolved_scope_count: int = 0
    locked_calibrations: int = 0
    authored_walls: int = 0
    recovery_blocked: bool = False
    bound_pdf_hashes: dict[str, str] = field(default_factory=dict)


class McpControlPlane:
    """Single governed MCP control plane shared by all external Python MCP tools."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.session = GovernedSession()
        self.journal = AuditJournal()

    def reset(self) -> None:
        with self._lock:
            self.session = GovernedSession()
            self.journal.clear()

    def bind_session(
        self,
        *,
        project_id: str,
        project_revision: int = 1,
        strict_gates: bool = True,
        survey_signed: bool = False,
        open_engineering_holds: int = 0,
        unresolved_scope_count: int = 0,
        locked_calibrations: int = 0,
        authored_walls: int = 0,
        recovery_blocked: bool = False,
    ) -> dict[str, Any]:
        if not isinstance(project_id, str) or not project_id.strip():
            raise ValueError("project_id must be a non-empty string.")
        if type(project_revision) is not int or project_revision < 1:
            raise ValueError("project_revision must be a positive integer.")
        if any(
            type(v) is not int or v < 0
            for v in (open_engineering_holds, unresolved_scope_count, locked_calibrations, authored_walls)
        ):
            raise ValueError("Gate counts must be non-negative integers.")
        with self._lock:
            self.session = GovernedSession(
                bound=True,
                strict_gates=bool(strict_gates),
                project_id=project_id.strip(),
                project_revision=project_revision,
                active_stage=self.session.active_stage,
                survey_signed=bool(survey_signed),
                open_engineering_holds=open_engineering_holds,
                unresolved_scope_count=unresolved_scope_count,
                locked_calibrations=locked_calibrations,
                authored_walls=authored_walls,
                recovery_blocked=bool(recovery_blocked),
            )
        gates = self.evaluate_gates()
        self.journal.append(
            tool="bind_project_session",
            stage=self.session.active_stage,
            project_id=self.session.project_id,
            project_revision=self.session.project_revision,
            args={"project_id": self.session.project_id, "project_revision": project_revision, "strict_gates": strict_gates},
            outcome="allowed",
        )
        return {
            "bound": True,
            "strictGates": self.session.strict_gates,
            "projectId": self.session.project_id,
            "projectRevision": self.session.project_revision,
            "activeStage": self.session.active_stage,
            "gates": gates,
        }

    def update_gates(
        self,
        *,
        expected_revision: int | None = None,
        survey_signed: bool | None = None,
        open_engineering_holds: int | None = None,
        unresolved_scope_count: int | None = None,
        locked_calibrations: int | None = None,
        authored_walls: int | None = None,
        recovery_blocked: bool | None = None,
    ) -> dict[str, Any]:
        with self._lock:
            if not self.session.bound:
                raise ValueError("Bind a project session first with bind_project_session.")
            if expected_revision is not None and expected_revision != self.session.project_revision:
                raise GateBlockedError({
                    "status": "blocked-by-gate",
                    "blockedBy": "G0_IDENTITY",
                    "severity": "BLOCK",
                    "requestedTool": "update_session_gates",
                    "reason": f"Stale revision: expected {expected_revision}, active session is {self.session.project_revision}.",
                    "nextAllowedTools": ["read_gate_status"],
                })
            if survey_signed is not None:
                self.session.survey_signed = bool(survey_signed)
            if open_engineering_holds is not None:
                if type(open_engineering_holds) is not int or open_engineering_holds < 0:
                    raise ValueError("open_engineering_holds must be a non-negative integer.")
                self.session.open_engineering_holds = open_engineering_holds
            if unresolved_scope_count is not None:
                if type(unresolved_scope_count) is not int or unresolved_scope_count < 0:
                    raise ValueError("unresolved_scope_count must be a non-negative integer.")
                self.session.unresolved_scope_count = unresolved_scope_count
            if locked_calibrations is not None:
                if type(locked_calibrations) is not int or locked_calibrations < 0:
                    raise ValueError("locked_calibrations must be a non-negative integer.")
                self.session.locked_calibrations = locked_calibrations
            if authored_walls is not None:
                if type(authored_walls) is not int or authored_walls < 0:
                    raise ValueError("authored_walls must be a non-negative integer.")
                self.session.authored_walls = authored_walls
            if recovery_blocked is not None:
                self.session.recovery_blocked = bool(recovery_blocked)
            self.session.project_revision += 1
            rev = self.session.project_revision
        gates = self.evaluate_gates()
        self.journal.append(
            tool="update_session_gates",
            stage=self.session.active_stage,
            project_id=self.session.project_id,
            project_revision=rev,
            args={"project_revision": rev},
            outcome="allowed",
        )
        return {"updated": True, "projectRevision": rev, "gates": gates}

    def switch_stage(self, stage: str) -> dict[str, Any]:
        if stage not in VALID_STAGES:
            raise ValueError(f"Unknown stage '{stage}'. Choose one of: {', '.join(VALID_STAGES)}.")
        with self._lock:
            prev = self.session.active_stage
            self.session.active_stage = stage
            project_id = self.session.project_id
            rev = self.session.project_revision
        exposed = [
            name for name, st in TOOL_STAGE_MAP.items()
            if stage == "all" or st == "core" or st == stage
        ]
        gates = self.evaluate_gates()
        self.journal.append(
            tool="switch_stage",
            stage=stage,
            project_id=project_id,
            project_revision=rev,
            args={"previousStage": prev, "stage": stage},
            outcome="allowed",
        )
        return {
            "ok": True,
            "previousStage": prev,
            "activeStage": stage,
            "stageBrief": STAGE_BRIEFS[stage],
            "exposedToolCount": len(exposed),
            "exposedTools": exposed,
            "recommendedNextTools": gates["recommendedNextTools"],
        }

    def evaluate_gates(self) -> dict[str, Any]:
        with self._lock:
            s = self.session
            chain_ok, chain_err = self.journal.verify()
            g0_ok = (not s.recovery_blocked) and (s.bound or not s.strict_gates)
            g0 = {
                "id": "G0_IDENTITY",
                "status": "PASS" if g0_ok else "BLOCK",
                "reason": (
                    "Recovery blocked; resolve before mutating."
                    if s.recovery_blocked
                    else f"Project {s.project_id} rev {s.project_revision} bound."
                    if s.bound
                    else "Stateless compute session (call bind_project_session for strict governance)."
                ),
                "nextAllowedTools": [] if g0_ok else ["bind_project_session", "read_gate_status"],
            }
            g1 = {
                "id": "G1_SITE_SURVEY",
                "status": "PASS" if s.survey_signed else ("PROVISIONAL" if s.bound else "HOLD"),
                "reason": (
                    "Signed survey verified."
                    if s.survey_signed
                    else "Survey unsigned; keep final envelope/sign-off on hold."
                ),
                "nextAllowedTools": [] if s.survey_signed else ["update_session_gates"],
            }
            g2 = {
                "id": "G2_CONSTRAINTS_HOLDS",
                "status": "PASS" if s.open_engineering_holds == 0 else "HOLD",
                "reason": (
                    "No open engineering holds."
                    if s.open_engineering_holds == 0
                    else f"{s.open_engineering_holds} open engineering hold(s) active."
                ),
                "nextAllowedTools": [] if s.open_engineering_holds == 0 else ["update_session_gates", "read_gate_status"],
            }
            g3_ok = s.locked_calibrations > 0 or s.authored_walls > 0
            g3 = {
                "id": "G3_GEOMETRY_SCALE",
                "status": "PASS" if g3_ok else "HOLD",
                "reason": (
                    f"{s.locked_calibrations} locked calibration(s), {s.authored_walls} authored wall(s)."
                    if g3_ok
                    else "No locked sheet calibration or authored walls yet."
                ),
                "nextAllowedTools": [] if g3_ok else ["run_takeoff_calibrated", "run_takeoff"],
            }
            g4 = {
                "id": "G4_COMMERCIAL_SCOPE",
                "status": "PASS" if s.unresolved_scope_count == 0 else "HOLD",
                "reason": (
                    "Scope checklist clear (0 unresolved items)."
                    if s.unresolved_scope_count == 0
                    else f"{s.unresolved_scope_count} unresolved scope checklist item(s) remaining."
                ),
                "nextAllowedTools": [] if s.unresolved_scope_count == 0 else ["update_session_gates", "read_gate_status"],
            }
            g5_ok = g0_ok and chain_ok
            g5 = {
                "id": "G5_BACKUP_PARITY",
                "status": "PASS" if g5_ok else "BLOCK",
                "reason": (
                    "Audit hash chain verified and session clean."
                    if g5_ok
                    else (chain_err or "Session blocked; resolve before handover.")
                ),
                "nextAllowedTools": [] if g5_ok else ["read_audit_journal", "read_gate_status"],
            }
            gates = {
                "G0_IDENTITY": g0,
                "G1_SITE_SURVEY": g1,
                "G2_CONSTRAINTS_HOLDS": g2,
                "G3_GEOMETRY_SCALE": g3,
                "G4_COMMERCIAL_SCOPE": g4,
                "G5_BACKUP_PARITY": g5,
            }
            all_gates = list(gates.values())
            blocking = [g["id"] for g in all_gates if g["status"] == "BLOCK"]
            holds = [g["id"] for g in all_gates if g["status"] == "HOLD"]
            rec: list[str] = []
            for g in all_gates:
                if g["status"] in ("BLOCK", "HOLD"):
                    for t in g["nextAllowedTools"]:
                        if t not in rec:
                            rec.append(t)
            return {
                "version": "xray.gates/1",
                "projectId": s.project_id,
                "projectRevision": s.project_revision,
                "strictGates": s.strict_gates,
                "activeStage": s.active_stage,
                "passedCount": sum(1 for g in all_gates if g["status"] == "PASS"),
                "totalGates": len(all_gates),
                "blockingGates": blocking,
                "holdGates": holds,
                "recommendedNextTools": rec[:6],
                "gates": gates,
            }

    def check_and_record(
        self,
        tool_name: str,
        args: dict[str, Any],
        *,
        expected_revision: int | None = None,
    ) -> None:
        """Enforce authority, revision, stage, and G0..G5 gates before compute execution."""
        if _FORBIDDEN_AUTHORITY_RE.search(tool_name):
            packet = {
                "status": "blocked-by-authority",
                "blockedBy": "PROFESSIONAL_AUTHORITY",
                "severity": "BLOCK",
                "requestedTool": tool_name,
                "reason": "Unverified professional sign-off, approval, or external quote issue is forbidden over MCP.",
                "nextAllowedTools": ["read_gate_status"],
            }
            self.journal.append(
                tool=tool_name,
                stage=self.session.active_stage,
                project_id=self.session.project_id,
                project_revision=self.session.project_revision,
                args=args,
                outcome="blocked_by_authority",
                blocked_by="PROFESSIONAL_AUTHORITY",
            )
            raise GateBlockedError(packet)

        gates = self.evaluate_gates()
        s = self.session

        # Optimistic concurrency check whenever expected_revision is supplied.
        if expected_revision is not None and s.bound and expected_revision != s.project_revision:
            packet = {
                "status": "blocked-by-gate",
                "blockedBy": "G0_IDENTITY",
                "severity": "BLOCK",
                "requestedTool": tool_name,
                "reason": f"Stale revision: expected {expected_revision}, active session is {s.project_revision}.",
                "nextAllowedTools": ["read_gate_status"],
            }
            self.journal.append(
                tool=tool_name, stage=s.active_stage, project_id=s.project_id,
                project_revision=s.project_revision, args=args, outcome="blocked_by_gate", blocked_by="G0_IDENTITY",
            )
            raise GateBlockedError(packet)

        if s.bound and s.strict_gates:
            # G0 / G5 hard block
            if gates["gates"]["G0_IDENTITY"]["status"] == "BLOCK":
                packet = {
                    "status": "blocked-by-gate",
                    "blockedBy": "G0_IDENTITY",
                    "severity": "BLOCK",
                    "requestedTool": tool_name,
                    "reason": gates["gates"]["G0_IDENTITY"]["reason"],
                    "nextAllowedTools": gates["gates"]["G0_IDENTITY"]["nextAllowedTools"],
                }
                self.journal.append(
                    tool=tool_name, stage=s.active_stage, project_id=s.project_id,
                    project_revision=s.project_revision, args=args, outcome="blocked_by_gate", blocked_by="G0_IDENTITY",
                )
                raise GateBlockedError(packet)

            # Progressive stage check
            tool_stage = TOOL_STAGE_MAP.get(tool_name, "core")
            if s.active_stage != "all" and tool_stage != "core" and tool_stage != s.active_stage:
                packet = {
                    "status": "stage-mismatch",
                    "requestedTool": tool_name,
                    "activeStage": s.active_stage,
                    "requiredStage": tool_stage,
                    "reason": f"Tool '{tool_name}' belongs to stage '{tool_stage}', but active stage is '{s.active_stage}'. Call switch_stage first.",
                    "next": {"tool": "switch_stage", "args": {"stage": tool_stage}},
                }
                self.journal.append(
                    tool=tool_name, stage=s.active_stage, project_id=s.project_id,
                    project_revision=s.project_revision, args=args, outcome="blocked_by_stage", blocked_by="STAGE_MISMATCH",
                )
                raise GateBlockedError(packet)

            # G4 commercial scope block on quote_draft
            if tool_name == "quote_draft" and s.unresolved_scope_count > 0:
                packet = {
                    "status": "blocked-by-gate",
                    "blockedBy": "G4_COMMERCIAL_SCOPE",
                    "severity": "HOLD",
                    "requestedTool": tool_name,
                    "reason": f"Cannot generate quote draft while {s.unresolved_scope_count} scope checklist item(s) remain unresolved.",
                    "nextAllowedTools": ["update_session_gates", "read_gate_status"],
                    "stateSummary": {"unresolvedScopeCount": s.unresolved_scope_count},
                }
                self.journal.append(
                    tool=tool_name, stage=s.active_stage, project_id=s.project_id,
                    project_revision=s.project_revision, args=args, outcome="blocked_by_gate", blocked_by="G4_COMMERCIAL_SCOPE",
                )
                raise GateBlockedError(packet)

            # G2 open engineering hold block on marked_pdf publication
            if tool_name == "marked_pdf" and s.open_engineering_holds > 0:
                packet = {
                    "status": "blocked-by-gate",
                    "blockedBy": "G2_CONSTRAINTS_HOLDS",
                    "severity": "HOLD",
                    "requestedTool": tool_name,
                    "reason": f"Cannot publish marked PDF while {s.open_engineering_holds} open engineering hold(s) remain active.",
                    "nextAllowedTools": ["update_session_gates", "read_gate_status"],
                    "stateSummary": {"openEngineeringHolds": s.open_engineering_holds},
                }
                self.journal.append(
                    tool=tool_name, stage=s.active_stage, project_id=s.project_id,
                    project_revision=s.project_revision, args=args, outcome="blocked_by_gate", blocked_by="G2_CONSTRAINTS_HOLDS",
                )
                raise GateBlockedError(packet)

        self.journal.append(
            tool=tool_name,
            stage=s.active_stage,
            project_id=s.project_id,
            project_revision=s.project_revision,
            args=args,
            outcome="allowed",
        )


CONTROL_PLANE = McpControlPlane()
