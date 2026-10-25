// Commit-pinned verification for E-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): efa5174556435dc98f1d057a8eb4473a80a7b943
// H1 (proof): ee0cf7196256b61539abd45018e18a8604918d93
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-10"], h0: "efa5174556435dc98f1d057a8eb4473a80a7b943", h1: "ee0cf7196256b61539abd45018e18a8604918d93" });
