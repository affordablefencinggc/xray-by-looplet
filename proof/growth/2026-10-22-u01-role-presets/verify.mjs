// Commit-pinned verification for U-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 2b9f90e38aac01b5e5f7238da8aefbb77c2629af
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-01"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "2b9f90e38aac01b5e5f7238da8aefbb77c2629af" });
