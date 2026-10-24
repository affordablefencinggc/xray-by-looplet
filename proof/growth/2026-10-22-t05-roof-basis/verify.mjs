// Commit-pinned verification for T-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7af246bac47ec5a3a9dfe6eec5800a18d89bb28d
// H1 (proof): b2fe160f11567fb37cad9ffe356ba7ba7240e1a2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["T-05"], h0: "7af246bac47ec5a3a9dfe6eec5800a18d89bb28d", h1: "b2fe160f11567fb37cad9ffe356ba7ba7240e1a2" });
