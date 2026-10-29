/**
 * F-14: the construction worksheet's sections as they travel between devices in a field copy. Every worksheet field is in
 * exactly one section, or is this device's own and never travels (a test holds this, so a new field cannot be left out).
 */
export const FIELD_SECTIONS = [
  { id: "rfi-register", label: "RFI register", keys: ["asOf", "currentRevisions", "rfis"] },
  { id: "submittal-register", label: "Submittal register", keys: ["submittalAsOf", "submittals", "submissions", "reviews"] },
  { id: "inspection-test-plan", label: "Inspection test plan", keys: ["itpPlanId", "itpReleasers", "itpSteps"] },
  { id: "as-built-redlines", label: "As-built redlines", keys: ["asBuiltSources", "asBuiltRedlines"] },
  {
    id: "delivery-receiving", label: "Delivery receiving",
    keys: ["deliveryOrders", "deliveryOrderLines", "deliveryDockets", "deliveryDocketLines", "deliveryReturns", "deliveryReturnLines", "deliveryInvoices", "deliveryInvoiceLines"],
  },
  { id: "crew-timesheets", label: "Crew timesheets", keys: ["timesheetEntries", "timesheetOutputs"] },
  { id: "permits-safety", label: "Permits and safety observations", keys: ["safetyAsOf", "safetyPermits", "safetyWork", "safetyObservations"] },
  { id: "progress-claims", label: "Progress claims", keys: ["claimItems", "claims", "claimLines"] },
  { id: "temporary-works", label: "Temporary works and crane lifts", keys: ["twItems", "twCranes", "twChart", "twLifts"] },
  { id: "offline-package", label: "Offline field package", keys: ["offlineRequired", "offlineBundled", "offlineExpected", "offlineFromProject"] },
  { id: "offline-sync", label: "Offline synchronisation", keys: ["syncServer", "syncPushes"] },
  { id: "daily-site-reports", label: "Daily site reports", keys: ["dsrReports", "dsrLabour", "dsrPlant", "dsrWork", "dsrAttachments"] },
  { id: "punch-list", label: "Punch list", keys: ["punchAsOf", "punchTasks", "punchEvidence"] },
] as const;

export type FieldSectionId = typeof FIELD_SECTIONS[number]["id"];

/** This device's own: what its storage was found to hold, its name, its field-copy state and its kept copies. */
export const FIELD_DEVICE_LOCAL_KEYS = [
  "calculated", "offlineDeviceCheckedAt", "offlineDeviceCopies", "fieldDeviceName", "fieldCopyOf", "fieldKept", "fieldExchanges",
] as const;

export const fieldSectionLabel = (sectionId: string) => FIELD_SECTIONS.find((section) => section.id === sectionId)?.label ?? sectionId;
