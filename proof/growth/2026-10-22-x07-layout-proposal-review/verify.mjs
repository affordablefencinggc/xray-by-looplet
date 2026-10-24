// Commit-pinned verification for X-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c04bf2aeea9d09f63facce0d3811fd9858fa67c9
// H1 (proof): ff904ad58755d1fd327c423df79f4015003c9355
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-07"], h0: "c04bf2aeea9d09f63facce0d3811fd9858fa67c9", h1: "ff904ad58755d1fd327c423df79f4015003c9355" });
