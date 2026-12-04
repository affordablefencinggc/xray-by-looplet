import React from "react";
import { createRoot } from "react-dom/client";
import "../../../src/styles.css";
import "../../../src/studio/industries/industryDrafts.css";
import { StructuralDraftPanel } from "../../../src/studio/industries/structural/StructuralDraftPanel.tsx";
import { industryProjectRecordsFrom } from "../../../src/studio/industries/projectRecords.ts";
import { document as issued, drawingRegister, studyFixture } from "./fixtures.mjs";

const project = "synthetic-structural-milestone-two";
const documents = [issued];
const records = industryProjectRecordsFrom({ sourceDrawingRegister: drawingRegister, documents });
createRoot(document.getElementById("root")!).render(
  <div className="industry-workbench"><div className="industry-workbench-body">
    <StructuralDraftPanel projectId={project} value={studyFixture(project)} projectRecords={records}
      projectSources={documents} disabled={false} source={{ projectId: project, sourceRevision: null, calibrationId: null }}
      onChange={() => { throw Error("The visual audit attempted to write the fixture"); }} />
  </div></div>,
);
