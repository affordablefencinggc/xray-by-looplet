// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 15a729c44058629d13e0a751b8418819d1500899
// H1 (proof): 5f3909166bbdb71895dfcebd09034d8d351b06f5
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "15a729c44058629d13e0a751b8418819d1500899", h1: "5f3909166bbdb71895dfcebd09034d8d351b06f5" });
