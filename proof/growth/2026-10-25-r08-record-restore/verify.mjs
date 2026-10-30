// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d57e4ef943c6dcb293cb27517ecf5cc032037972
// H1 (proof): a471b0f424a57c54672e47485bf0b82eb0f3748f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "d57e4ef943c6dcb293cb27517ecf5cc032037972", h1: "a471b0f424a57c54672e47485bf0b82eb0f3748f" });
