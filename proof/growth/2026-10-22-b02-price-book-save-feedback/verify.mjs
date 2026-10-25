// Commit-pinned verification for B-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ea74bf88a9868139c9d3566af661f2333af39e59
// H1 (proof): 4471806c183a924aee23a8374e2f2157e0e976da
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-02"], h0: "ea74bf88a9868139c9d3566af661f2333af39e59", h1: "4471806c183a924aee23a8374e2f2157e0e976da" });
