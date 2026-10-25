// Commit-pinned verification for E-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): c1af77028491c67136a97656d6e9e64a4ca04624
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-06"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "c1af77028491c67136a97656d6e9e64a4ca04624" });
