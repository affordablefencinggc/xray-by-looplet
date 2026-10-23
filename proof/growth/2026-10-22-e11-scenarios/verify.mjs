// Commit-pinned verification for E-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29
// H1 (proof): 912d5389f83b91d39643032b297e8f1e72a527f7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-11"], h0: "c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29", h1: "912d5389f83b91d39643032b297e8f1e72a527f7" });
