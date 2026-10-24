// Commit-pinned verification for Q-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7c33c3650a34bea8eb3c7b9a75fe950757e2e19c
// H1 (proof): 7a1d2396527d6e1015901ef2edfa16c651937d83
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-04"], h0: "7c33c3650a34bea8eb3c7b9a75fe950757e2e19c", h1: "7a1d2396527d6e1015901ef2edfa16c651937d83" });
