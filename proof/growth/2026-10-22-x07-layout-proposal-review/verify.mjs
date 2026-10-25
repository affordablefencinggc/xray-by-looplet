// Commit-pinned verification for X-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2d76c3b0e0d1873c791d2dc3da4e601b48852d55
// H1 (proof): be6b13da705331c2a35f77ff5b575d974a0461b2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-07"], h0: "2d76c3b0e0d1873c791d2dc3da4e601b48852d55", h1: "be6b13da705331c2a35f77ff5b575d974a0461b2" });
