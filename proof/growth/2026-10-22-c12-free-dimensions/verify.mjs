// Commit-pinned verification for C-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 3796e06b540756236868b43bfa0f3926973a671b
// H1 (proof): c20e2caa4e458c10419c6ed7e44eff91bc9c9ad3
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["C-12"], h0: "3796e06b540756236868b43bfa0f3926973a671b", h1: "c20e2caa4e458c10419c6ed7e44eff91bc9c9ad3" });
