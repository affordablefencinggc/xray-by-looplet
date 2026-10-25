# N-07 narrow result-table review

## Requirement and state

N-07 acceptance is: "Ways, phases and equipment reconcile connected circuits." The register remains partial and unchecked. This follow-up reviews the narrow electrical result layout exposed during the N-07 browser walk. The existing board-way and equipment result uses cards, but the adjacent voltage-drop result remains a five-column table and shares the same compact result panel.

## Exact source reviewed

- Review baseline: `fec6e8c850a2bde8041a8fcb66be2037afabf59b` on `feature/electrical-phases`.
- Earlier electrical phase schedule layout correction: `cc15df4e052a8006061c33d59f23c3bde8c00006`.
- Runtime files read: `src/studio/industries/electrical/ElectricalDraftResult.tsx` and `src/studio/industries/industryDrafts.css`.
- Register text read: N-07 in `PROFESSIONAL-A-Z-CHECKLIST.md`.

## Reproduction

The browser diagnostic used a synthetic circuit identifier `SYNTH-CIRCUIT-IDENTIFIER-THAT-EXCEEDS-NORMAL-WIDTH-0123456789`, one voltage-drop run, and synthetic DB-1 board and way rows. No customer data, drawing or standards-derived rating was used. The circuit identifier expands the first voltage-table column and leaves the other result columns too narrow in the current panel.

- At 1280x800 the result table wrapper and table are 496 px wide. Header widths are 262, 46, 49, 65 and 74 px.
- At 834x1112 the wrapper and table are 726 px wide. Header widths are 412, 60, 63, 88 and 103 px.
- The page has no horizontal overflow and the browser reported no console or page errors. These checks do not make the squeezed columns readable.
- Baseline captures: `h1/runs-baseline/desktop-1280x800/table-1.png`, `h1/runs-baseline/tablet-834x1112/table-1.png`. Board-way and equipment cards are also captured at both sizes and remain within their cards.

## Decision

Set a minimum width for electrical result tables, use fixed column layout so long circuit names wrap inside the circuit column, and make the wrapper a keyboard-focusable labelled horizontal scroller with visible guidance. Verify each result-table column stays at least 100 px at 1280x800 and 834x1112. Keep the board-way and equipment cards intact. Leave N-07 partial and unchecked because schedules are still not derived from drawings and no qualified design review or equipment selection is performed.

Jev review is pending.
