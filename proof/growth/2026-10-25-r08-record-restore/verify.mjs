// Commit-pinned verification for R-08 and R-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 325212e7a94971c46af3e33e157f701f7659dcfe
// H1 (proof): e43d33e9c18e082c7a01dabac748015325b43aa4
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08","R-07"], h0: "325212e7a94971c46af3e33e157f701f7659dcfe", h1: "e43d33e9c18e082c7a01dabac748015325b43aa4" });
