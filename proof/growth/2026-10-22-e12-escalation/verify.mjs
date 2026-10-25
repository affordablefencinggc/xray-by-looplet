// Commit-pinned verification for E-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7c55c270f8209e9881d4b8ff0213d516fb28f718
// H1 (proof): 392282a2e55d92c9d8506b28e6d7a385e8613d4d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-12"], h0: "7c55c270f8209e9881d4b8ff0213d516fb28f718", h1: "392282a2e55d92c9d8506b28e6d7a385e8613d4d" });
