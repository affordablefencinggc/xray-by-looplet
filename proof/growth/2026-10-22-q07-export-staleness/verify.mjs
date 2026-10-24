// Commit-pinned verification for Q-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 980232f7f170bcbdec3c31d37e630310a7f65c97
// H1 (proof): b188b692a5e67ae9d433281b7b3dc072d634ce6a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-07"], h0: "980232f7f170bcbdec3c31d37e630310a7f65c97", h1: "b188b692a5e67ae9d433281b7b3dc072d634ce6a" });
