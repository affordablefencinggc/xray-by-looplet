// Commit-pinned verification for B-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 8f68cb609d07adc6256312c4f95480fd07c067ce
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-02"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "8f68cb609d07adc6256312c4f95480fd07c067ce" });
