// Commit-pinned verification for U-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): edb22dce9db4fcfa033cb231c26989b84adfdd40
// H1 (proof): e8ac0d6d3c005ca9455bcf1e9f5abe9f57aec84c
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-02"], h0: "edb22dce9db4fcfa033cb231c26989b84adfdd40", h1: "e8ac0d6d3c005ca9455bcf1e9f5abe9f57aec84c" });
