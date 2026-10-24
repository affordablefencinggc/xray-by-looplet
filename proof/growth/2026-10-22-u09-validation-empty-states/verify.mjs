// Commit-pinned verification for U-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c9066e0f756aac46ea066dcb4d6cf1a49a3b5afc
// H1 (proof): 566dd7416277a4592148f6dcc03d6ef1e545e1b7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-09"], h0: "c9066e0f756aac46ea066dcb4d6cf1a49a3b5afc", h1: "566dd7416277a4592148f6dcc03d6ef1e545e1b7" });
