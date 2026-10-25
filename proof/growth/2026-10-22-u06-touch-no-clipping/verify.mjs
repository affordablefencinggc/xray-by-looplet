// Commit-pinned verification for U-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 96f29faed51067f08d5632844576b5ebb449515b
// H1 (proof): 40119d3525152ff1dbc49e3531b5bca7af9f157c
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-06"], h0: "96f29faed51067f08d5632844576b5ebb449515b", h1: "40119d3525152ff1dbc49e3531b5bca7af9f157c" });
