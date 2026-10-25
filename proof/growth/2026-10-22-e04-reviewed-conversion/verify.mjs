// Commit-pinned verification for E-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 36c171a140e9946dc022f2c8ca797a827d190358
// H1 (proof): 8204f9c1301756189972f6601e531abd92d91633
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-04"], h0: "36c171a140e9946dc022f2c8ca797a827d190358", h1: "8204f9c1301756189972f6601e531abd92d91633" });
