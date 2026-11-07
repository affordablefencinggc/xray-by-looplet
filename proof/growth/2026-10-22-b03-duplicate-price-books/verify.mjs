// Commit-pinned verification for B-03. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 28a55fbcdd52c2fc758bc61d4756268bd26ffc07
// H1 (proof): 2c290a3ea2c4de2653308af198c934b674d03e8f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-03"], h0: "28a55fbcdd52c2fc758bc61d4756268bd26ffc07", h1: "2c290a3ea2c4de2653308af198c934b674d03e8f" });
