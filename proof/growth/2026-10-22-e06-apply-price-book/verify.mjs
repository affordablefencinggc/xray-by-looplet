// Commit-pinned verification for E-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8ba6c151c11d09aeb3c2bddeffc63b8b4383b5e5
// H1 (proof): 968492e593fdfce1880f6b6fa26518f9e1792ddc
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-06"], h0: "8ba6c151c11d09aeb3c2bddeffc63b8b4383b5e5", h1: "968492e593fdfce1880f6b6fa26518f9e1792ddc" });
