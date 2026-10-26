// Commit-pinned verification for E-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): b915bec5306740e98ffa2a63a22e088f2eaf8137
// H1 (proof): 0e1374476fbfc51963949329d42320ff4c82a6d8
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-06"], h0: "b915bec5306740e98ffa2a63a22e088f2eaf8137", h1: "0e1374476fbfc51963949329d42320ff4c82a6d8" });
