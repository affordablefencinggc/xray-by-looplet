export type ProfessionalCoverageSummary = {
  requirements: number;
  profiles: number;
};

export function summarizeProfessionalCoverage(value: unknown): ProfessionalCoverageSummary | null {
  if (!value || typeof value !== "object") return null;
  const catalogue = value as {
    categories?: unknown;
    industries?: unknown;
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
  return { requirements, profiles: catalogue.industries.length };
}
