// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c48ba8f2b2c3e705f9ced033dd69c7a824b96335
// H1 (proof): 9e87310ee637e6210f87f712c10a328c12a3de08
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "c48ba8f2b2c3e705f9ced033dd69c7a824b96335", h1: "9e87310ee637e6210f87f712c10a328c12a3de08" });
