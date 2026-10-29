// Commit-pinned verification for X-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 05643554cc39832fe42e0d0627492450902a939b
// H1 (proof): 13d7bf1f56362efa1c4b5f80e8391246e4d1572f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-14"], h0: "05643554cc39832fe42e0d0627492450902a939b", h1: "13d7bf1f56362efa1c4b5f80e8391246e4d1572f" });
