// Commit-pinned verification for T-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9c8adefcbb73735ce7514dd4e3753910abcfb9bc
// H1 (proof): b07c2d3d219a659be97e750cc75978609080a1b5
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["T-08"], h0: "9c8adefcbb73735ce7514dd4e3753910abcfb9bc", h1: "b07c2d3d219a659be97e750cc75978609080a1b5" });
