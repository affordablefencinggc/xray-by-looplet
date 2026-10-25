// Commit-pinned verification for E-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c7a68a6bc6e2666672fd9ebcaf1c6e68c9e20f5a
// H1 (proof): 23d4812c262799320a30fd3b53fa7fc288363612
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-05"], h0: "c7a68a6bc6e2666672fd9ebcaf1c6e68c9e20f5a", h1: "23d4812c262799320a30fd3b53fa7fc288363612" });
