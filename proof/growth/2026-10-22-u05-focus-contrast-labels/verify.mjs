// Commit-pinned verification for U-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1798f8b6d5bbc6ee1a6f3c32c912cc039bf761c8
// H1 (proof): df16318cc3bb2213e12c434f065eb5090809a0a4
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-05"], h0: "1798f8b6d5bbc6ee1a6f3c32c912cc039bf761c8", h1: "df16318cc3bb2213e12c434f065eb5090809a0a4" });
