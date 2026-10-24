// Commit-pinned verification for U-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): a8d07069ed7516159e27a82df924e25893745de2
// H1 (proof): cd8f452a4122777db69c81d4df8cf5cfe990cfa3
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-06"], h0: "a8d07069ed7516159e27a82df924e25893745de2", h1: "cd8f452a4122777db69c81d4df8cf5cfe990cfa3" });
