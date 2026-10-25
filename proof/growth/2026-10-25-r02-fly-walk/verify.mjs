// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 5d226a94f0e0361c100930a7036181d47ecf1170
// H1 (proof): ba6be37f919c70ce80b7baac04bd81bb24d9c68b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "5d226a94f0e0361c100930a7036181d47ecf1170", h1: "ba6be37f919c70ce80b7baac04bd81bb24d9c68b" });
