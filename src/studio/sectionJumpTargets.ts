export type JumpTarget = { label: string; selector: string };

/** The sections of the priced worksheet, by the labels the screen already carries. Kept here so a test can check them against the real components. */
export const ESTIMATE_SECTIONS: readonly JumpTarget[] = [
  { label: "Templates & assemblies", selector: '[aria-label="Quote templates and assemblies"]' },
  { label: "Draft quote", selector: '[aria-label="Draft quote"]' },
  { label: "Preliminaries", selector: '[aria-label="Preliminaries and site allowances"]' },
  { label: "Scenarios", selector: '[aria-label="Tender alternates and scenarios"]' },
  { label: "Variations and cost", selector: '[aria-label="Variations and cost to complete"]' },
  { label: "Supplier comparison", selector: '[aria-label="Supplier quote comparison"]' },
  { label: "Escalation", selector: '[aria-label="Escalation"]' },
  { label: "Discount and margin", selector: '[aria-label="Discount, contingency and margin"]' },
  { label: "Currency conversion", selector: '[aria-label="Currency conversion"]' },
  { label: "Apply a revision", selector: '[aria-label="Apply a price book revision"]' },
  { label: "Issued quotes", selector: '[aria-label="Issued quotes"]' },
];

/** The sections of the assistant settings drawer. */
export const ASSISTANT_SETTINGS_SECTIONS: readonly JumpTarget[] = [
  { label: "Execution limits", selector: ".assistant-execution-settings" },
  { label: "Cost reporting", selector: '[aria-label="Cost reporting"]' },
  { label: "Provider connection", selector: "#assistant-provider-status" },
  { label: "Voice", selector: '[aria-label="Deepgram voice"]' },
];
