# Make more room for the drawing and model

bddd598e9 adds the ribbon, Present dock, section and card styling and narrower-screen controls. 168fc4b55 fits Design titles and actions into the available width. Presentation collapses the workflow headers, retains the inferred label and exposes four drawers. H restores or hides the controls. Existing evidence labels and test selectors were retained. Comparing the matched test ID expressions across changed TSX files found 68 before and 82 after, with zero missing.

## Side-by-side layout evidence

Canvas heights are CSS pixels measured with getBoundingClientRect on the same designed villa fixture. The baseline is the running pre-change preview. The new entry uses the built client for 168fc4b55. Devices appear inside the desktop screenshot. The application's second-window guard is visible in the device frame.

| View | Viewer before → after | Present before → after | Dock before → after |
| --- | --- | --- | --- |
| Desktop 1440 × 900 | 443 → 610 (+167) | 549 → 845 (+296) | 190 → 56 |
| Tablet 820 × 1180 | 653 → 874 (+221) | 773 → 1016.3 (+243.3) | 267.4 → 56 |
| Phone 390 × 844 | 360 → 451 (+91) | 520 → 675.5 (+155.5) | 112 → 56 |

| State | Desktop | Tablet with desktop | Phone with desktop |
| --- | --- | --- | --- |
| Baseline viewer | [Left canvas](../before-model-phone.png) | [Tablet](../before-model-tablet.png) | [Phone](../before-model-phone.png) |
| Final viewer | [Ribbon](../after-model-viewer.png) | [Tablet](../after-model-tablet.png) | [Phone](../after-model-phone.png) |
| Baseline Present | [Full](../before-model-desktop.png) | [Tablet](../before-model-present-tablet.png) | [Phone](../before-model-present-phone.png) |
| Final Present | [Full](../after-model-desktop.png) | [Tablet](../after-model-present-tablet.png) | [Phone](../after-model-present-phone.png) |
| Design | [Desktop](../after-design-desktop.png) | [Tablet](../after-design-tablet.png) | [Phone](../after-design-phone.png) |
| Renders | [Desktop](../after-render-desktop.png) | [Tablet](../after-render-tablet.png) | [Phone](../after-render-phone.png) |

[Baseline measurements](../before-model.json) and [final measurements](../after-model.json) include drawer bounds. Lighting, materials, scenes and export drawers opened on desktop and phone with zero inner overflow and no sampled controls below 44 × 44. The tablet material drawer was inspected visually. Escape, phone close buttons and HUD controls were exercised. H remained available as text in the enabled scene-name field. Project writes and exports were excluded. Tall Design controls still require vertical scrolling on the phone.

[Lighting](../after-model-lighting.png) · [Materials](../after-model-materials-tablet.png) · [Export](../after-model-export.png) · [Geometry-lock panel](../after-render-passes.png)
