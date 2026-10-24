// Commit-pinned verification for D-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ab137009d797eaa6101b2df51f4806c8979c3add
// H1 (proof): a1b2425451a43e4046f09cbb7bf03ecc854004b7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["D-11"], h0: "ab137009d797eaa6101b2df51f4806c8979c3add", h1: "a1b2425451a43e4046f09cbb7bf03ecc854004b7" });
