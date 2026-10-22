// Commit-pinned verification for U-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): a70954ea9e966a82f7389d0e96a1e051cbe4b08e
// H1 (proof): fad7606b7ca0a444be2c1ccc1f1cc991ffdc0ea3
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-04"], h0: "a70954ea9e966a82f7389d0e96a1e051cbe4b08e", h1: "fad7606b7ca0a444be2c1ccc1f1cc991ffdc0ea3" });
