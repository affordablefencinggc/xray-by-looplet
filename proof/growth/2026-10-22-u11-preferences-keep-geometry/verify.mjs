// Commit-pinned verification for U-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 836bdede52bd1faf69e7bc8d2ed898b491f18940
// H1 (proof): 26d2c531c872a546eaff2fdf8a8c6b8101cfffee
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-11"], h0: "836bdede52bd1faf69e7bc8d2ed898b491f18940", h1: "26d2c531c872a546eaff2fdf8a8c6b8101cfffee" });
