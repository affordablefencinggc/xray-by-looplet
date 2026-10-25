// Commit-pinned verification for E-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 773dd69d063c4148e276b4bc1e700c8d217776d5
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-12"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "773dd69d063c4148e276b4bc1e700c8d217776d5" });
