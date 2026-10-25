// Commit-pinned verification for B-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): aad89a10e0b053f196a9530f769543e7d1917e11
// H1 (proof): 4563d9628e974072c20f878584b85e4f0b598d22
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-13"], h0: "aad89a10e0b053f196a9530f769543e7d1917e11", h1: "4563d9628e974072c20f878584b85e4f0b598d22" });
