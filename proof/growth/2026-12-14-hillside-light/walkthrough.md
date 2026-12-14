# Hillside Light

Open **Compare.html** in a browser for an offline comparison of two versions of the X-Ray model. The original study is on the left. Change the light on the right with Morning, Golden or Dusk. Drag the divider or focus it and use the arrow keys. The cameras and design differ between versions.

## Open the model

1. [Open Visualise in the current local build](http://127.0.0.1:8080/studio.html?pane=model).
2. Click **Local study**, choose the JSON file and start with **Hillside-Garden.json**.
3. Drag to orbit, scroll to zoom, and use **Reframe** to return to the street. Press **H** to hide or restore the controls. Morning, Midday, Golden and Dusk change the light on the same model. **Exit** closes the session.

If you are using the ZIP, extract it before choosing a file. The files run in X-Ray's WebGL viewer. The preview link is local to the machine running this build.

## Four variations

| File | What to look for |
| --- | --- |
| Hillside-Garden.json | The full street elevation with a planted verge, trees, sloping drive, brick screen and timber soffits |
| Hillside-Street.json | Same house and grade, with the planting stripped back so the driveway and kerb are clear |
| Hillside-House.json | The architectural parts alone, on the viewer's default ground plane |
| Courtyard.json | An alternate flat crossfall, shorter plan depth, larger corner radius, wider fin spacing and another planting seed |

The PNGs are screenshots of the running viewer. Window reflections and distant tree shade are generated textures. The inferred badge stays visible with the controls hidden.

## Regenerate in PowerShell

Run at the root of this X-Ray checkout with its Python environment. Choose a new output name each time. The writer refuses to replace an existing file.

```powershell
$env:PYTHONPATH = 'engine/python'
python -B -m xray.facade_study --out test-results/my-garden.json --backdrop garden --seed 42 --slope 0.168
python -B -m xray.facade_study --out test-results/my-street.json --backdrop street
python -B -m xray.facade_study --out test-results/my-house.json --backdrop none
python -B -m xray.facade_study --out test-results/my-courtyard.json --depth 7.5 --corner-radius 1.8 --fin-pitch 0.21 --slope 0 --seed 164
```

Use metres for depth (6–12), corner radius (0.45–1.8) and fin spacing (0.085–0.28). Slope is rise per metre across the building (0–0.2). The crossfall decreases over the verge to 66% of the chosen pitch at the road. A seed is an integer. Changing only that value gives new planting on the same terrain. To reuse the site in another compatible Python scene, call `xray.study_landscape.build_landscape(add, slope=0.168, seed=42, garden=True, depth=9)`. Supply an emitter accepting the part ID, category, label, flat XYZ list, triangle indices and material key. Use `grade(x, z, slope)` for the reference height before driveway transitions and local ripples. The street and drive assume this template's front boundary and access position. Y is up and positive Z faces the road.

## Scope

This is an authored exterior concept based on the street photograph. Dimensions, site fall, rear and sides are inferred. There is no surveyed grade, interior plan or structural assessment. The files are for presentation only. Opening a study keeps it outside the working project's quantity takeoff and estimate. The model digest identifies synthetic geometry and parameters. It does not authenticate a source drawing.
