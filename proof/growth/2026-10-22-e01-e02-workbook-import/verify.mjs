// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d3b1da55937ef62801208d72e007d1cec5860c40
// H1 (proof): c3d4e64a798d0deb904d58a7619c95508c77af23
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "d3b1da55937ef62801208d72e007d1cec5860c40", h1: "c3d4e64a798d0deb904d58a7619c95508c77af23" });
