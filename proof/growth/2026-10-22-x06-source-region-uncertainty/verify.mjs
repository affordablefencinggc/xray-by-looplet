// Commit-pinned verification for X-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 77c71ce70ced86a0b68f765dee8a060020d2acb9
// H1 (proof): c7119e6d191e4d2d12e4e49a960eb801a701c3e7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-06"], h0: "77c71ce70ced86a0b68f765dee8a060020d2acb9", h1: "c7119e6d191e4d2d12e4e49a960eb801a701c3e7" });
