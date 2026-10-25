// Commit-pinned verification for Q-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 88dd8db3db8434f58c7ebb45c427b017e9723ab3
// H1 (proof): 5333043f2f67113854763dfc696b047a7175782a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-04"], h0: "88dd8db3db8434f58c7ebb45c427b017e9723ab3", h1: "5333043f2f67113854763dfc696b047a7175782a" });
