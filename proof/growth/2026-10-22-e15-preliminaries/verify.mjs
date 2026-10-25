// Commit-pinned verification for E-15. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 7bf19accf529e3bd926009aa560df9dafa906786
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-15"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "7bf19accf529e3bd926009aa560df9dafa906786" });
