// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): a285c437bdc1a0cc1fce3484c43129447bb62bab
// H1 (proof): 74f90a329119663bdd8e6e4daea2eab6930b5f34
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "a285c437bdc1a0cc1fce3484c43129447bb62bab", h1: "74f90a329119663bdd8e6e4daea2eab6930b5f34" });
