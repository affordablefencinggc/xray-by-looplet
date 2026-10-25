// Commit-pinned verification for E-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 4942dda097bdb3faac84e00e1719d47f80311eff
// H1 (proof): ff5315999c48619bdb3fa30bbe69e4afaf8f2f01
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-06"], h0: "4942dda097bdb3faac84e00e1719d47f80311eff", h1: "ff5315999c48619bdb3fa30bbe69e4afaf8f2f01" });
