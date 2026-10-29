# T-13 re-run on U-11 delivery 2 (w-services, 2026-10-29)

Why: branch feature/ux-units-estimate holds U-11 delivery 1 (e00609835) and delivery 2 (f247f3d24) merged with
integration 004329fa. This re-runs the rows delivery 1 expires on that combined code. The earlier re-run, in
proof/growth/2026-10-29-ux-units-reprove-T-13, ran on delivery 1 alone, before wave 4.

Result: PASS at desktop 1280x800 and tablet 834x1112, in metric (the default). It ran at af6659865 with a clean source tree against
the dev server at 127.0.0.1:8131. The harness is the U-11 delivery 1 copy (proof/growth/2026-10-29-ux-units-reprove-T-13/browser). It differs from the earlier re-proofs only in looking up CSV quantity columns by their unit-named headers. I opened and read the end-state capture at each size, where the row has captures.
T-13 is a CSV download and reopen with no capture; its reports are in runs/.

Proposed register change: the code commit citation for T-13 becomes e00609835 (the change that expired it), with this package
as the proof on the combined code.
