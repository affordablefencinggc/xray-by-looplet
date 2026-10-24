// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 6caa353f217ce9edb8922ca3927800e450896cf5
// H1 (proof): bf4535b6f2909579a268f70184903ad6280435ca
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "6caa353f217ce9edb8922ca3927800e450896cf5", h1: "bf4535b6f2909579a268f70184903ad6280435ca" });
