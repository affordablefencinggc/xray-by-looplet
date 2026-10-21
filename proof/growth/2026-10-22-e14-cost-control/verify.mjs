// Commit-pinned verification for E-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 241913c908197c04864b550b995f7d8a781d69fc
// H1 (proof): ecc742bb26fb232a8e0c70ac3634f0e86100436d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-14"], h0: "241913c908197c04864b550b995f7d8a781d69fc", h1: "ecc742bb26fb232a8e0c70ac3634f0e86100436d" });
