// Commit-pinned verification for B-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 49170190054bd15c94fe60ae4450b71ff028554b
// H1 (proof): 87b60c787f4281450634b02d754992e4c4ca849d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-02"], h0: "49170190054bd15c94fe60ae4450b71ff028554b", h1: "87b60c787f4281450634b02d754992e4c4ca849d" });
