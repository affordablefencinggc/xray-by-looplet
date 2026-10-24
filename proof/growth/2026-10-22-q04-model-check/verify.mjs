// Commit-pinned verification for Q-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): cd98437ea9624ae3cad054b133959840203419eb
// H1 (proof): 0cdf15189e419e2c3a8cc29a2eb361c339fdb6d2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-04"], h0: "cd98437ea9624ae3cad054b133959840203419eb", h1: "0cdf15189e419e2c3a8cc29a2eb361c339fdb6d2" });
