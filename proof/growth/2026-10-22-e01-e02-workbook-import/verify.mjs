// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 05937e5d90eae8bedaf5734344edb7e7ec4cee87
// H1 (proof): 59d8afb7bebc522f8abbc386d115ccc59f147001
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "05937e5d90eae8bedaf5734344edb7e7ec4cee87", h1: "59d8afb7bebc522f8abbc386d115ccc59f147001" });
