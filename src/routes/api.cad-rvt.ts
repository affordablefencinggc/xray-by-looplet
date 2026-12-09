import { createFileRoute } from "@tanstack/react-router";
import { getCadRvtStatus, inspectCadRvtServer } from "../lib/cadRvt.server.ts";

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export const Route = createFileRoute("/api/cad-rvt")({
  server: {
    handlers: {
      GET: async () => json(getCadRvtStatus(), 200),
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as { fileName?: string; bytesBase64?: string };
          if (!body.bytesBase64 || typeof body.bytesBase64 !== "string") {
            return json({ ok: false, error: "Provide bytesBase64 of the .rvt/.rfa file." }, 400);
          }
          const bytes = new Uint8Array(Buffer.from(body.bytesBase64, "base64"));
          const result = await inspectCadRvtServer(bytes, body.fileName || "model.rvt");
          return json(result, 200);
        } catch (error) {
          const msg = error instanceof Error ? error.message : "Could not inspect Revit file.";
          return json({ ok: false, error: msg }, 400);
        }
      },
    },
  },
});
