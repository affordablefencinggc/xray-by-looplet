import { z } from 'zod';

// This contract describes only the existing local HTTP bridge, not native or
// hosted delivery, building reconstruction, prepared models or quantity accuracy.
const unavailableReason = z.enum(['host-unavailable', 'cross-site-refused', 'runtime-unavailable', 'probe-timeout', 'probe-invalid', 'cancelled']);
const common = {
  schema: z.literal('xray.source-engine-capability/v1'),
  engine: z.literal('python-pdfium'),
  transport: z.literal('same-origin-local-development-server'),
  output: z.literal('pdf-path-outlines'),
  authority: z.literal('presentation-only-not-quantities-or-building-reconstruction'),
  limits: z.object({ pdfBytes: z.literal(30 * 1024 * 1024), pages: z.literal(100) }).strict(),
};
export const sourceEngineCapabilitySchema = z.discriminatedUnion('available', [
  z.object({ ...common, available: z.literal(true), reason: z.literal('ready') }).strict(),
  z.object({ ...common, available: z.literal(false), reason: unavailableReason }).strict(),
]);
export type SourceEngineCapability = z.infer<typeof sourceEngineCapabilitySchema>;
export type SourceEngineReason = SourceEngineCapability['reason'];

export function sourceEngineCapability(reason: SourceEngineReason): SourceEngineCapability {
  return sourceEngineCapabilitySchema.parse({
    schema: 'xray.source-engine-capability/v1', engine: 'python-pdfium',
    transport: 'same-origin-local-development-server', output: 'pdf-path-outlines',
    authority: 'presentation-only-not-quantities-or-building-reconstruction',
    limits: { pdfBytes: 30 * 1024 * 1024, pages: 100 }, available: reason === 'ready', reason,
  });
}

export function sourceEngineCapabilityMessage(capability: SourceEngineCapability): string {
  switch (capability.reason) {
    case 'ready': return 'Local Python/PDFium is ready for live 2D PDF outlines.';
    case 'host-unavailable': return 'This host does not provide the local source-engine bridge.';
    case 'cross-site-refused': return 'The source-engine check was refused by the same-origin security policy.';
    case 'runtime-unavailable': return 'The local Python/PDFium source runtime is unavailable.';
    case 'probe-timeout': return 'The local source-engine readiness check timed out. Retry the check.';
    case 'probe-invalid': return 'The local source engine did not pass its readiness check.';
    case 'cancelled': return 'The source-engine readiness check was cancelled.';
  }
}