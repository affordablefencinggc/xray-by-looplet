// Commit-pinned verification for E-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): b11d1dcdf51c73aaa89593167765e1623b1204ee
// H1 (proof): 5cf036d6eb8f5bb52c4245109dcfd485f8402840
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-14"], h0: "b11d1dcdf51c73aaa89593167765e1623b1204ee", h1: "5cf036d6eb8f5bb52c4245109dcfd485f8402840" });
