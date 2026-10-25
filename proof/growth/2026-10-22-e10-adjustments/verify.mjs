// Commit-pinned verification for E-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 375490ad6bd9b1c3bee943cf9d6e46fa24e650f3
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-10"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "375490ad6bd9b1c3bee943cf9d6e46fa24e650f3" });
