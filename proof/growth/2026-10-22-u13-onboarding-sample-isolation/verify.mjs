// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 6fc27e382f3ffcf3ba4b419a37d6b9d46946cbcb
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "6fc27e382f3ffcf3ba4b419a37d6b9d46946cbcb" });
