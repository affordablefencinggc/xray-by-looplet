// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2f21538106d634d1e50a60ca26288f080eb078ac
// H1 (proof): b6503737198d6aef13fb3a7cada1671ebd860966
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "2f21538106d634d1e50a60ca26288f080eb078ac", h1: "b6503737198d6aef13fb3a7cada1671ebd860966" });
