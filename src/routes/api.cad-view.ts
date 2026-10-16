import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/cad-view')({ server: { handlers: {
  POST: async ({ request }) => {
    // Local development workspace only: hosted builds never run a Python engine
    // or write drawings to a server filesystem.
    const host = new URL(request.url).hostname;
    if (process.env.NODE_ENV !== 'development' || !['localhost', '127.0.0.1', '[::1]'].includes(host))
      return Response.json({ error: 'The CAD view engine is unavailable in this host.' }, { status: 503 });
    const { allowAssistantRequest, readAssistantBody, assistantFailure } = await import('../lib/assistantAi.server');
    if (!allowAssistantRequest(request)) return Response.json({ error: 'Cross-site request refused.' }, { status: 403 });
    if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
      return Response.json({ error: 'Expected JSON.' }, { status: 415 });
    try {
      const { cadView } = await import('../lib/cadView.server');
      const raw = await readAssistantBody(request.body, 42 * 1024 * 1024);
      return Response.json(await cadView(JSON.parse(raw), request.signal), { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      const failure = assistantFailure(error);
      return Response.json({ error: failure.error }, { status: failure.status });
    }
  },
} } });
