// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 43f0c6b5b6764e05b03d0b39fbca893887b75a8d
// H1 (proof): a93ca6235460a421f6cc054b78ac353d1cd30dfc
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "43f0c6b5b6764e05b03d0b39fbca893887b75a8d", h1: "a93ca6235460a421f6cc054b78ac353d1cd30dfc" });
