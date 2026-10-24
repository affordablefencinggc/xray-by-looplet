// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): edb22dce9db4fcfa033cb231c26989b84adfdd40
// H1 (proof): adf6f144455efdc708185553191b7d274fcd71bd
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "edb22dce9db4fcfa033cb231c26989b84adfdd40", h1: "adf6f144455efdc708185553191b7d274fcd71bd" });
