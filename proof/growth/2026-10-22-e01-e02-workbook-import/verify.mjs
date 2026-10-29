// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9536bd6840f30be665ef15ceb833927024aeaaa0
// H1 (proof): 2ed50baa8002cf22ba94f8f537c76697914fdf6a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "9536bd6840f30be665ef15ceb833927024aeaaa0", h1: "2ed50baa8002cf22ba94f8f537c76697914fdf6a" });
