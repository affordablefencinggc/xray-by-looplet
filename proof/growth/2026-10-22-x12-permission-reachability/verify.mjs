// Commit-pinned verification for X-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 76d74b26a6d058f0f6da60310e011f66f45faba0
// H1 (proof): dffb1b8ba4c2cd5488657b8517d6548024840654
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-12"], h0: "76d74b26a6d058f0f6da60310e011f66f45faba0", h1: "dffb1b8ba4c2cd5488657b8517d6548024840654" });
