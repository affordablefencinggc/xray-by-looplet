// Commit-pinned verification for E-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c950451268e14eec8b122c6a3936cc5ea0b62146
// H1 (proof): 75160cc262fb9d90206ad4bdd2bdac631b67213a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-14"], h0: "c950451268e14eec8b122c6a3936cc5ea0b62146", h1: "75160cc262fb9d90206ad4bdd2bdac631b67213a" });
