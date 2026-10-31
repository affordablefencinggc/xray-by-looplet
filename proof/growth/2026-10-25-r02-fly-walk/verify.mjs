// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 04a3164820f917098790e02630f04ec106963edb
// H1 (proof): e0dc91e8a553aa736fe309e8409a85f52f60edb7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "04a3164820f917098790e02630f04ec106963edb", h1: "e0dc91e8a553aa736fe309e8409a85f52f60edb7" });
