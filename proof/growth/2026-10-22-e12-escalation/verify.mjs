// Commit-pinned verification for E-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 29c47d6ec575a9acf38c2085e65c407cf2973c6f
// H1 (proof): e7930e875a9bc440573bfa5bf993c1f58ed138eb
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-12"], h0: "29c47d6ec575a9acf38c2085e65c407cf2973c6f", h1: "e7930e875a9bc440573bfa5bf993c1f58ed138eb" });
