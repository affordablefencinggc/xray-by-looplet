import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/pricing-research")({
  server: {
    handlers: {
      GET: async () => {
        const { createPricingResearchHandlers } = await import("../lib/pricingResearchHttp.server");
        return createPricingResearchHandlers().getStatus();
      },
      POST: async ({ request }) => {
        const { createPricingResearchHandlers } = await import("../lib/pricingResearchHttp.server");
        return createPricingResearchHandlers().post(request);
      },
    },
  },
});
