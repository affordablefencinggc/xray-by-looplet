// Commit-pinned verification for X-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 0fe00a8011e60e49edf508df7bb64185a28101b8
// H1 (proof): ec410963e3acff91c9f475b4f825fe1b9ff5bc94
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-10"], h0: "0fe00a8011e60e49edf508df7bb64185a28101b8", h1: "ec410963e3acff91c9f475b4f825fe1b9ff5bc94" });
