// Commit-pinned verification for U-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): edb22dce9db4fcfa033cb231c26989b84adfdd40
// H1 (proof): c63a0f307f73355dcd24df3d2bb952f6defa8040
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-01"], h0: "edb22dce9db4fcfa033cb231c26989b84adfdd40", h1: "c63a0f307f73355dcd24df3d2bb952f6defa8040" });
