// Commit-pinned verification for C-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): df06704652b11b809acbcb80c18b4abea05e38af
// H1 (proof): 074c331c70eb6ce5ad862531fa5c11f774ae848b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["C-13"], h0: "df06704652b11b809acbcb80c18b4abea05e38af", h1: "074c331c70eb6ce5ad862531fa5c11f774ae848b" });
