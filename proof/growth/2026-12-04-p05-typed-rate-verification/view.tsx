import React from "react";
import { createRoot } from "react-dom/client";
import "../../../src/styles.css";
import { PriceBookPanel } from "../../../src/studio/pricing/PriceBookPanel.tsx";

createRoot(document.getElementById("root")!).render(<PriceBookPanel jobId="p05-paired-verification" />);
