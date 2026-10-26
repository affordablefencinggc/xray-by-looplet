// Commit-pinned verification for Q-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1d2f3f206c19804a03dfc793bb7f88b2cff4be60
// H1 (proof): 72fa41d188d9d8c897aa2e9b5ce39264176a14b6
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-04"], h0: "1d2f3f206c19804a03dfc793bb7f88b2cff4be60", h1: "72fa41d188d9d8c897aa2e9b5ce39264176a14b6" });
