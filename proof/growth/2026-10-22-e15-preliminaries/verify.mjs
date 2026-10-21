// Commit-pinned verification for E-15. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c24c9253038d8dc39e699a87177f7513950246fb
// H1 (proof): eb47fb74468ac9c4350cedf25f6f7a34fa1ee4be
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-15"], h0: "c24c9253038d8dc39e699a87177f7513950246fb", h1: "eb47fb74468ac9c4350cedf25f6f7a34fa1ee4be" });
