// Commit-pinned verification for E-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 607b2c4d25e88e953db2a04470b5677ea44edfd8
// H1 (proof): a95abf7ec1ce98f8c4b4201b6fa239f9da11500d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-05"], h0: "607b2c4d25e88e953db2a04470b5677ea44edfd8", h1: "a95abf7ec1ce98f8c4b4201b6fa239f9da11500d" });
