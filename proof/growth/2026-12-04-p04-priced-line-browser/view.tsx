import React from "react";
import { createRoot } from "react-dom/client";
import "../../../src/styles.css";
import "../../../src/studio/pricing/priceBooks.css";
import "../../../src/studio/pricing/procurement.css";
import { readBrowserPriceBooks } from "../../../src/studio/pricing/priceBooks.ts";
import { AcceptedMatchPriceSection } from "../../../src/studio/procurement/AcceptedMatchPriceSection.tsx";

const session = readBrowserPriceBooks("p04-component-fixture");
if (session.blocked || !session.value.worksheet.length) throw new Error("A saved synthetic worksheet is required.");
createRoot(document.getElementById("root")!).render(
  <main className="price-books" style={{ maxWidth: 700, margin: 0, padding: 16 }}>
    <AcceptedMatchPriceSection library={session.value} disabled={new URLSearchParams(location.search).has("locked")}
      onSave={async () => { throw new Error("This read-only component proof attempted to save."); }} />
  </main>,
);
