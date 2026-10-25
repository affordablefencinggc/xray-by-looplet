// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): dcdf0b79935e9a3714d6076138decf8b09a08bbe
// H1 (proof): c7144442b3bd4d315a03563637dd80a5ba98ac82
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "dcdf0b79935e9a3714d6076138decf8b09a08bbe", h1: "c7144442b3bd4d315a03563637dd80a5ba98ac82" });
