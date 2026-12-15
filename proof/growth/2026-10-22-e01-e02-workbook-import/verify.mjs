// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): e255ddb670928d870dd210ad5a85afb3d0320720
// H1 (proof): 95b6da5b9f6a9c7bb82fdb4c5dfed1bf087d6c05
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "e255ddb670928d870dd210ad5a85afb3d0320720", h1: "95b6da5b9f6a9c7bb82fdb4c5dfed1bf087d6c05" });
