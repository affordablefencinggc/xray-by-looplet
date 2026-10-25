// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 27058cf4692ab2417fc8243657d53b2501dde737
// H1 (proof): 08b226aaaf34635327db8c253138c101fc8a6c1a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "27058cf4692ab2417fc8243657d53b2501dde737", h1: "08b226aaaf34635327db8c253138c101fc8a6c1a" });
