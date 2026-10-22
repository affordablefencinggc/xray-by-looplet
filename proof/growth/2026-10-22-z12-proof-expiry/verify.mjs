// Commit-pinned verification for Z-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): a6c236fafbc390268f1fa41e2ba7084646172d62
// H1 (proof): a5ed86232dafe39124bdac650416e77809902a52
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-12"], h0: "a6c236fafbc390268f1fa41e2ba7084646172d62", h1: "a5ed86232dafe39124bdac650416e77809902a52" });
