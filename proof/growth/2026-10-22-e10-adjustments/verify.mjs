// Commit-pinned verification for E-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29
// H1 (proof): 30f6c24473017a3a34afc0b07052d146ae3fd785
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-10"], h0: "c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29", h1: "30f6c24473017a3a34afc0b07052d146ae3fd785" });
