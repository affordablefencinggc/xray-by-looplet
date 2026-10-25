// Commit-pinned verification for E-15. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9dfa106bb5e4fa26a0513a701ad2263a883718e6
// H1 (proof): c88fd6d18ace02f12d325cc3e783ed395a14e01a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-15"], h0: "9dfa106bb5e4fa26a0513a701ad2263a883718e6", h1: "c88fd6d18ace02f12d325cc3e783ed395a14e01a" });
