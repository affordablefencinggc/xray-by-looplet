// Commit-pinned verification for B-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ea274c04e4a05f7e4d7006fe93bd2bade6eccbc5
// H1 (proof): af2447cc2563eb8e1d349cd43a902c1dc9c2bf4d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-02"], h0: "ea274c04e4a05f7e4d7006fe93bd2bade6eccbc5", h1: "af2447cc2563eb8e1d349cd43a902c1dc9c2bf4d" });
