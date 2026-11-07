// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7e3a578404a89905ce9738d4129b6e772e26316d
// H1 (proof): a0fccc6f6a4cf31ef7c519a9dee6036cddc97167
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "7e3a578404a89905ce9738d4129b6e772e26316d", h1: "a0fccc6f6a4cf31ef7c519a9dee6036cddc97167" });
