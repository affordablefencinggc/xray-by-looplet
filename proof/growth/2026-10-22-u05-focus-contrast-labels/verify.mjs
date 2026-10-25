// Commit-pinned verification for U-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 7ac51063bbd03d090c0334584746a8895805cd07
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-05"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "7ac51063bbd03d090c0334584746a8895805cd07" });
