// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1d2f3f206c19804a03dfc793bb7f88b2cff4be60
// H1 (proof): e7dffb95e4fe7fec0d2fe950526baf7fc275a4ac
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "1d2f3f206c19804a03dfc793bb7f88b2cff4be60", h1: "e7dffb95e4fe7fec0d2fe950526baf7fc275a4ac" });
