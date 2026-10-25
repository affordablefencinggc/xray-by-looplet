// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d3b1da55937ef62801208d72e007d1cec5860c40
// H1 (proof): 9b252802a999c6ca71ce4166605250854f1db4fd
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "d3b1da55937ef62801208d72e007d1cec5860c40", h1: "9b252802a999c6ca71ce4166605250854f1db4fd" });
