// Commit-pinned verification for E-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9f430b4af450a3e1c89e4135ffb9eabb187f5e29
// H1 (proof): 8900ee003148cd0d1306eb3848e5b22fc112ea27
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-07"], h0: "9f430b4af450a3e1c89e4135ffb9eabb187f5e29", h1: "8900ee003148cd0d1306eb3848e5b22fc112ea27" });
