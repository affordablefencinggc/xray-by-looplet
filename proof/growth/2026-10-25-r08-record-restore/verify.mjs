// Commit-pinned verification for R-08 and R-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 5d226a94f0e0361c100930a7036181d47ecf1170
// H1 (proof): ff9a6f145fa233b96a427609776d1ef51083e621
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08","R-07"], h0: "5d226a94f0e0361c100930a7036181d47ecf1170", h1: "ff9a6f145fa233b96a427609776d1ef51083e621" });
