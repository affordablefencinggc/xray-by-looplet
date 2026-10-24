// Commit-pinned verification for T-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 30a4cf887b4a30952f7bd836087c097261547a2d
// H1 (proof): 94063d90a57a2c852e043a3735888cff3d045b59
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["T-08"], h0: "30a4cf887b4a30952f7bd836087c097261547a2d", h1: "94063d90a57a2c852e043a3735888cff3d045b59" });
