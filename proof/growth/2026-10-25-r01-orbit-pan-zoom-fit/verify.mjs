// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 43f0c6b5b6764e05b03d0b39fbca893887b75a8d
// H1 (proof): 28eb2240bf07bfeaf1d8e968d5cb2e1e3b3f01b9
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "43f0c6b5b6764e05b03d0b39fbca893887b75a8d", h1: "28eb2240bf07bfeaf1d8e968d5cb2e1e3b3f01b9" });
