// Commit-pinned verification for E-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 2adb56f4138590c04143af736fdc3b38df2143f4
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-11"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "2adb56f4138590c04143af736fdc3b38df2143f4" });
