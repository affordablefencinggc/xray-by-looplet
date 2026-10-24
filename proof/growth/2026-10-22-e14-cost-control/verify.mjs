// Commit-pinned verification for E-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d77eedb257ee33210f60e2b882660647fe3349a3
// H1 (proof): 61389a9e26875b21790c5640742758df7b9d03f8
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-14"], h0: "d77eedb257ee33210f60e2b882660647fe3349a3", h1: "61389a9e26875b21790c5640742758df7b9d03f8" });
