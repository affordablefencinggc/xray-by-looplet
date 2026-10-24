// Commit-pinned verification for Z-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c59a3faa77c380ddf2e2a8968e24f8d19bcb4e9b
// H1 (proof): 21f174d0ee6c28d6866c79f4ffd6d6edc65758e9
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-09"], h0: "c59a3faa77c380ddf2e2a8968e24f8d19bcb4e9b", h1: "21f174d0ee6c28d6866c79f4ffd6d6edc65758e9" });
