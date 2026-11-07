// Commit-pinned verification for R-08 and R-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7e3a578404a89905ce9738d4129b6e772e26316d
// H1 (proof): 9de5e661b683d693191334a70a1cb9565b529855
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08","R-07"], h0: "7e3a578404a89905ce9738d4129b6e772e26316d", h1: "9de5e661b683d693191334a70a1cb9565b529855" });
