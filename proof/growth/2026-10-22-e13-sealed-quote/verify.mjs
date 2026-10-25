// Commit-pinned verification for E-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 0aea40c900086846124e7eaa3f64f605dd795945
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-13"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "0aea40c900086846124e7eaa3f64f605dd795945" });
