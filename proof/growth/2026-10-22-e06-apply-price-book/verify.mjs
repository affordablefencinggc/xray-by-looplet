// Commit-pinned verification for E-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 0763e6f713473e2b840148feec955ce1bdac1415
// H1 (proof): 731018d59c16a893934b45674755b829d8acf728
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-06"], h0: "0763e6f713473e2b840148feec955ce1bdac1415", h1: "731018d59c16a893934b45674755b829d8acf728" });
