# P-04 browser proof retries

At the [first startup](../diagnostics/initial-startup.json), Vite refreshed the document during the CDP readiness call. The run exited 1 before observing a product result. The private dependency tree also lacked the already-installed PDF font package. The harness now follows hydration across navigation and uses the coordinator's existing fontkit 1.1.1 when necessary.

The [next run](../diagnostics/first-visual-run.json) completed all six normal Estimate observations, both component frames, the disabled fixture and all three storage comparisons. Eight screenshots and zero price-book writes were recorded. The Job exited 0 and released its last process at 03:38:48 UTC.

On inspection, the simulated clock overlapped the fixture heading in the [first phone frame](../diagnostics/first-phone-frame.png). The normal phone Estimate heading and form are independent of the isolated component fixture. The fixture now reserves vertical space for the simulated status bar, and the harness checks heading clearance before capturing either frame.
