// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 36ca20528f28a98371dbb836d0c38afd8778cd3f
// H1 (proof): 8ae4fb9f9f518a69f955ea384611fe3f60614512
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "36ca20528f28a98371dbb836d0c38afd8778cd3f", h1: "8ae4fb9f9f518a69f955ea384611fe3f60614512" });
