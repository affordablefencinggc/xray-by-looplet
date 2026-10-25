// Commit-pinned verification for E-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1fe56c3df1773f59af76a286541480568a2dfbe6
// H1 (proof): 778daef03d4796037cd8df545dcfdb7d7db2c9fd
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-13"], h0: "1fe56c3df1773f59af76a286541480568a2dfbe6", h1: "778daef03d4796037cd8df545dcfdb7d7db2c9fd" });
