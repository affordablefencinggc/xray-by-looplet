// Commit-pinned verification for E-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): d6506229c769c80028b43b25ea1c9a0aec2f3560
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-04"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "d6506229c769c80028b43b25ea1c9a0aec2f3560" });
