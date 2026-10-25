// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 5d226a94f0e0361c100930a7036181d47ecf1170
// H1 (proof): eb7329247ef3635ff81a1e408d1c6e2cc917eba7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "5d226a94f0e0361c100930a7036181d47ecf1170", h1: "eb7329247ef3635ff81a1e408d1c6e2cc917eba7" });
