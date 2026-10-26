// Commit-pinned verification for E-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7c9b32c576fce66ed14ca6a36d593ddccf1d090b
// H1 (proof): edb2589282fd364ded5db98af923e2510fa6319e
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-05"], h0: "7c9b32c576fce66ed14ca6a36d593ddccf1d090b", h1: "edb2589282fd364ded5db98af923e2510fa6319e" });
