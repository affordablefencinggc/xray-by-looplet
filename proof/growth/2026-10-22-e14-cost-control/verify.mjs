// Commit-pinned verification for E-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d99dc88628d52699895b1d3727c82fb95f055cd8
// H1 (proof): af48e335b861f46df904e73ed45fc95e5660f437
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-14"], h0: "d99dc88628d52699895b1d3727c82fb95f055cd8", h1: "af48e335b861f46df904e73ed45fc95e5660f437" });
