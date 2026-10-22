// Commit-pinned verification for X-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): db7710f9251a9291e53c116d15822cf314bf24b3
// H1 (proof): 4cc3657e41cfd799c4fc3c06267d09dd746c9da5
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-06"], h0: "db7710f9251a9291e53c116d15822cf314bf24b3", h1: "4cc3657e41cfd799c4fc3c06267d09dd746c9da5" });
