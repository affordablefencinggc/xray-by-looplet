// Commit-pinned verification for U-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ae36bdcfe032eda2913d5e25722828e4b21dbcb2
// H1 (proof): 7701ca191c58e0c5cc1a79073e257b6ab830619b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-05"], h0: "ae36bdcfe032eda2913d5e25722828e4b21dbcb2", h1: "7701ca191c58e0c5cc1a79073e257b6ab830619b" });
