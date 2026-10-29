# N-08 capture review

I opened every retained capture below and checked the visible state. H2 separately verifies each file's byte count and SHA-256 against its browser receipt.

## Green run

- [x] `h1/runs-green-r5/desktop-1280x800/01-measured-plan-route.png` - source sheet and three-point measured route are visible.
- [x] `h1/runs-green-r5/desktop-1280x800/02-supplied-containment-inputs.png` - entered circuit, cable, tray and clearance values are visible.
- [x] `h1/runs-green-r5/desktop-1280x800/03-calculated-containment-result.png` - route, circuit, fill and clearance results are visible.
- [x] `h1/runs-green-r5/desktop-1280x800/04-mva-phone-390x844.png` - injected phone frame shows the exclusive-session read-only screen.
- [x] `h1/runs-green-r5/desktop-1280x800/05-mva-tablet-820x1180.png` - injected tablet frame shows the same read-only screen.
- [x] `h1/runs-green-r5/tablet-834x1112/01-measured-plan-route.png` - source sheet and measured route are visible at tablet size.
- [x] `h1/runs-green-r5/tablet-834x1112/02-supplied-containment-inputs.png` - supplied input values are visible at tablet size.
- [x] `h1/runs-green-r5/tablet-834x1112/03-calculated-containment-result.png` - tablet calculation result is visible.

## Expected-red run

- [x] `h1/runs-red-r5/desktop-1280x800/01-measured-plan-route.png` - measured plan route exists before the scoped empty-route mutation is exercised.
- [x] `h1/runs-red-r5/desktop-1280x800/02-baseline-no-plan-link.png` - without the plan link, no route is selectable and the route action is unavailable.
- [x] `h1/runs-red-r5/desktop-1280x800/04-mva-phone-390x844.png` - injected phone frame shows the read-only workspace lock.
- [x] `h1/runs-red-r5/desktop-1280x800/05-mva-tablet-820x1180.png` - injected tablet frame shows the read-only workspace lock.
- [x] `h1/runs-red-r5/tablet-834x1112/01-measured-plan-route.png` - measured plan route is visible before the scoped mutation.
- [x] `h1/runs-red-r5/tablet-834x1112/02-baseline-no-plan-link.png` - without the plan link, no route is selectable and the route action is unavailable.

## Direct phone readback run

- [x] `h1/phone-detail-r1/01-measured-plan-route.png` - desktop plan and measured route before opening the electrical result.
- [x] `h1/phone-detail-r1/02-supplied-containment-inputs.png` - desktop synthetic inputs.
- [x] `h1/phone-detail-r1/03-calculated-containment-result.png` - desktop calculated result before the direct phone viewport check.
- [x] `h1/phone-detail-r1/04-direct-phone-result-390x844.png` - actual 390x844 result; fill and clearance remain visible, body width is 10 px wider than the viewport.
- [x] `h1/phone-detail-r1/04-mva-phone-390x844.png` - repeated desktop result image from the detail scenario; it is not used as phone-frame evidence.
- [x] `h1/phone-detail-r1/05-mva-tablet-820x1180.png` - repeated desktop result image from the detail scenario; it is not used as tablet-frame evidence.

## Direct tablet readback run

- [x] `h1/tablet-detail-r1/01-measured-plan-route.png` - tablet plan and measured route.
- [x] `h1/tablet-detail-r1/02-supplied-containment-inputs.png` - tablet synthetic inputs.
- [x] `h1/tablet-detail-r1/03-calculated-containment-result.png` - tablet calculated result.

The two detail-scenario files carrying MVA names are explicitly identified as repeated desktop captures. Actual MVA phone/tablet frame images are the named captures in the green and expected-red desktop runs above.
