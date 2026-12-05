import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/workspace-accounts")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const [{ getSql }, { createWorkspaceAccountsHttpHandler }] = await Promise.all([
          import("../lib/db"),
          import("../lib/workspaceAccounts.server"),
        ]);
        return createWorkspaceAccountsHttpHandler(getSql).get(request);
      },
      POST: async ({ request }) => {
        const [{ getSql }, { createWorkspaceAccountsHttpHandler }] = await Promise.all([
          import("../lib/db"),
          import("../lib/workspaceAccounts.server"),
        ]);
        return createWorkspaceAccountsHttpHandler(getSql).post(request);
      },
    },
  },
});
