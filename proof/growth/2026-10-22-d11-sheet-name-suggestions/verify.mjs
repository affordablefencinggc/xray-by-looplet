// Commit-pinned verification for D-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): edb22dce9db4fcfa033cb231c26989b84adfdd40
// H1 (proof): bdb4d85b57bc0cfdde8edfb4467022f4dfb995af
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["D-11"], h0: "edb22dce9db4fcfa033cb231c26989b84adfdd40", h1: "bdb4d85b57bc0cfdde8edfb4467022f4dfb995af" });
