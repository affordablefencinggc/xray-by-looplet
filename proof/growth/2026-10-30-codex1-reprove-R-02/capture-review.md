# R-02 capture review

Every final PNG was opened and read at original resolution.

| Capture | Read result |
|---|---|
| `runs/desktop-1280x800/01-fly-started.png` | Desktop Design view shows Fly selected with the demonstration design visible. |
| `runs/desktop-1280x800/02-flying.png` | Desktop view shows the changed camera position and Fly controls after keyboard movement. |
| `runs/desktop-1280x800/03-walk-start-picker.png` | Desktop picker names Ground at elevation 0.00 m and shows the floor plan. |
| `runs/desktop-1280x800/04-walking-started.png` | Desktop shows the walking state and Ground floor status. |
| `runs/desktop-1280x800/05-blocked-by-the-west-wall.png` | Desktop shows the walk view at the west boundary; movement and collision are asserted from harness telemetry. |
| `runs/desktop-1280x800/06-start-outside-the-slab-refused.png` | Desktop shows the refusal: no clear supported landing. |
| `runs/desktop-1280x800/06b-start-inside-a-wall-refused.png` | Desktop shows the same refusal for a start placed inside a wall. |
| `runs/desktop-1280x800/07-window-wall-blocks.png` | Desktop shows the walking status beside the window-wall view; telemetry covers the blocked movement. |
| `runs/desktop-1280x800/08-closed-door-blocks.png` | Desktop shows the closed-door prompt and the Open door E action. |
| `runs/desktop-1280x800/09-door-open.png` | Desktop shows the open-door prompt and the Close door E action. |
| `runs/desktop-1280x800/10-through-the-door.png` | Desktop shows the walking state after passing the door; the prompt is gone. |
| `runs/desktop-1280x800/11-level-1-slab-in-3d.png` | Desktop shows the selected Level 1 slab in the 3D view. |
| `runs/desktop-1280x800/12-picker-offers-level-1-only.png` | Desktop picker lists Level 1 at 3.00 m and explains Ground is not in the 3D view. |
| `runs/desktop-1280x800/13-level-1-slab-edge.png` | Desktop shows the Level 1 slab selected at its plan edge; the movement boundary is asserted by telemetry. |
| `runs/desktop-1280x800/14-walking-level-1-with-all-levels.png` | Desktop shows walking on Level 1 at floor 3.000 m with All levels in 3D enabled. |
| `runs/desktop-1280x800/authored-in-visualise-01-flying.png` | Desktop Visualise page identifies an authored design and shows Fly selected. |
| `runs/desktop-1280x800/authored-in-visualise-02-walk-picker.png` | Desktop Visualise picker shows the Ground slab start and labels the position and view as inferred. |
| `runs/desktop-1280x800/authored-in-visualise-03-walking-started.png` | Desktop Visualise page shows Walk-through selected and the walking hint. |
| `runs/desktop-1280x800/authored-in-visualise-04-blocked.png` | Desktop Visualise view faces the wall boundary with walking controls and hints visible. |
| `runs/tablet-834x1112/01-fly-started.png` | Tablet Design view shows Fly selected and the model visible below the plan. |
| `runs/tablet-834x1112/02-flying.png` | Tablet view shows the camera moved during flight; the controls remain visible. |
| `runs/tablet-834x1112/03-walk-start-picker.png` | Tablet picker names Ground at elevation 0.00 m and displays its plan. |
| `runs/tablet-834x1112/04-walking-started.png` | Tablet shows walking on Ground at floor 0.000 m. |
| `runs/tablet-834x1112/05-blocked-by-the-west-wall.png` | Tablet shows the walk view at the west boundary; collision is asserted by harness telemetry. |
| `runs/tablet-834x1112/06-start-outside-the-slab-refused.png` | Tablet shows the no-clear-landing refusal message. |
| `runs/tablet-834x1112/06b-start-inside-a-wall-refused.png` | Tablet shows the same no-clear-landing refusal for a start inside a wall. |
| `runs/tablet-834x1112/07-window-wall-blocks.png` | Tablet shows the walking status beside the window-wall view; telemetry covers the blocked movement. |
| `runs/tablet-834x1112/08-closed-door-blocks.png` | Tablet shows the closed-door prompt and Open door E action. |
| `runs/tablet-834x1112/09-door-open.png` | Tablet shows the door-open prompt with Close door E. |
| `runs/tablet-834x1112/10-through-the-door.png` | Tablet shows the walking state after passing through the doorway. |
| `runs/tablet-834x1112/11-level-1-slab-in-3d.png` | Tablet shows the selected Level 1 slab in the 3D view. |
| `runs/tablet-834x1112/12-picker-offers-level-1-only.png` | Tablet picker names Level 1 at elevation 3.00 m and notes Ground is not in the 3D view. |
| `runs/tablet-834x1112/13-level-1-slab-edge.png` | Tablet shows the selected Level 1 slab and walk controls at the slab-edge step. |
| `runs/tablet-834x1112/14-walking-level-1-with-all-levels.png` | Tablet shows walking on Level 1 at floor 3.000 m. |
| `runs/tablet-834x1112/authored-in-visualise-01-flying.png` | Tablet Visualise page identifies the authored design and shows the Fly controls. |
| `runs/tablet-834x1112/authored-in-visualise-02-walk-picker.png` | Tablet Visualise picker shows the Ground slab and inferred start position and heading. |
| `runs/tablet-834x1112/authored-in-visualise-03-walking-started.png` | Tablet Visualise page shows Walk-through selected and the walking hint. |
| `runs/tablet-834x1112/authored-in-visualise-04-blocked.png` | Tablet Visualise view faces the wall boundary with the walk controls and hints visible. |

The browser JSON records all 106 checks passing and zero browser errors. The screenshots show the visible state; telemetry supplies movement and collision readings.
