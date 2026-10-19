export type ProfessionalCoverageSummary = {
  requirements: number;
  profiles: number;
  revision?: string;
};

export function summarizeProfessionalCoverage(value: unknown): ProfessionalCoverageSummary | null {
  if (!value || typeof value !== "object") return null;
  const catalogue = value as {
    categories?: unknown;
    industries?: unknown;
    revision?: unknown;
  };
  if (!Array.isArray(catalogue.categories) || !Array.isArray(catalogue.industries)) return null;

  let requirements = 0;
  for (const category of catalogue.categories) {
    if (!category || typeof category !== "object") return null;
    const items = (category as { items?: unknown }).items;
    if (!Array.isArray(items)) return null;
    requirements += items.length;
  }

  if (requirements === 0 || catalogue.industries.length === 0) return null;
  const revision = typeof catalogue.revision === "string" && /^[a-f0-9]{16}$/i.test(catalogue.revision)
    ? catalogue.revision
    : undefined;
  return { requirements, profiles: catalogue.industries.length, ...(revision ? { revision } : {}) };
}
