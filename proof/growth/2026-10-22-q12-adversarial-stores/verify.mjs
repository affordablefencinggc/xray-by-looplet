// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c3c2ede98cd660d565aada65f9c2862690da1998
// H1 (proof): 06db9f133df6bec1d75170771431d8ff6014de40
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "c3c2ede98cd660d565aada65f9c2862690da1998", h1: "06db9f133df6bec1d75170771431d8ff6014de40" });
