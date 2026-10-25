// Commit-pinned verification for B-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): b64ae8a4daf5c3251e4e63113e7eda8de5e046ec
// H1 (proof): 38401c9aac243454866b61622f5dcd36a64e6fc7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["B-02"], h0: "b64ae8a4daf5c3251e4e63113e7eda8de5e046ec", h1: "38401c9aac243454866b61622f5dcd36a64e6fc7" });
