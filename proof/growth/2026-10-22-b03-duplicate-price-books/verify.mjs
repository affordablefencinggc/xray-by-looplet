// Commit-pinned verification for B-03. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29
// H1 (proof): 923f5a7b42de10734cea979f2c403f605df49b60
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-03"], h0: "c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29", h1: "923f5a7b42de10734cea979f2c403f605df49b60" });
