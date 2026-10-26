// Commit-pinned verification for U-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1d2f3f206c19804a03dfc793bb7f88b2cff4be60
// H1 (proof): 068d9175c21fb4df3960a7cde240c2dde0a8b04b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-01"], h0: "1d2f3f206c19804a03dfc793bb7f88b2cff4be60", h1: "068d9175c21fb4df3960a7cde240c2dde0a8b04b" });
