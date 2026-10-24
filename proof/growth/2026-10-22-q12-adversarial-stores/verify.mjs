// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1502eeb57d47780e4d48ce3f07daaaf6b286e749
// H1 (proof): d0846c63aa387bb450d2d5a21dbac7056066d04f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "1502eeb57d47780e4d48ce3f07daaaf6b286e749", h1: "d0846c63aa387bb450d2d5a21dbac7056066d04f" });
