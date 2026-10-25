// Commit-pinned verification for X-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 779f13cb3388ee4b679c37306f86aa86039629d3
// H1 (proof): c69a8a3950e84d50920840ab79763ea81b7ab121
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-12"], h0: "779f13cb3388ee4b679c37306f86aa86039629d3", h1: "c69a8a3950e84d50920840ab79763ea81b7ab121" });
