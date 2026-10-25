// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e
// H1 (proof): cedc7a006aa1f5746a432e7b31236db8cbaddf2e
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e", h1: "cedc7a006aa1f5746a432e7b31236db8cbaddf2e" });
