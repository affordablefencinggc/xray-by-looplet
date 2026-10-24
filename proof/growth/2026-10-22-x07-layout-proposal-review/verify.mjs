// Commit-pinned verification for X-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): e59a2d206894535d1f285a1d61fe59dfabbeb8bd
// H1 (proof): 144de4eb71205d82d6ffc5085954224c11aeb3b1
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-07"], h0: "e59a2d206894535d1f285a1d61fe59dfabbeb8bd", h1: "144de4eb71205d82d6ffc5085954224c11aeb3b1" });
