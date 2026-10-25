// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): a4b77cf5704e52fa0dc6feafc66593e9e4f7b97c
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "a4b77cf5704e52fa0dc6feafc66593e9e4f7b97c" });
