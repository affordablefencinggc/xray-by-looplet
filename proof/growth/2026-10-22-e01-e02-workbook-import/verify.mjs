// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): a2758f675ddd844b1b99b7a114c45da12118daa3
// H1 (proof): 2ccf4f0871dad62824dff265eedc0dc2ea3aa7f4
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "a2758f675ddd844b1b99b7a114c45da12118daa3", h1: "2ccf4f0871dad62824dff265eedc0dc2ea3aa7f4" });
