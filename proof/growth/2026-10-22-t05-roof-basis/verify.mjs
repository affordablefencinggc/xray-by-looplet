// Commit-pinned verification for T-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): ae415cf43ac2f94627869733b266a14b65c02599
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["T-05"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "ae415cf43ac2f94627869733b266a14b65c02599" });
