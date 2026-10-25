// Commit-pinned verification for C-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2d76c3b0e0d1873c791d2dc3da4e601b48852d55
// H1 (proof): 86a35a04e397b02cd7d8292f2346ea53efd55577
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["C-12"], h0: "2d76c3b0e0d1873c791d2dc3da4e601b48852d55", h1: "86a35a04e397b02cd7d8292f2346ea53efd55577" });
