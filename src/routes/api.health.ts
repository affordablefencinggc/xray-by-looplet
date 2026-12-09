import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () =>
        Response.json(
          {
            ok: true,
            pid: process.pid,
            uptimeSec: Math.round(process.uptime()),
            envReady: Boolean(
              process.env.MINIMAX_API_KEY ||
                process.env.XRAY_MINIMAX_EDGE_URL ||
                process.env.GEMINI_API_KEY ||
                process.env.GOOGLE_API_KEY,
            ),
          },
          { headers: { 'Cache-Control': 'no-store' } },
        ),
    },
  },
});
