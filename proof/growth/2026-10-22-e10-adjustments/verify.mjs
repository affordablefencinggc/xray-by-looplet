// Commit-pinned verification for E-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 4d2ba845297b949593dd61251be3f235f7ccc782
// H1 (proof): 64eee584512d9061fd00415ee9c3588dd00bc0f9
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-10"], h0: "4d2ba845297b949593dd61251be3f235f7ccc782", h1: "64eee584512d9061fd00415ee9c3588dd00bc0f9" });
