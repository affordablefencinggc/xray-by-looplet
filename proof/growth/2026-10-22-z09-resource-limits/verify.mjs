// Commit-pinned verification for Z-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 325212e7a94971c46af3e33e157f701f7659dcfe
// H1 (proof): 9108139d55cf36c9dde66aa3268e70bfd4e050b1
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-09"], h0: "325212e7a94971c46af3e33e157f701f7659dcfe", h1: "9108139d55cf36c9dde66aa3268e70bfd4e050b1" });
