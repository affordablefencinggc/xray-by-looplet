// Commit-pinned verification for U-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9c8adefcbb73735ce7514dd4e3753910abcfb9bc
// H1 (proof): 8b1763e5cadc87e864675661902c79720a9000bf
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-05"], h0: "9c8adefcbb73735ce7514dd4e3753910abcfb9bc", h1: "8b1763e5cadc87e864675661902c79720a9000bf" });
