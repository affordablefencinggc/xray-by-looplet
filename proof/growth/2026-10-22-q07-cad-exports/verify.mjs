// Commit-pinned verification for Q-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 325212e7a94971c46af3e33e157f701f7659dcfe
// H1 (proof): a1ae50e8deaf2ac07ddd4b7b96aaa89e084c1dee
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-07"], h0: "325212e7a94971c46af3e33e157f701f7659dcfe", h1: "a1ae50e8deaf2ac07ddd4b7b96aaa89e084c1dee" });
