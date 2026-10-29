// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ba07277ba2a7f4681fad1e31376cdb666bbc4967
// H1 (proof): b647b3f8d462914fee6c0daddba0e07219c75434
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "ba07277ba2a7f4681fad1e31376cdb666bbc4967", h1: "b647b3f8d462914fee6c0daddba0e07219c75434" });
