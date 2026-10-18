import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/wall-framing")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { wallFramingAccess, runWallFraming } = await import("../lib/wallFraming.server");
        const denied = wallFramingAccess(request);
        if (denied === "host-unavailable")
          return Response.json({ error: "The wall framing list needs the local Python engine." }, { status: 503 });
        if (denied) return Response.json({ error: "Cross-site request refused." }, { status: 403 });
        if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
          return Response.json({ error: "Expected JSON." }, { status: 415 });
        const { readAssistantBody, assistantFailure } = await import("../lib/assistantAi.server");
        try {
          const raw = await readAssistantBody(request.body, 600 * 1024);
          return Response.json(await runWallFraming(JSON.parse(raw), request.signal), {
            headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
          });
        } catch (error) {
          const failure = assistantFailure(error);
          return Response.json({ error: failure.error }, { status: failure.status });
        }
      },
    },
  },
});
