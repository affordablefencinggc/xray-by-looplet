// Commit-pinned verification for B-03. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 28a55fbcdd52c2fc758bc61d4756268bd26ffc07
// H1 (proof): bd0847b729042be2cd0708d1066022a78eb5f5d1
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-03"], h0: "28a55fbcdd52c2fc758bc61d4756268bd26ffc07", h1: "bd0847b729042be2cd0708d1066022a78eb5f5d1" });
