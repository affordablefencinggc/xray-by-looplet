// Commit-pinned verification for U-11. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f3359398f06251c884ffa3fd72a385f507e5fdbe
// H1 (proof): 12a904a4ebafd84c218587974aafb0177ffd2713
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-11"], h0: "f3359398f06251c884ffa3fd72a385f507e5fdbe", h1: "12a904a4ebafd84c218587974aafb0177ffd2713" });
