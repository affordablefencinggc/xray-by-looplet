// Commit-pinned verification for U-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1d2f3f206c19804a03dfc793bb7f88b2cff4be60
// H1 (proof): 2b77e7a42c102a544fd2c18952eb93a2ad72e675
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-02"], h0: "1d2f3f206c19804a03dfc793bb7f88b2cff4be60", h1: "2b77e7a42c102a544fd2c18952eb93a2ad72e675" });
