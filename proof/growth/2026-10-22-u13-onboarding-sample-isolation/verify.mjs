// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 06dc090e694e951b23bd4b71b9b6fd15025fedfb
// H1 (proof): 3e6420cd29a3d6337103e4e0cab20cbfc90104f7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "06dc090e694e951b23bd4b71b9b6fd15025fedfb", h1: "3e6420cd29a3d6337103e4e0cab20cbfc90104f7" });
