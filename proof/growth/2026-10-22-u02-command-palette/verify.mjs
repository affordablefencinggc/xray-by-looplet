// Commit-pinned verification for U-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): bba6f1337914457333d86ba730fac8116a0a71c5
// H1 (proof): 868e5098648078dc03c943ff64e523f95708e81a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-02"], h0: "bba6f1337914457333d86ba730fac8116a0a71c5", h1: "868e5098648078dc03c943ff64e523f95708e81a" });
