// Commit-pinned verification for Z-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 89b48ce2c9db76e22c628c7da947239d3fd38bd4
// H1 (proof): 6c169a1a07a50215c80c0a175bed3603678024db
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-09"], h0: "89b48ce2c9db76e22c628c7da947239d3fd38bd4", h1: "6c169a1a07a50215c80c0a175bed3603678024db" });
