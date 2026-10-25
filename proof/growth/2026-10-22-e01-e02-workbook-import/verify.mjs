// Commit-pinned verification for E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): a2758f675ddd844b1b99b7a114c45da12118daa3
// H1 (proof): 60510e7b11aac3ef1dbacd3a759ecd82c0494c2d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-02"], h0: "a2758f675ddd844b1b99b7a114c45da12118daa3", h1: "60510e7b11aac3ef1dbacd3a759ecd82c0494c2d" });
