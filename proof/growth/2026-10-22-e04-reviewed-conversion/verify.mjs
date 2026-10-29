// Commit-pinned verification for E-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ac8cb5d5fa9f37aa896ee565775dca21e302ba2c
// H1 (proof): b3cd626c17d0910ec743c7a44a616246163d0702
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-04"], h0: "ac8cb5d5fa9f37aa896ee565775dca21e302ba2c", h1: "b3cd626c17d0910ec743c7a44a616246163d0702" });
