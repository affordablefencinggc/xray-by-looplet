// Commit-pinned verification for E-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29
// H1 (proof): be3db82f24d9f59bafeb08e9621f991b8ad9c5df
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-04"], h0: "c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29", h1: "be3db82f24d9f59bafeb08e9621f991b8ad9c5df" });
