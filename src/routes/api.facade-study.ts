import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute('/api/facade-study')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { facadeStudyAccess, generateFacadeStudy } = await import(
          "../lib/facadeStudy.server"
        );
        const denied = facadeStudyAccess(request);
        if (denied === "host-unavailable") {
          return Response.json(
            { error: "Facade study generation requires the local Python engine." },
            { status: 503, headers: { "Cache-Control": "no-store" } },
          );
        }
        if (denied) {
          return Response.json(
            { error: "Cross-site request refused." },
            { status: 403, headers: { "Cache-Control": "no-store" } },
          );
        }
        if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
          return Response.json(
            { error: "Expected JSON." },
            { status: 415, headers: { "Cache-Control": "no-store" } },
          );
        }
        const { readAssistantBody, assistantFailure } = await import(
          "../lib/assistantAi.server"
        );
        try {
          const raw = await readAssistantBody(request.body, 16 * 1024);
          const model = await generateFacadeStudy(JSON.parse(raw), request.signal);
          return Response.json(model, {
            headers: {
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          });
        } catch (error) {
          const failure = assistantFailure(error);
          return Response.json(
            { error: failure.error },
            { status: failure.status, headers: { "Cache-Control": "no-store" } },
          );
        }
      },
    },
  },
});
