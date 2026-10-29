import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { MaterialRegisterPanel } from "../../../../../src/studio/MaterialRegisterPanel.tsx";
import { createAltitudeTakeoff } from "../../../../../src/studio/construction/altitudeTakeoff.ts";
import { materialLineSchema, newMaterialLine } from "../../../../../src/studio/construction/materialRegister.ts";
import "../../../../../src/styles.css";

function Harness() {
  const [inventory, setInventory] = useState(() => {
    const base = createAltitudeTakeoff("qa-i09-material-register");
    return {
      ...base,
      materials: [materialLineSchema.parse({
        ...newMaterialLine("qa-i09-material-1"), stockCode: "QA-PIPE-01", description: '=HYPERLINK("x","QA copper pipe")',
        quantity: 2.5, unit: "m", unitsPerPackage: 10, lengthM: 2, widthM: 1, heightM: 0.5,
        specifiedWeightKg: 4, weightBasis: "unit", reference: "Synthetic fixture, schedule QA-1, row 2", revision: 1,
      })],
    };
  });
  return <MaterialRegisterPanel inventory={inventory} blocked={false}
    onSave={materials => { setInventory(current => ({ ...current, revision: current.revision + 1, materials })); return null; }}
    onEditingChange={() => {}} />;
}

createRoot(document.getElementById("root")!).render(<Harness />);
