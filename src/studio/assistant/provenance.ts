import { z } from 'zod';
import { ASSISTANT_OPERATING_MANUAL } from './skills.ts';

/**
 * X-13: which instructions were in force when a change was accepted. A task record names the SHA-256 of the exact operating
 * manual text the model was given, the work-packet policy, the workflow contract and the provider, captured when the task
 * starts and repeated on every tool intent and tool result in the hash-chained journal. A later manual edit therefore never
 * rewrites what an earlier accepted change was made under, and two changes made under different manuals are distinguishable.
 */
export const instructionProvenanceSchema = z.object({
  manualSha256: z.string().regex(/^[a-f0-9]{64}$/), manualBytes: z.number().int().positive().safe(),
  policyVersion: z.string().min(1).max(80), workflowVersion: z.string().min(1).max(80), provider: z.enum(['gemini', 'gemini-oauth', 'minimax', 'chatgpt', 'claude']),
}).strict();
export type InstructionProvenance = z.infer<typeof instructionProvenanceSchema>;

export async function instructionProvenance(input: { provider: InstructionProvenance['provider']; policyVersion: string; workflowVersion: string; manual?: string }): Promise<InstructionProvenance> {
  const bytes = new TextEncoder().encode(input.manual ?? ASSISTANT_OPERATING_MANUAL);
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
  return instructionProvenanceSchema.parse({ manualSha256: digest, manualBytes: bytes.length, policyVersion: input.policyVersion, workflowVersion: input.workflowVersion, provider: input.provider });
}
