// Commit-pinned verification for X-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d7832a3e04b8dceb20d445f831f336d3ed7c4b4c
// H1 (proof): 6dd0db30c000c21510ac545b79f966edee71ed18
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-07"], h0: "d7832a3e04b8dceb20d445f831f336d3ed7c4b4c", h1: "6dd0db30c000c21510ac545b79f966edee71ed18" });
