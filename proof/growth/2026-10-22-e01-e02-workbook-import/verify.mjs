// Commit-pinned verification for E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d20664a6b7181727e8cedee41cf3e3a0dd1a139e
// H1 (proof): ec5ef60773113e6d7c16d937689b949ef87c616b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-02"], h0: "d20664a6b7181727e8cedee41cf3e3a0dd1a139e", h1: "ec5ef60773113e6d7c16d937689b949ef87c616b" });
