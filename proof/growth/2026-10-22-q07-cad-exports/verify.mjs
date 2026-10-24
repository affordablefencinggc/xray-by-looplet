// Commit-pinned verification for Q-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): e7000c9087b074243188ceac4dc6872dff2a9770
// H1 (proof): cabdedbf2db50c2ac251b230464b9bccfcded334
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-07"], h0: "e7000c9087b074243188ceac4dc6872dff2a9770", h1: "cabdedbf2db50c2ac251b230464b9bccfcded334" });
