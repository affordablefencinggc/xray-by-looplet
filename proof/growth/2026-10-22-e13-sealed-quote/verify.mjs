// Commit-pinned verification for E-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ddb16ab6205f6de8b12a856c29e935131a608aad
// H1 (proof): 46073db0be3119aabd6d726a568aca3b4bff801e
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-13"], h0: "ddb16ab6205f6de8b12a856c29e935131a608aad", h1: "46073db0be3119aabd6d726a568aca3b4bff801e" });
