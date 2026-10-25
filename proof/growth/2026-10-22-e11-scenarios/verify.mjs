// Commit-pinned verification for E-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 84f08165fa41798fdf475c10611d4871806a2812
// H1 (proof): 29e67e91d283ef9b81b7fc02fadbcc5aff28eb9d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-11"], h0: "84f08165fa41798fdf475c10611d4871806a2812", h1: "29e67e91d283ef9b81b7fc02fadbcc5aff28eb9d" });
