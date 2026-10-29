// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 3cdee0ab69b87f5dd512395af0f0344abab9b2a9
// H1 (proof): a34427f9cb000e28425c05a14569314e37944f72
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "3cdee0ab69b87f5dd512395af0f0344abab9b2a9", h1: "a34427f9cb000e28425c05a14569314e37944f72" });
