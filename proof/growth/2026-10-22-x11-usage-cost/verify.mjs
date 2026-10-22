// Commit-pinned verification for X-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 932dc9a9a5d8027fb143c44f6dda43512a08c189
// H1 (proof): aaf539055e24ca74449412bf202a5e8948eef8a4
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-11"], h0: "932dc9a9a5d8027fb143c44f6dda43512a08c189", h1: "aaf539055e24ca74449412bf202a5e8948eef8a4" });
