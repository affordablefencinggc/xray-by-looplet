# X-Ray • Street effects

Open Street-Effects.html locally in a browser for a side-by-side view. Use **Hide highlights** to remove the two outlines. The full views and both detail pairs are screenshots of the same X-Ray scene before and after the change. The labels identify the actual controls.

## Try the interactive model

1. Open [Visualise](http://127.0.0.1:8080/studio.html?pane=model) on the machine running the X-Ray preview. Select **Local study** and open **Hillside-Garden.json**. Extract the archive first if needed.
2. **Compare** splits the same scene down the centre. The left shows the earlier rendering and the right shows the revised surfaces. Orbit or change time of day to inspect the same area on both sides. **End comparison** restores the complete revised image.
3. Open **Street effects**. Try reducing **Shade depth** to zero to isolate the sunlight. Raise **Sunlight gaps** to open the canopy. Then try **Exposed stone** and **Wheel paths and edges** to see the contribution from aggregate and local wear.
4. **Reset** restores this revision's settings. **Done** closes the panel. The settings last for this study session. Hide the HUD with **H** for a clean view of the revised model. End comparison before rendering a still.

| Control | Default | Visible effect |
| --- | ---: | --- |
| Shade depth | 83% | Changes the contrast between warm sunlight and cool shade under trees |
| Sunlight gaps | 44% | Adjusts how much sun reaches the grass, kerb and asphalt through the tree cover |
| Exposed stone | 68% | Varies the contrast of individual aggregate chips against the binder and their response to light |
| Wheel paths and edges | 65% | Varies the darker bands of wear parallel to the kerb and the weathered gutter edge |

Shade controls are for planted street studies. Street studies without the canopy only have bitumen controls. These are artistic settings. Their percentages are relative control positions. The inferred Python geometry and project estimates stay unchanged. The street trees and aggregate pattern are procedural. The light pattern approximates a canopy, with no site-specific sun or shading analysis.
