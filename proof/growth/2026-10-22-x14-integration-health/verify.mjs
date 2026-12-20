// Commit-pinned verification for X-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 23ab62a4affa9a88daa44e692a580731213562a0
// H1 (proof): 70b688f43ebd296441c9e241348393b01ccaa5d7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-14"], h0: "23ab62a4affa9a88daa44e692a580731213562a0", h1: "70b688f43ebd296441c9e241348393b01ccaa5d7" });