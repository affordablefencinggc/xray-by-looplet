// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ec7d79a655b53799deafbaed391a18f6be0b9b86
// H1 (proof): ba570129cba86ec00bdb9b4b11c7dd285275b4f5
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "ec7d79a655b53799deafbaed391a18f6be0b9b86", h1: "ba570129cba86ec00bdb9b4b11c7dd285275b4f5" });
