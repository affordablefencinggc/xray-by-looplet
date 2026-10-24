// Commit-pinned verification for D-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 64ae8a46e3551f6feb0c6b3d314b2e54b4f081ba
// H1 (proof): 9628804f58a9df557388dea2113a711fc68f2e3f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["D-11"], h0: "64ae8a46e3551f6feb0c6b3d314b2e54b4f081ba", h1: "9628804f58a9df557388dea2113a711fc68f2e3f" });
