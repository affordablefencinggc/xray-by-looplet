// Commit-pinned verification for C-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): e80333a82aacc6d9578f4affca7efda7389abaae
// H1 (proof): c7b27866c136c0b79bd3daf6911cb49cdb7385e5
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["C-12"], h0: "e80333a82aacc6d9578f4affca7efda7389abaae", h1: "c7b27866c136c0b79bd3daf6911cb49cdb7385e5" });
