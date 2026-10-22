// Commit-pinned verification for X-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9aaa661efefe888197fbeeefccecdc754b711a3c
// H1 (proof): 1d5f575d7a8c93e399c35337c608002e63049a96
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-10"], h0: "9aaa661efefe888197fbeeefccecdc754b711a3c", h1: "1d5f575d7a8c93e399c35337c608002e63049a96" });
