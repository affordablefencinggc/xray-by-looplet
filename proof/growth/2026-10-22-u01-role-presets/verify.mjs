// Commit-pinned verification for U-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f3020452db933a6eb736e56caaccdd5de11e48e7
// H1 (proof): a57688df5687640e5325200dd44273f03cedc670
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-01"], h0: "f3020452db933a6eb736e56caaccdd5de11e48e7", h1: "a57688df5687640e5325200dd44273f03cedc670" });
