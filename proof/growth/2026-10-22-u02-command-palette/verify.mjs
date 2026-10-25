// Commit-pinned verification for U-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 325212e7a94971c46af3e33e157f701f7659dcfe
// H1 (proof): 7ee5a5389ea0d5e560f4a533df048dc9326a4b9c
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-02"], h0: "325212e7a94971c46af3e33e157f701f7659dcfe", h1: "7ee5a5389ea0d5e560f4a533df048dc9326a4b9c" });
