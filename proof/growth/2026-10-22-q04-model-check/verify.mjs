// Commit-pinned verification for Q-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 325212e7a94971c46af3e33e157f701f7659dcfe
// H1 (proof): 19fe5c46359a13ec4a6d8aa0875560fb658cd512
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-04"], h0: "325212e7a94971c46af3e33e157f701f7659dcfe", h1: "19fe5c46359a13ec4a6d8aa0875560fb658cd512" });
