// Commit-pinned verification for Z-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): edb22dce9db4fcfa033cb231c26989b84adfdd40
// H1 (proof): a0bbfa7de284188efa654308db78ab98be6d8ccf
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-09"], h0: "edb22dce9db4fcfa033cb231c26989b84adfdd40", h1: "a0bbfa7de284188efa654308db78ab98be6d8ccf" });
