// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 70dbd26cc9fc7d178ce0829bc4156acaa757d54e
// H1 (proof): 1165cc87e562fe0bf43174c14f3386522454dceb
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "70dbd26cc9fc7d178ce0829bc4156acaa757d54e", h1: "1165cc87e562fe0bf43174c14f3386522454dceb" });
