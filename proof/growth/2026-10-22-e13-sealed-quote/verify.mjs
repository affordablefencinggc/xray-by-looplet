// Commit-pinned verification for E-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29
// H1 (proof): a59578e91fce916fa4686cbfbaab73ac0987097b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-13"], h0: "c0ae4941fdf0c635c2b5fe081c0aae0f197dfe29", h1: "a59578e91fce916fa4686cbfbaab73ac0987097b" });
