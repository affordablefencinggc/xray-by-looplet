import React from "react";
import { createRoot } from "react-dom/client";
import "../../../src/styles.css";
import "../../../src/studio/industries/industryDrafts.css";
import { StructuralDraftPanel } from "../../../src/studio/industries/structural/StructuralDraftPanel.tsx";
import { studyFixture } from "./fixtures.mjs";

// The normal Studio is tested separately. This read-only component fixture allows each
// frame to show the same stored case without claiming a second editing lock on a project.
const refusal = new URLSearchParams(location.search).get("asset") === "bridge";
createRoot(document.getElementById("root")!).render(
  <div className="industry-workbench"><div className="industry-workbench-body">
    <StructuralDraftPanel projectId="synthetic-structural-audit" value={studyFixture(refusal ? "bridge" : "shear-building")}
      onChange={() => { throw Error("A look-only audit attempted to change fixture data."); }} />
  </div></div>,
);
