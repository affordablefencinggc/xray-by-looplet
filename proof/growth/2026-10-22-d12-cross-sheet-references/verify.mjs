// Commit-pinned verification for D-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): cd5ac564288687b7ff6facd95d4fefe1614a1b98
// H1 (proof): 8aedba598728191b3e707e9efca644dafb553201
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["D-12"], h0: "cd5ac564288687b7ff6facd95d4fefe1614a1b98", h1: "8aedba598728191b3e707e9efca644dafb553201" });
