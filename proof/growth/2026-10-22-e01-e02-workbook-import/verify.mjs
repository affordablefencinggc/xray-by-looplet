// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29
// H1 (proof): 4fafdc90e16887b48a57679b2db59a201d0d7a75
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29", h1: "4fafdc90e16887b48a57679b2db59a201d0d7a75" });
