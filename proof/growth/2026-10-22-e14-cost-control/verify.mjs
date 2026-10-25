// Commit-pinned verification for E-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c1cb6ef0384926b4c9ca34d694a79b2bd4b11e30
// H1 (proof): 8e2138f55a201e77eb2ebdaa5d62ba23f36e9969
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-14"], h0: "c1cb6ef0384926b4c9ca34d694a79b2bd4b11e30", h1: "8e2138f55a201e77eb2ebdaa5d62ba23f36e9969" });
