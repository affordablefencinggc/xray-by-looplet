// Commit-pinned verification for E-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f5649cbb506d5696e75b182b54cd26948927edc9
// H1 (proof): 0d9a00fc5376e2ff1210b7f2effcb0dd9781a4d6
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-05"], h0: "f5649cbb506d5696e75b182b54cd26948927edc9", h1: "0d9a00fc5376e2ff1210b7f2effcb0dd9781a4d6" });
