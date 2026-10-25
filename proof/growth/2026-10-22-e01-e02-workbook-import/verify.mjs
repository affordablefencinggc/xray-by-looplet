// Commit-pinned verification for E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 723fa2e119f714bd8bc27bc83c984e18e59b6210
// H1 (proof): 0fd9746ba948365a7a7e76738d2f0dcec135ef26
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-02"], h0: "723fa2e119f714bd8bc27bc83c984e18e59b6210", h1: "0fd9746ba948365a7a7e76738d2f0dcec135ef26" });
