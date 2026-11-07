// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 54b033502b274fc2d0daca7ffcb7aedd150eb2cd
// H1 (proof): 49c94dc5bfbe167ef18ace98d23afcf97fb25eeb
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "54b033502b274fc2d0daca7ffcb7aedd150eb2cd", h1: "49c94dc5bfbe167ef18ace98d23afcf97fb25eeb" });
