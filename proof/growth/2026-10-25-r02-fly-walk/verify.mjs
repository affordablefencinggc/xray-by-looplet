// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 54b033502b274fc2d0daca7ffcb7aedd150eb2cd
// H1 (proof): cbb129210fc45e6879d60b5e10176737baf983d5
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "54b033502b274fc2d0daca7ffcb7aedd150eb2cd", h1: "cbb129210fc45e6879d60b5e10176737baf983d5" });
