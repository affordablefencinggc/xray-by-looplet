// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ac8cb5d5fa9f37aa896ee565775dca21e302ba2c
// H1 (proof): aec97c5a83749b13c2d0b04f38866699f7499594
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "ac8cb5d5fa9f37aa896ee565775dca21e302ba2c", h1: "aec97c5a83749b13c2d0b04f38866699f7499594" });
