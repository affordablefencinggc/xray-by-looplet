// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): cd2f03b2122aa07197343a52ef39696eaf7617c9
// H1 (proof): f843f3458ba50ce528366eb37202eff97e1675b7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "cd2f03b2122aa07197343a52ef39696eaf7617c9", h1: "f843f3458ba50ce528366eb37202eff97e1675b7" });
