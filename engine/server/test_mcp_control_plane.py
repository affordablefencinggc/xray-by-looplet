"""Adversarial conformance tests for X-Ray's Python MCP Control Plane (Phase 4)."""
from __future__ import annotations

import asyncio
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
for p in (ROOT, ROOT / "python"):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from server.mcp_control_plane import CONTROL_PLANE, GateBlockedError  # noqa: E402
from server.mcp_server import (  # noqa: E402
    bind_project_session,
    engine_info,
    marked_pdf,
    mcp,
    quote_draft,
    read_audit_journal,
    read_gate_status,
    switch_stage,
    update_session_gates,
)

FIXTURES = ROOT / "fixtures"


class McpControlPlaneConformanceTest(unittest.TestCase):
    def setUp(self) -> None:
        CONTROL_PLANE.reset()

    def tearDown(self) -> None:
        CONTROL_PLANE.reset()

    def test_governance_tools_registered_on_fastmcp(self) -> None:
        names = {t.name for t in asyncio.run(mcp.list_tools())}
        self.assertTrue(
            {
                "bind_project_session",
                "update_session_gates",
                "read_gate_status",
                "switch_stage",
                "read_audit_journal",
                "run_takeoff",
                "quote_draft",
                "marked_pdf",
            }
            <= names
        )
        info = engine_info()
        self.assertEqual(info["controlPlane"], "xray.gates/1")

    def test_strict_g4_blocks_quote_draft_when_scope_unresolved_then_allows_after_clear(self) -> None:
        bound = bind_project_session(
            project_id="lot412-chain1",
            project_revision=1,
            strict_gates=True,
            survey_signed=False,
            unresolved_scope_count=10,
        )
        self.assertTrue(bound["bound"])
        self.assertEqual(bound["gates"]["gates"]["G4_COMMERCIAL_SCOPE"]["status"], "HOLD")

        # Cheat attempt: generate quote_draft while 10 scope items remain unresolved.
        with self.assertRaises(GateBlockedError) as ctx:
            quote_draft(str(FIXTURES / "electrical-schedule.pdf"))
        packet = ctx.exception.packet
        self.assertEqual(packet["status"], "blocked-by-gate")
        self.assertEqual(packet["blockedBy"], "G4_COMMERCIAL_SCOPE")
        self.assertIn("update_session_gates", packet["nextAllowedTools"])

        # Clear scope count via governed update (advances revision 1 -> 2).
        updated = update_session_gates(expected_revision=1, unresolved_scope_count=0)
        self.assertEqual(updated["projectRevision"], 2)
        self.assertEqual(updated["gates"]["gates"]["G4_COMMERCIAL_SCOPE"]["status"], "PASS")

        # Stale revision cheat (sending rev 1 after update bumped to 2) must be rejected.
        with self.assertRaises(GateBlockedError) as stale_ctx:
            quote_draft(str(FIXTURES / "electrical-schedule.pdf"), expected_revision=1)
        self.assertEqual(stale_ctx.exception.packet["blockedBy"], "G0_IDENTITY")

        # Valid rev 2 call now succeeds!
        res = quote_draft(str(FIXTURES / "electrical-schedule.pdf"), expected_revision=2)
        self.assertEqual(res["summary"]["lines"], 13)

    def test_strict_g2_blocks_marked_pdf_when_engineering_hold_open(self) -> None:
        bind_project_session(
            project_id="lot412-chain1",
            project_revision=1,
            strict_gates=True,
            open_engineering_holds=1,
        )
        with self.assertRaises(GateBlockedError) as ctx:
            marked_pdf(str(FIXTURES / "electrical-schedule.pdf"), "C:/tmp/nonexistent-out.pdf")
        self.assertEqual(ctx.exception.packet["blockedBy"], "G2_CONSTRAINTS_HOLDS")
        self.assertEqual(ctx.exception.packet["severity"], "HOLD")

    def test_stage_scoping_blocks_off_stage_compute_calls_and_steers_to_switch_stage(self) -> None:
        bind_project_session(project_id="lot412-chain1", project_revision=1, strict_gates=True)
        sw = switch_stage("site")
        self.assertTrue(sw["ok"])
        self.assertEqual(sw["activeStage"], "site")

        with self.assertRaises(GateBlockedError) as ctx:
            quote_draft(str(FIXTURES / "electrical-schedule.pdf"))
        pkt = ctx.exception.packet
        self.assertEqual(pkt["status"], "stage-mismatch")
        self.assertEqual(pkt["activeStage"], "site")
        self.assertEqual(pkt["requiredStage"], "cost")
        self.assertEqual(pkt["next"], {"tool": "switch_stage", "args": {"stage": "cost"}})

        switch_stage("cost")
        with patch("server.mcp_server.engine.run", return_value={"document": {"pages": []}, "quantities": [], "checks": []}), \
             patch("server.mcp_server.build_quote_draft", return_value={"summary": {"lines": 0}, "quote_lines": []}):
            out = quote_draft("dummy.pdf")
            self.assertEqual(out["summary"]["lines"], 0)

    def test_professional_authority_firewall_and_tamper_evident_hash_chain(self) -> None:
        bind_project_session(project_id="lot412-chain1", project_revision=1, strict_gates=True)
        with self.assertRaises(GateBlockedError) as ctx:
            CONTROL_PLANE.check_and_record("approve_engineering_hold", {"holdId": "H1"})
        self.assertEqual(ctx.exception.packet["blockedBy"], "PROFESSIONAL_AUTHORITY")

        journal = read_audit_journal(limit=25)
        self.assertTrue(journal["chainValid"])
        self.assertGreaterEqual(journal["totalEntries"], 2)

        # Tamper with one entry in-place and confirm verify() catches it immediately!
        CONTROL_PLANE.journal._entries[-1].outcome = "allowed"
        tampered = read_audit_journal(limit=25)
        self.assertFalse(tampered["chainValid"])
        self.assertIn("Tampered", tampered["chainError"])

        gates = read_gate_status()
        self.assertEqual(gates["gates"]["G5_BACKUP_PARITY"]["status"], "BLOCK")


if __name__ == "__main__":
    unittest.main()
