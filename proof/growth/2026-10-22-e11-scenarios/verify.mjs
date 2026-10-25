// Commit-pinned verification for E-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): bf0bf53582a13a42ac8b9db954fe538fc02bef34
// H1 (proof): 46afff478bc5c1efc1bb26d2d0e743ca62d2aa8a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-11"], h0: "bf0bf53582a13a42ac8b9db954fe538fc02bef34", h1: "46afff478bc5c1efc1bb26d2d0e743ca62d2aa8a" });
