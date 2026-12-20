# App atlas

read_project_context precedes every row and is left out
of the columns below.

| Intent | Pane | Tools in order | Must be true first |
| --- | --- | --- | --- |
| Know project state | overview | read_project_context, read_gate_status, switch_stage | Check G0-G5 gates; focus active stage |
| Learn app structure | any | read_workbench_structure | Static reference only |
| Move pane | any | navigate_workspace | No pending trace or calibration |
| Read design | sketch | navigate_workspace, read_architect_design | Workspace mounted |
| Draw walls, openings, levels, slabs, roofs, footprint, extrude | sketch | read_architect_design, draw_architect_elements | Current revision; <=200 ops/batch; drives live CAD mouse; auto-saves |
| Rebuild PDF plan | sketch | build_design_from_plan_trace | Open project PDF OR attached chat PDF (pass page, optional fileId); call once (auto-saves; no save_project or geometry loop) |
| Edit or remove entities | sketch | read_architect_design, edit_architect_elements, save_project | IDs read this turn; openings stay hosted |
| Undo design change | sketch | read_architect_design, undo_architect_change | Session history present |
| Rename design | sketch | read_architect_design, edit_architect_elements (rename-design) | Demo marker retained |
| Capture 3D view | sketch, model | capture_workspace_image | Canvas visible, frame rendered |
| Show design in 3D | model | read_architect_design, show_design_in_model | No pending draft; parts labelled inferred |
| Return to catalog | model | hide_designed_model | Designed scene mounted |
| Animate drawing | model | read_draftsman_status, control_draftsman | Model loaded; does not navigate |
| Summarise model | model | read_source_building | Sample scenes stay sample |
| Render view | render | capture_workspace_image, generate_render_visualisation | Web only, never native |
| List sheets | sheets | read_source_sheets | Sidecar storage present |
| Organise sheet | sheets | read_source_sheets, manage_source_sheet | Echo source & lifecycle tokens |
| Calibrate sheet | measure | read_takeoff_evidence, calibrate_source_sheet | 2 points, stated distance & evidence; not sample; locked needs replaceLocked |
| Measure run | measure | read_takeoff_evidence, trace_takeoff_run | Calibration locked; read back lengths |
| Review takeoff | review | read_takeoff_evidence, review_takeoff_item | Work packet authority gate blocks unverified approval |
| Delete run | measure | read_takeoff_evidence, remove_takeoff_trace | Run revision current |
| Read price books | cost | read_price_books | Price storage present |
| Import price book | cost | read_price_books, import_price_book | User CSV & metadata; library revision |
| Add priced line | cost | read_price_books, add_priced_line | Draft line; drives AI mouse; never issues/sends quotes |
| Fill Site & Survey | sketch | update_site_survey | Drives AI mouse; keep surveySigned false unless verified |
| Create BCF issue | sketch | create_bcf_issue | Drives AI mouse; saved in project & v4 backups |
| Update scope checklist | review | update_scope_checklist | Set jobType or markNa with reason; saved in v4 backups |
| Save memory note | any | add_project_memory_note | Short facts carried into chats & v4 backups |
| Export design | sketch, sheets | read_architect_design, export_design_file | dxf, ifc, drawing-pdf, material-pdf, sheet-register; no draft |
| Save project | any | read_project_context, save_project | Main record only |
| Backup workspace | proof | read_project_context, capture_project_backup | Current revision; stays on device |

## Not available through tools
Plan import, external quote issue/send, backup restore/delete, vertex edits, located item placement, native renders, and changing source identity/hashes/classes are UI-only. Author geometry in Sketch; view in Model via show_design_in_model.

## Large assistant attachments
Up to 500 MB/file, 20/selection. Use read_assistant_file to list or read pages/previews/excerpts, and build_design_from_plan_trace to draft Design directly from an attached PDF without re-uploading. Attachments remain uncalibrated references for takeoff until imported and calibrated in Drawings.
