// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 54b033502b274fc2d0daca7ffcb7aedd150eb2cd
// H1 (proof): 4383cf1186c60521f0491ad4e109d41aa32f2126
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "54b033502b274fc2d0daca7ffcb7aedd150eb2cd", h1: "4383cf1186c60521f0491ad4e109d41aa32f2126" });
