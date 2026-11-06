// Commit-pinned verification for D-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 67987a4e12287f42fd0df3fd5b15dd87996a9c9a
// H1 (proof): a1d8da2d5821374041d315e3d66bd7b63ea6cf47
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["D-12"], h0: "67987a4e12287f42fd0df3fd5b15dd87996a9c9a", h1: "a1d8da2d5821374041d315e3d66bd7b63ea6cf47" });
