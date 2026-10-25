// Commit-pinned verification for E-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): e19eb978d687432ae3362f4b208c88fc1d85ea16
// H1 (proof): fab7ecd3e1aeeec7b4c8faf7e4b17d735f2292c5
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-07"], h0: "e19eb978d687432ae3362f4b208c88fc1d85ea16", h1: "fab7ecd3e1aeeec7b4c8faf7e4b17d735f2292c5" });
