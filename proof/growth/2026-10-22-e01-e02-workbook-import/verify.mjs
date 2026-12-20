// Commit-pinned verification for E-01 and E-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): bf1a13af3a7cc8e65f112c2422b6684e2b3d3aaa
// H1 (proof): d7171d6468e843cc941942b6836c6803f1fd5556
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-01","E-02"], h0: "bf1a13af3a7cc8e65f112c2422b6684e2b3d3aaa", h1: "d7171d6468e843cc941942b6836c6803f1fd5556" });
