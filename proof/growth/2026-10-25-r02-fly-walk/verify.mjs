// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ae984f5a7c34d7ebd11f05f3166bc6fc5dc00da5
// H1 (proof): a0279d09ffa652a21060fa7d8088f9b39619fa3d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "ae984f5a7c34d7ebd11f05f3166bc6fc5dc00da5", h1: "a0279d09ffa652a21060fa7d8088f9b39619fa3d" });
