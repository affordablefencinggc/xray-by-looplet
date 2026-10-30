# N-08 manual number check

Values below are transcribed from the raw route/calibration receipts in `h1/phone-detail-r1/browser-results.json` and `h1/tablet-detail-r1/browser-results.json`. I checked the arithmetic from the source-page points and then compared the rounded values with the worksheet result receipts.

## Calibration

The printed 10 m calibration spans `837.3879781420765 - 360.120218579235 = 477.2677595628415` source-page units. Therefore:

`10 / 477.2677595628415 = 0.020952599038241357 m per source-page unit`

## Desktop 1280x800

Points: `(360.120218579235, 151.6714684786882)`, `(837.3879781420765, 151.6714684786882)`, `(837.3879781420765, 589.588617957687)`.

- Horizontal segment: `477.2677595628415 * 0.020952599038241357 = 10.000000000 m`.
- Vertical segment: `437.9171494789988 * 0.020952599038241357 = 9.175502445 m`.
- Sum: `10 + 9.175502445 = 19.175502445 m`; shown to 3 decimal places as `19.176 m`.
- Whole-metre order: `ceil(19.175502445) = 20 m`.

## Tablet 834x1112

Points: `(360.55992509363296, 153.9326826457547)`, `(836.7471910112358, 153.9326826457547)`, `(836.7471910112358, 588.8835487480402)`.

- Horizontal segment: `476.18726591760284 * 0.020952599038241357 = 9.977360850 m`.
- Vertical segment: `434.9508661022855 * 0.020952599038241357 = 9.113351099 m`.
- Sum: `9.977360850 + 9.113351099 = 19.090711949 m`; shown to 3 decimal places as `19.091 m`.
- Whole-metre order: `ceil(19.090711949) = 20 m`.

The viewport-specific point snapping differs by about `0.084790496 m` (84.8 mm); the calibration factor and source sheet are the same. This is why the two displayed route totals differ slightly.

## Fill and typed clearance

- Two supplied cable diameters of 10 mm: `2 * pi * (10 / 2)^2 = 157.079633 mm2`, shown as `157.08 mm2`.
- Against the supplied 500 mm2 tray area: `157.079633 / 500 * 100 = 31.415927%`, shown as `31.42%`; this is below the supplied 50% maximum.
- Supplied typed clearance margin: `100 - 75 = 25 mm` above the supplied criterion.

The clearance is compared with the user-entered criterion. It is not measured from plan geometry. All inputs are synthetic; this arithmetic is not a standard, safety or compliance result.
