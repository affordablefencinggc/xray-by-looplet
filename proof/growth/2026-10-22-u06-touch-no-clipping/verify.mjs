// Commit-pinned verification for U-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c1741321cdd1c3245bae1adb3f3833b8a74a3d6b
// H1 (proof): 2abfd0234d62258c4099e59cd452ce39862a3ef8
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-06"], h0: "c1741321cdd1c3245bae1adb3f3833b8a74a3d6b", h1: "2abfd0234d62258c4099e59cd452ce39862a3ef8" });
