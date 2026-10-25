// Commit-pinned verification for E-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): af7740903fddb8ac404771b8467b5c3ed2c8c4f1
// H1 (proof): 39427ba8ab9bfb726bfbdcf9ab3fbe97b35b552c
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-07"], h0: "af7740903fddb8ac404771b8467b5c3ed2c8c4f1", h1: "39427ba8ab9bfb726bfbdcf9ab3fbe97b35b552c" });
