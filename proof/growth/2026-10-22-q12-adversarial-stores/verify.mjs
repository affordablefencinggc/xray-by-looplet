// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 56d201937c10389a4e6ca152543fe5582f21c2c3
// H1 (proof): 3136dc33eda783983aba6a32247fc1a1002a9082
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "56d201937c10389a4e6ca152543fe5582f21c2c3", h1: "3136dc33eda783983aba6a32247fc1a1002a9082" });
