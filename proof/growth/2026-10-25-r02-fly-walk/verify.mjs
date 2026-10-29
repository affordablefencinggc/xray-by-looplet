// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 3cdee0ab69b87f5dd512395af0f0344abab9b2a9
// H1 (proof): 9b4505f1727f152314df1029f27ba1bd9f41976a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "3cdee0ab69b87f5dd512395af0f0344abab9b2a9", h1: "9b4505f1727f152314df1029f27ba1bd9f41976a" });
