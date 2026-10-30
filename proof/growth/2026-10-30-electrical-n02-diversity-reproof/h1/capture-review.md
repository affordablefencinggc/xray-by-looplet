# N-02 capture review

All 22 PNG captures listed below were opened and read. The 20 headless captures were reviewed during the N-02 browser campaign; the two headed MVA captures were opened and reviewed after capture. SHA-256 values pin the bytes that were reviewed.

The final green direct browser runs were at 1280x800 and 834x1112. Each viewport passed 53/53 checks with zero browser errors and produced three captures. The expected-red historical baseline runs passed 28/28 checks at each viewport and produced one capture each. The MVA desktop view showed the synthetic N-02 result. Its embedded phone and tablet frames reached `Project is currently open in another window (Read-Only Mode)`; the Take Over control was not used. Therefore phone and tablet behavior in the MVA overlay is unverified. The direct tablet run is separate feature evidence.

The remaining 12 captures are diagnostics from failed or superseded harness attempts. They were opened and read, then preserved outside the checkout because they are not final feature proof. Their archive root is `C:\Users\danie\AppData\Local\Temp\codex-b-n02-diagnostics-2026-10-30`. The final green/expected-red runs and MVA captures remain in this proof folder.

| Review | Capture path | SHA-256 |
|---|---|---|
| MVA phone overlay, opened/read | `mva-real-browser/desktop-plus-phone.png` | `4519a98ae09489b4314cefdfc0e5df282bfa6a7c18a597bed74632c909674d75` |
| MVA tablet overlay, opened/read | `mva-real-browser/desktop-plus-tablet.png` | `fe6db6cccc8cf926f3f13a2e2176e6b928a9927c4fd12a3cde0ec3874e9459e9` |
| Expected-red desktop, opened/read | `runs-expected-red-r6/desktop-1280x800/01-phase-balance-unavailable.png` | `5769704cefc517000e231c3397287f9b60a48fe9e0fb4f6333726dc2276473c3` |
| Expected-red tablet, opened/read | `runs-expected-red-r6/tablet-834x1112/01-phase-balance-unavailable.png` | `4118a3874ebe75ddcaf33bb8883690b4189b684f12004a5bbaa3f655d8f6e575` |
| Green desktop, opened/read | `runs-green-r7/desktop-1280x800/01-phase-balance-finding.png` | `8fe8c434bc218a34e877d714acf0071711b4e1d046d750e508532c48b12f3227` |
| Green desktop, opened/read | `runs-green-r7/desktop-1280x800/02-threshold-and-finding.png` | `f5413f3b90953d987f0bebb729d07a4ce413848f49ca33f9b6892bb62c9266da` |
| Green desktop after reload, opened/read | `runs-green-r7/desktop-1280x800/03-after-reload.png` | `e256a28ef2c462fd357d00c188097bc60b7def861ef34dd1712c9f1aec745632` |
| Green tablet, opened/read | `runs-green-r7/tablet-834x1112/01-phase-balance-finding.png` | `953bea093ac27afe973395d6bcb07dc950df2ad76b3a784ccb477e6b603fb9e6` |
| Green tablet, opened/read | `runs-green-r7/tablet-834x1112/02-threshold-and-finding.png` | `b0c7a7b218f98a864b0db5a89d78112a99f8e7023613033281ae2ce7970a6c03` |
| Green tablet after reload, opened/read | `runs-green-r7/tablet-834x1112/03-after-reload.png` | `f43be115e84605585dfc393095a94b1eb1db11a911d48e02632b13178bc2a721` |
| Diagnostic green r6 selector mismatch, opened/read; archived | `runs-green-r6/desktop-1280x800/failure-op-26-default.png` | `389b99cb67f3a89daf6532fa8a1f5033ad1a2a427730ebabe4b3f50fffc0ffad` |
| Diagnostic red r1 invalid CSS selector, opened/read; archived | `runs-red-r1/desktop-1280x800/failure-op-10-default.png` | `b1be3629dc11cc19c554346eb63b326f2ec256fd65c903072050a6b27eeea389` |
| Diagnostic red r2 wrong aria label selector, opened/read; archived | `runs-red-r2/desktop-1280x800/failure-op-12-default.png` | `cb05edbc34779f306e76bf2b1ebf7f055988fa82c2ea8838bbda77a592f7f25f` |
| Diagnostic red r3 malformed find opcode, opened/read; archived | `runs-red-r3/desktop-1280x800/failure-op-13-default.png` | `af489f1925a00515ea28af034be8ecad23bfdc12ba1c7defcdb27c2fce512cc4` |
| Diagnostic red r4 old-panel helper mismatch, opened/read; archived | `runs-red-r4/desktop-1280x800/failure-op-13-default.png` | `6dddb830eb00cce98eb34b9d642d937b1a4c6a40e744f71415f7749464eebfcb` |
| Diagnostic red r5 import error, opened/read; archived | `runs-red-r5/desktop-1280x800/failure-op-5-default.png` | `ba0bf74c97fa641508e67e3681ca33bc1cdbc79ae0f39323d6a204f9a77e9b2e` |
| Diagnostic red r6 baseline state, opened/read; archived | `runs-red-r6/desktop-1280x800/01-phase-balance-unavailable.png` | `5769704cefc517000e231c3397287f9b60a48fe9e0fb4f6333726dc2276473c3` |
| Diagnostic red r6 MVA phone startup frame, opened/read; archived | `runs-red-r6/desktop-1280x800/04-mva-desktop-plus-phone.png` | `4df324cf385bfe829b42507c893ab0608d7ed90141ef9b3787e5d947d10b1121` |
| Diagnostic red r6 MVA tablet startup frame, opened/read; archived | `runs-red-r6/desktop-1280x800/05-mva-desktop-plus-tablet.png` | `d20108a8cb927b8f3b96efb6397a70d7ec81563f248e60c33b4b89444a562c5f` |
| Diagnostic red r6 MVA injection canceled lazy import, opened/read; archived | `runs-red-r6/desktop-1280x800/failure-op-38-default.png` | `5769704cefc517000e231c3397287f9b60a48fe9e0fb4f6333726dc2276473c3` |
| Diagnostic red r7 read-only workspace lease, opened/read; archived | `runs-red-r7/desktop-1280x800/01-phase-balance-unavailable.png` | `5769704cefc517000e231c3397287f9b60a48fe9e0fb4f6333726dc2276473c3` |
| Diagnostic red r7 headless MVA hydration timeout, opened/read; archived | `runs-red-r7/desktop-1280x800/failure-op-29-default.png` | `044eafa3f4ecdd8cf1fae61c934579f15266c33ef0927e969d2494b2d17c95c7` |

## Manual calculation

- Connected load: `9 + 3 + 6 = 18 kW`.
- Diversity factors are blank, so demand is `Unknown`, not zero.
- Imbalance: `(9 - 3) / 9 * 100 = 66.666...%`, displayed as `66.7%`.
- L1 is heaviest at 9 kW; L2 is lightest at 3 kW.
- The supplied synthetic threshold is 20%, so 66.7% is above it.
- The finding names DB-1, the percentage, both phases, the threshold source, way 1 and circuit C1.
