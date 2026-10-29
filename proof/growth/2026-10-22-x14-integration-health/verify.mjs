// Commit-pinned verification for X-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 07a71cc8db27767c271dc31b47a77cfc414f8853
// H1 (proof): fc7dbb052bf3e5a96aa82cdf3f6c07c097bc1963
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-14"], h0: "07a71cc8db27767c271dc31b47a77cfc414f8853", h1: "fc7dbb052bf3e5a96aa82cdf3f6c07c097bc1963" });
