// Commit-pinned verification for Q-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448
// H1 (proof): e8f536dffa9ebef3835dd193ff3616b7a5e5dc71
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-04"], h0: "8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448", h1: "e8f536dffa9ebef3835dd193ff3616b7a5e5dc71" });
