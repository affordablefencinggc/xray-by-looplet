// Commit-pinned verification for X-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): e5063f522e1a9ea392d1b38eea6fcb523693350a
// H1 (proof): ee860544694b6c1d05176465127585d6b802de4e
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-11"], h0: "e5063f522e1a9ea392d1b38eea6fcb523693350a", h1: "ee860544694b6c1d05176465127585d6b802de4e" });
