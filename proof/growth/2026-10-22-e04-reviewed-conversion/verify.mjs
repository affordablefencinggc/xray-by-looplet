// Commit-pinned verification for E-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): a213eca9c4e5a15203dcc6cea13c69cd5b2d87c8
// H1 (proof): a4003a98df413921233f6983ad7fb7eef0c027a9
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-04"], h0: "a213eca9c4e5a15203dcc6cea13c69cd5b2d87c8", h1: "a4003a98df413921233f6983ad7fb7eef0c027a9" });
