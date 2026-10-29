// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 60daad7c12e23be0d9b8288f4b263fcb6ad39bae
// H1 (proof): 9865a2faab339af59620eec3cfacb39a22277299
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "60daad7c12e23be0d9b8288f4b263fcb6ad39bae", h1: "9865a2faab339af59620eec3cfacb39a22277299" });
