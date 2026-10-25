// Commit-pinned verification for Q-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 620dc21114f9b356cf8583fed39472ebea3ab1a6
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-04"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "620dc21114f9b356cf8583fed39472ebea3ab1a6" });
