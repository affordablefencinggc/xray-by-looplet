import React from "react";
import { createRoot } from "react-dom/client";
import "../../../src/styles.css";
import "../../../src/studio/pricing/priceBooks.css";
import { PricingResearchPanel } from "../../../src/studio/pricing/PricingResearchPanel.tsx";

createRoot(document.getElementById("root")!).render(
  <div className="price-books" style={{ maxWidth: 780, margin: "0 auto", padding: 16 }}>
    <PricingResearchPanel projectId="p02-frame-catalogue" />
  </div>,
);
