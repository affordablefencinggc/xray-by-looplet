// Commit-pinned verification for X-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 4e9d1d844c3eaa1d318dfaefa71ea540b7764a4f
// H1 (proof): 2cafe8536f50de908c0e4638211028e3dc525900
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-08"], h0: "4e9d1d844c3eaa1d318dfaefa71ea540b7764a4f", h1: "2cafe8536f50de908c0e4638211028e3dc525900" });
