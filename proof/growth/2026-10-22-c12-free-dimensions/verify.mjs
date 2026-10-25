// Commit-pinned verification for C-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 722b5a10fa0e03262139609d3fa6c71e239cb1eb
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["C-12"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "722b5a10fa0e03262139609d3fa6c71e239cb1eb" });
