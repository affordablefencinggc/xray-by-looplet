// Commit-pinned verification for Q-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 058f6927f7795eb4bdf00009183dea2db4ed7a5c
// H1 (proof): d9f98b068b178341001bb7a55d4d34021902b7da
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-04"], h0: "058f6927f7795eb4bdf00009183dea2db4ed7a5c", h1: "d9f98b068b178341001bb7a55d4d34021902b7da" });
