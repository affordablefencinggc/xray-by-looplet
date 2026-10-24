// Commit-pinned verification for U-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7b8a9ae78656feb433f6e0b7928d79c332bad5a6
// H1 (proof): 958ff6d2a57c6fcba3f3ce4e30823f3ca14115a2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-02"], h0: "7b8a9ae78656feb433f6e0b7928d79c332bad5a6", h1: "958ff6d2a57c6fcba3f3ce4e30823f3ca14115a2" });
