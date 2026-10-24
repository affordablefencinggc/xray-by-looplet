// Commit-pinned verification for D-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): cd5ac564288687b7ff6facd95d4fefe1614a1b98
// H1 (proof): dcd16f4f48642536324d78db8aee1afd7897e558
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["D-12"], h0: "cd5ac564288687b7ff6facd95d4fefe1614a1b98", h1: "dcd16f4f48642536324d78db8aee1afd7897e558" });
