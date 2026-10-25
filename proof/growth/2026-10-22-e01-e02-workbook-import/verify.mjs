// Commit-pinned verification for E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 27058cf4692ab2417fc8243657d53b2501dde737
// H1 (proof): 19a238ae8e7182d1ebcb7b914d4a9ce2ca2bddb5
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-02"], h0: "27058cf4692ab2417fc8243657d53b2501dde737", h1: "19a238ae8e7182d1ebcb7b914d4a9ce2ca2bddb5" });
