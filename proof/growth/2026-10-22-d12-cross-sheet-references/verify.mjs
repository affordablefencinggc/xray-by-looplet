// Commit-pinned verification for D-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): df06704652b11b809acbcb80c18b4abea05e38af
// H1 (proof): aa6ad01af7305be8bf6c4d2994b613817fc5aa38
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["D-12"], h0: "df06704652b11b809acbcb80c18b4abea05e38af", h1: "aa6ad01af7305be8bf6c4d2994b613817fc5aa38" });
