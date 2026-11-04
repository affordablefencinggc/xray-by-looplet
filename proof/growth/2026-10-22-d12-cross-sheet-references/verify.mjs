// Commit-pinned verification for D-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a33dc44351e4a4f2ca8b1cae3b095bb3cc0b302
// H1 (proof): 8ab2404a7dbafedef72f6f725771d81bfbfab26a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["D-12"], h0: "9a33dc44351e4a4f2ca8b1cae3b095bb3cc0b302", h1: "8ab2404a7dbafedef72f6f725771d81bfbfab26a" });
