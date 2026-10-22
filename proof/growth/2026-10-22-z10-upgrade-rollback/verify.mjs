// Commit-pinned verification for Z-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2cdd71a3264ba141e75911de62e5717bb787703a
// H1 (proof): ecd61aa5889747c95fa4bdd2fed5ad0f2848c51b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-10"], h0: "2cdd71a3264ba141e75911de62e5717bb787703a", h1: "ecd61aa5889747c95fa4bdd2fed5ad0f2848c51b" });
