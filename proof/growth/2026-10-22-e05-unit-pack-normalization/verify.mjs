// Commit-pinned verification for E-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9a85603b6c3427ba949d49ab3b5c292751059763
// H1 (proof): 6fe51bd16efe4c54c90575f75247691560eb6085
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-05"], h0: "9a85603b6c3427ba949d49ab3b5c292751059763", h1: "6fe51bd16efe4c54c90575f75247691560eb6085" });
