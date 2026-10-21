// Commit-pinned verification for E-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 021f35822dee772192b34729665c30bd895c027a
// H1 (proof): 09a57757559402366a3298c682e555425bb1b3bf
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01"], h0: "021f35822dee772192b34729665c30bd895c027a", h1: "09a57757559402366a3298c682e555425bb1b3bf" });
