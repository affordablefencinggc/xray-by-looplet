// Commit-pinned verification for E-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7254104aad1e466ed13299045fc530ff6294951e
// H1 (proof): 4fdd589f24bf4e1125ff132377812f5d2f182354
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-06"], h0: "7254104aad1e466ed13299045fc530ff6294951e", h1: "4fdd589f24bf4e1125ff132377812f5d2f182354" });
