// Commit-pinned verification for R-08 and R-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e
// H1 (proof): 077f38ab7afd9124c2f1559479ebba8ee4cad6d8
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08","R-07"], h0: "f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e", h1: "077f38ab7afd9124c2f1559479ebba8ee4cad6d8" });
