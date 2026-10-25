// Commit-pinned verification for U-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 325212e7a94971c46af3e33e157f701f7659dcfe
// H1 (proof): 375810225111a0d3794eeea9f131e0c8d008e335
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-01"], h0: "325212e7a94971c46af3e33e157f701f7659dcfe", h1: "375810225111a0d3794eeea9f131e0c8d008e335" });
