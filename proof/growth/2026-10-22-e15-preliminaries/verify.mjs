// Commit-pinned verification for E-15. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 975a96847be05ee2d6dd624d66a79d6c15fab19a
// H1 (proof): 06c26c2c4c3c20a768a3829a92082cfac200d8de
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-15"], h0: "975a96847be05ee2d6dd624d66a79d6c15fab19a", h1: "06c26c2c4c3c20a768a3829a92082cfac200d8de" });
