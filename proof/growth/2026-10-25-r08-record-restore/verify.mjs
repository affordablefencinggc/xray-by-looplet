// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d57e4ef943c6dcb293cb27517ecf5cc032037972
// H1 (proof): 13268ef9b8dd291d2fc4883221bfdf62153df15d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "d57e4ef943c6dcb293cb27517ecf5cc032037972", h1: "13268ef9b8dd291d2fc4883221bfdf62153df15d" });
