// Commit-pinned verification for U-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9c8adefcbb73735ce7514dd4e3753910abcfb9bc
// H1 (proof): 226a85990a37f5ea3d739d0056e9273927db8120
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-09"], h0: "9c8adefcbb73735ce7514dd4e3753910abcfb9bc", h1: "226a85990a37f5ea3d739d0056e9273927db8120" });
