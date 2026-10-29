// Commit-pinned verification for X-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 07a71cc8db27767c271dc31b47a77cfc414f8853
// H1 (proof): 17e4a246e405b433f2e6ce2a85e76a300a6b07d7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-14"], h0: "07a71cc8db27767c271dc31b47a77cfc414f8853", h1: "17e4a246e405b433f2e6ce2a85e76a300a6b07d7" });
