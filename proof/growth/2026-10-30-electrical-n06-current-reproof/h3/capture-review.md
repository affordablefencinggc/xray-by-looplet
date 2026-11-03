# N-06 H3 capture review

I opened and visually read all 25 PNGs from the final H3 browser runs.

## Expected-red: 8 captures

- Desktop 1280x800: supplied conductor and test-point fields appear without a criteria-document editor or target links; the result names the entered test-point criterion but has no document identity or review-link output.
- Phone 390x844: the baseline fields and result remain visible at the captured scroll positions.
- Tablet 834x1112: the baseline fields and result remain visible; no document links appear.
- The two desktop-with-device-frame captures show phone 390x844 and tablet 820x1180 frames, each with the workspace Read-Only Mode lock notice rather than the N-06 baseline screen. Results record `access=read-only` and `hydrated=false`. I did not use Take Over Session.

## Green: 17 captures

- Desktop 1280x800: the document metadata and user-reported review fields, conductor-minimum link, test-point link, linked result and post-reload result are visible. The two embedded device frames show only the workspace Read-Only Mode lock notice, not the N-06 screen.
- Phone 390x844: the same five feature states fit in the direct phone journey. The native select shortens the chosen document label; the result names the document and links.
- Tablet 834x1112: the five direct feature states show the criteria record, both links, calculated result and restored result.
- The two desktop-with-device-frame captures again show Read-Only Mode for phone and tablet; the green frame results say `access=read-only` and `hydrated=false`. The harness confirmed lock-screen frame widths of 390 and 820 pixels with matching document widths. These results establish no feature layout or interaction behavior inside MVA frames. Direct phone and tablet journeys ran the feature interaction and asserted no horizontal overflow.

The fixture is synthetic. `0.4 ohm` is a user-entered expected criterion, not a measured result or a standards value. The result accurately says that review status, reviewer reference and source are user-entered; it does not validate the document, reviewer identity or review.

## Expected-red images

- `expected-red/desktop-1280x800/baseline-earthing-source-fields-no-document-links.png`
- `expected-red/desktop-1280x800/baseline-earthing-result-without-document-reference-output.png`
- `expected-red/phone-390x844/baseline-earthing-source-fields-no-document-links.png`
- `expected-red/phone-390x844/baseline-earthing-result-without-document-reference-output.png`
- `expected-red/tablet-834x1112/baseline-earthing-source-fields-no-document-links.png`
- `expected-red/tablet-834x1112/baseline-earthing-result-without-document-reference-output.png`
- `mva/expected-red/desktop-1280x800/desktop-with-phone-frame.png`
- `mva/expected-red/desktop-1280x800/desktop-with-tablet-frame.png`

## Green images

- `green/desktop-1280x800/criteria-document-user-review-fields.png`
- `green/desktop-1280x800/conductor-minimum-document-link.png`
- `green/desktop-1280x800/test-point-expected-value-document-link.png`
- `green/desktop-1280x800/linked-reviewed-criteria-result.png`
- `green/desktop-1280x800/criteria-links-after-reload.png`
- `green/phone-390x844/criteria-document-user-review-fields.png`
- `green/phone-390x844/conductor-minimum-document-link.png`
- `green/phone-390x844/test-point-expected-value-document-link.png`
- `green/phone-390x844/linked-reviewed-criteria-result.png`
- `green/phone-390x844/criteria-links-after-reload.png`
- `green/tablet-834x1112/criteria-document-user-review-fields.png`
- `green/tablet-834x1112/conductor-minimum-document-link.png`
- `green/tablet-834x1112/test-point-expected-value-document-link.png`
- `green/tablet-834x1112/linked-reviewed-criteria-result.png`
- `green/tablet-834x1112/criteria-links-after-reload.png`
- `mva/green/desktop-1280x800/desktop-with-phone-frame.png`
- `mva/green/desktop-1280x800/desktop-with-tablet-frame.png`
