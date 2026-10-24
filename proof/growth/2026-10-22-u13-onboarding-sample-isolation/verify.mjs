// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 0d4460e17ed1724085c5a6ea78524c39f8f99798
// H1 (proof): a235e2af05107022212e1c15f06a1a2db10d2c1d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "0d4460e17ed1724085c5a6ea78524c39f8f99798", h1: "a235e2af05107022212e1c15f06a1a2db10d2c1d" });
