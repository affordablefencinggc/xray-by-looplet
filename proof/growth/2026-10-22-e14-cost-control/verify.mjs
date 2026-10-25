// Commit-pinned verification for E-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 43012bbfdd20dcf1b205ee6a479529303ee3f10d
// H1 (proof): 705a015a021dbc6350b1778c4a4af135d7ec0f02
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-14"], h0: "43012bbfdd20dcf1b205ee6a479529303ee3f10d", h1: "705a015a021dbc6350b1778c4a4af135d7ec0f02" });
