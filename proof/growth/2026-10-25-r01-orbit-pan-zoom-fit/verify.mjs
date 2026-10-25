// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 5d226a94f0e0361c100930a7036181d47ecf1170
// H1 (proof): 70c26c9aecac23ee22d89788ec0155b9e08273f2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "5d226a94f0e0361c100930a7036181d47ecf1170", h1: "70c26c9aecac23ee22d89788ec0155b9e08273f2" });
