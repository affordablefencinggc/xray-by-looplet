// Commit-pinned verification for E-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 3e44985e45f3366df4c6491a00c0d7a22bc84444
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-14"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "3e44985e45f3366df4c6491a00c0d7a22bc84444" });
