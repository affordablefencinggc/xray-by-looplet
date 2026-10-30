// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ec7d79a655b53799deafbaed391a18f6be0b9b86
// H1 (proof): e92be330386229f2851326a81ca1f8d2c29f4e81
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "ec7d79a655b53799deafbaed391a18f6be0b9b86", h1: "e92be330386229f2851326a81ca1f8d2c29f4e81" });
