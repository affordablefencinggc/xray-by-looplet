import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/cad-dwg")({
  server: {
    handlers: {
      GET: async () => {
        const { resolveXRayCadExecutable } = await import("../lib/cadDwg.server");
        return Response.json(resolveXRayCadExecutable(), {
          headers: { "Cache-Control": "no-store" },
        });
      },
      POST: async ({ request }) => {
        const { CadDwgError, runNativeDwgConversion } = await import("../lib/cadDwg.server");
        try {
          const body = (await request.json()) as { action?: "to-dwg" | "to-dxf"; bytesBase64?: string };
          const result = await runNativeDwgConversion({
            action: body.action as "to-dwg" | "to-dxf",
            bytesBase64: String(body.bytesBase64 ?? ""),
          });
          return Response.json(result, { headers: { "Cache-Control": "no-store" } });
        } catch (err) {
          if (err instanceof CadDwgError) {
            return Response.json(
              { ok: false, code: err.code, error: err.message, warnings: err.warnings },
              { status: err.status, headers: { "Cache-Control": "no-store" } },
            );
          }
          return Response.json(
            { ok: false, code: "dwg_error", error: err instanceof Error ? err.message : "DWG conversion failed." },
            { status: 500, headers: { "Cache-Control": "no-store" } },
          );
        }
      },
    },
  },
});
