// Commit-pinned verification for E-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 6e9d1ab0e7e83005dae2f88e55ba967b01b5d4e5
// H1 (proof): 3bcdd609b8a1e51f1c0335013f9385fdb6fe90f0
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-11"], h0: "6e9d1ab0e7e83005dae2f88e55ba967b01b5d4e5", h1: "3bcdd609b8a1e51f1c0335013f9385fdb6fe90f0" });
