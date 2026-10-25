// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 43f0c6b5b6764e05b03d0b39fbca893887b75a8d
// H1 (proof): 6f77d693b5711bea7bd9142918e41aa62d855422
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "43f0c6b5b6764e05b03d0b39fbca893887b75a8d", h1: "6f77d693b5711bea7bd9142918e41aa62d855422" });
