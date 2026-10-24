// Commit-pinned verification for E-15. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 416930a64545aab193ad557cebe6063ab04adb22
// H1 (proof): b1682a5ebc3eec9a67be38a174d5392477ea1948
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-15"], h0: "416930a64545aab193ad557cebe6063ab04adb22", h1: "b1682a5ebc3eec9a67be38a174d5392477ea1948" });
