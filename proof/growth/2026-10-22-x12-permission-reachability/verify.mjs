// Commit-pinned verification for X-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): fd9d4e8d0bc0975598080d4db63ab3307d9ceb1a
// H1 (proof): 5ac045494f5960139090a40609b4840cad4fa6b3
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-12"], h0: "fd9d4e8d0bc0975598080d4db63ab3307d9ceb1a", h1: "5ac045494f5960139090a40609b4840cad4fa6b3" });
