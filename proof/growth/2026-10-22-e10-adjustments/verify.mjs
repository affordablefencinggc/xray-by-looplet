// Commit-pinned verification for E-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8c4a6d24487452333297a38eaaeec8d9772b12af
// H1 (proof): d49f9e4b983df625adda8a95bee72cdddabe7195
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-10"], h0: "8c4a6d24487452333297a38eaaeec8d9772b12af", h1: "d49f9e4b983df625adda8a95bee72cdddabe7195" });
