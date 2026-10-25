// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 214afb803237d9c67ad2023e6766e161a345a3ab
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "214afb803237d9c67ad2023e6766e161a345a3ab" });
