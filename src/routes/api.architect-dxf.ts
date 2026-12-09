import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/architect-dxf")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const { architectDxfAccess, generateArchitectDxfWithEzdxf, parseArchitectDxfRequest } = await import(
          "../lib/architectDxf.server"
        );
        const denied = architectDxfAccess(request);
        if (denied === "host-unavailable") {
          return Response.json(
            { error: "Server-side ezdxf DXF export requires the local Python engine." },
            { status: 503 },
          );
        }
        if (denied) {
          return Response.json({ error: "Cross-site request refused." }, { status: 403 });
        }
        if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
          return Response.json({ error: "Expected JSON." }, { status: 415 });
        }
        const { readAssistantBody, assistantFailure } = await import("../lib/assistantAi.server");
        try {
          const raw = await readAssistantBody(request.body, 16 * 1024 * 1024);
          const { project } = parseArchitectDxfRequest(JSON.parse(raw));
          const result = await generateArchitectDxfWithEzdxf(project, request.signal);
          return Response.json(result, {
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
