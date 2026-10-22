// Commit-pinned verification for E-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): cd2f03b2122aa07197343a52ef39696eaf7617c9
// H1 (proof): d4fd1e839c435d1c7296c2a91d0382560500b934
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-10"], h0: "cd2f03b2122aa07197343a52ef39696eaf7617c9", h1: "d4fd1e839c435d1c7296c2a91d0382560500b934" });
