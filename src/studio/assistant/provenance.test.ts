import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { instructionProvenance, instructionProvenanceSchema } from './provenance.ts';
import { ASSISTANT_OPERATING_MANUAL } from './skills.ts';
import { WORK_PACKET_POLICY, createWorkPacket, workPacketSchema, type ProjectSnapshot } from './workPacket.ts';
import { WORKFLOW_VERSION } from './workflowRouting.ts';

const snapshot: ProjectSnapshot = { projectId: 'p1', projectName: 'Synthetic', projectRevision: 1, designRevision: 1, site: null,
  activeDocumentId: null, page: 1, activePlanProjectId: null, activePlanSha256: null, documentReadiness: 'ready', activeSourceIdentityReady: true,
  recoveryBlocked: false, sources: [] };
const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

test('the recorded manual hash is the SHA-256 of the exact manual text the model is given', async () => {
  const p = await instructionProvenance({ provider: 'minimax', policyVersion: WORK_PACKET_POLICY, workflowVersion: WORKFLOW_VERSION });
  assert.equal(p.manualSha256, sha(ASSISTANT_OPERATING_MANUAL));
  assert.equal(p.manualBytes, Buffer.byteLength(ASSISTANT_OPERATING_MANUAL, 'utf8'));
  assert.deepEqual([p.policyVersion, p.workflowVersion, p.provider], [WORK_PACKET_POLICY, WORKFLOW_VERSION, 'minimax']);
});

test('a different manual, or a different provider, gives a different record, so two changes made under different instructions are distinguishable', async () => {
  const base = { provider: 'gemini' as const, policyVersion: WORK_PACKET_POLICY, workflowVersion: WORKFLOW_VERSION };
  const a = await instructionProvenance(base), b = await instructionProvenance({ ...base, manual: ASSISTANT_OPERATING_MANUAL + ' One more rule.' });
  assert.notEqual(a.manualSha256, b.manualSha256);
  assert.notEqual((await instructionProvenance({ ...base, provider: 'minimax' })).provider, a.provider);
});

test('a task record carries the provenance, and a record saved before it existed still parses', async () => {
  const packet = createWorkPacket('Draw a wall', snapshot);
  const withProvenance = { ...packet, provenance: await instructionProvenance({ provider: 'minimax', policyVersion: WORK_PACKET_POLICY, workflowVersion: WORKFLOW_VERSION }) };
  assert.equal(workPacketSchema.parse(withProvenance).provenance?.manualSha256, sha(ASSISTANT_OPERATING_MANUAL));
  assert.equal(workPacketSchema.parse(packet).provenance, undefined, 'older records have none and are not rejected');
  assert.throws(() => instructionProvenanceSchema.parse({ ...withProvenance.provenance, manualSha256: 'not-a-hash' }));
  assert.throws(() => workPacketSchema.parse({ ...withProvenance, provenance: { ...withProvenance.provenance, extra: 1 } }), 'unknown fields are refused');
});

test('the intake, every tool intent and every tool result in the journal name the instructions in force', () => {
  const runtime = fs.readFileSync(new URL('./workPacketRuntime.ts', import.meta.url), 'utf8');
  assert.match(runtime, /packet\.provenance = await instructionProvenance\(/);
  assert.match(runtime, /write\('intake', \{[^}]*instructions: packet\.provenance \}\)/);
  assert.match(runtime, /write\('tool-intent', \{ tool, args, snapshot, instructions, permissionBasis \}\)/);
  assert.match(runtime, /write\('tool-result', \{ tool, result, instructions \}\)/);
  const panel = fs.readFileSync(new URL('./WorkPacketPanel.tsx', import.meta.url), 'utf8');
  assert.match(panel, /Instructions in force: operating manual/);
});
