// Commit-pinned verification for D-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 67987a4e12287f42fd0df3fd5b15dd87996a9c9a
// H1 (proof): e3730afc69ca1cb5fd2b17db5e6968964249792f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["D-12"], h0: "67987a4e12287f42fd0df3fd5b15dd87996a9c9a", h1: "e3730afc69ca1cb5fd2b17db5e6968964249792f" });
