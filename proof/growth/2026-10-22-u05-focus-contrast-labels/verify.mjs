// Commit-pinned verification for U-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 14c9fbc4a8aa716ca705ecb66e16ffc35fb444bd
// H1 (proof): ce382a956108288bb91a1bf120917988d293fb0e
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-05"], h0: "14c9fbc4a8aa716ca705ecb66e16ffc35fb444bd", h1: "ce382a956108288bb91a1bf120917988d293fb0e" });
