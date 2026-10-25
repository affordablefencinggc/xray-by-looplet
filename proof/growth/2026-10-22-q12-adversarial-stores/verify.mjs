// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 866f3d83bdb5b08ee633dc5cebdd802a0f0f0593
// H1 (proof): c0bdadfd24d380299090360480b7dfed626e1236
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "866f3d83bdb5b08ee633dc5cebdd802a0f0f0593", h1: "c0bdadfd24d380299090360480b7dfed626e1236" });
