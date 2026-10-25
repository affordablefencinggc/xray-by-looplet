// Commit-pinned verification for U-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2d76c3b0e0d1873c791d2dc3da4e601b48852d55
// H1 (proof): e6b51443a50c3ce7d28a86eac251f19a3cdcb96c
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-05"], h0: "2d76c3b0e0d1873c791d2dc3da4e601b48852d55", h1: "e6b51443a50c3ce7d28a86eac251f19a3cdcb96c" });
