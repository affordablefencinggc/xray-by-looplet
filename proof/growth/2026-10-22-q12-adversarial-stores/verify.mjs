// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): a67970b671d6c9cdc0e7fbc09f8df430eb23b759
// H1 (proof): 043b5d7092c20048101639c10ec2ea410f576ea5
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "a67970b671d6c9cdc0e7fbc09f8df430eb23b759", h1: "043b5d7092c20048101639c10ec2ea410f576ea5" });
