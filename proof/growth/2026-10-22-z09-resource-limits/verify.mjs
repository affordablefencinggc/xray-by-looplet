// Commit-pinned verification for Z-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 72f8a36beee7f3bbea1e7995ebf447b55078ec2d
// H1 (proof): ddee7c9fe90002af37989c7ac6e4cfb4c2f86576
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-09"], h0: "72f8a36beee7f3bbea1e7995ebf447b55078ec2d", h1: "ddee7c9fe90002af37989c7ac6e4cfb4c2f86576" });
