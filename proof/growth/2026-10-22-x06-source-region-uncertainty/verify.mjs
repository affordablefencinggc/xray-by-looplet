// Commit-pinned verification for X-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 77c71ce70ced86a0b68f765dee8a060020d2acb9
// H1 (proof): ceca81030e51f20e09d355dbb928748ce0cf2c7a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-06"], h0: "77c71ce70ced86a0b68f765dee8a060020d2acb9", h1: "ceca81030e51f20e09d355dbb928748ce0cf2c7a" });
