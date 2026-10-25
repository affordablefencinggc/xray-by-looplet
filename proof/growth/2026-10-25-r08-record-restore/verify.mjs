// Commit-pinned verification for R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ba698e7196bceb92af0073588747de68c578cfac
// H1 (proof): 7977c84245ee2c82e3db76d1e818ac07e508e395
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08"], h0: "ba698e7196bceb92af0073588747de68c578cfac", h1: "7977c84245ee2c82e3db76d1e818ac07e508e395" });
