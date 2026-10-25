Paste-name browser attempt r8
Status: incomplete baseline attempt; not accepted as the two-size red proof.
Baseline source commit: 804db4693857148237e81fac3d4888e6d23ab817.
Scenario: browser/red-baseline-r8.scenario.json.
Output: browser/red-baseline-r8/.

The desktop context reached the post-reload source check. It showed one source named "Imported from pasted CSV, line 2" for each of boards, mentions, and containment, and one test result named "pasted CSV:line 2". The load-schedule import showed distinct "pasted CSV 1" and "pasted CSV 2" sources.

The tablet context stopped at operation 60 when a third canceled read-only GET to /api/pricing-research exceeded the scenario's expected-cancellation maximum of two. The tablet source-name assertion did not run, so this is not a complete red proof. The runner disposed both browser contexts and stopped its owned preview tree; ports 8101 and 9338 had no listeners afterward.

Follow-up: rerun the same baseline journey with a maximum of four cancellations for that exact loopback URL across its two contexts. The target source-name assertion remains fail-fast.
