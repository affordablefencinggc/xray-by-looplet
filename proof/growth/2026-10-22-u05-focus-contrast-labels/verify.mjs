// Commit-pinned verification for U-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 5d226a94f0e0361c100930a7036181d47ecf1170
// H1 (proof): ac60d8e4e19cc83407a5ed7ec4aa246816d025db
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-05"], h0: "5d226a94f0e0361c100930a7036181d47ecf1170", h1: "ac60d8e4e19cc83407a5ed7ec4aa246816d025db" });
