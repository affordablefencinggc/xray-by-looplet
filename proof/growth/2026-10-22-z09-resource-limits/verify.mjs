// Commit-pinned verification for Z-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): e99abb94ccad83770d60826fa5d5a80a84e3bdfe
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-09"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "e99abb94ccad83770d60826fa5d5a80a84e3bdfe" });
