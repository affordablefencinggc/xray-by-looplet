import { useEffect } from "react";
import { createRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { AppErrorComponent as BaseAppErrorComponent } from "@/lib/error-component";
import {
  isStaleChunkError,
  reloadTabAfterStaleChunk,
  STALE_CHUNK_MESSAGE,
  tryStaleChunkReload,
} from "./studio/staleChunkGuard";
import { routeTree } from "./routeTree.gen";

export function AppErrorComponent(props: ErrorComponentProps) {
  const staleChunk = isStaleChunkError(props.error);
  useEffect(() => {
    if (staleChunk) tryStaleChunkReload();
  }, [staleChunk]);

  if (staleChunk) {
    return (
      <main
        role="alert"
        data-testid="stale-chunk-error"
        className={
          "flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center " +
          "bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50"
        }
      >
        <h1 className="text-lg font-semibold">X-Ray has been updated</h1>
        <p className="max-w-md text-sm text-zinc-600 dark:text-zinc-300">
          {STALE_CHUNK_MESSAGE}
        </p>
        <button
          type="button"
          onClick={() => reloadTabAfterStaleChunk()}
          className={
            "cursor-pointer rounded-md border border-zinc-300 bg-zinc-900 px-4 py-2 text-sm font-medium text-white " +
            "hover:bg-zinc-800 dark:border-zinc-600 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          }
        >
          Reload now
        </button>
      </main>
    );
  }

  return <BaseAppErrorComponent {...props} />;
}

export function getRouter() {
  return createRouter({ routeTree, defaultErrorComponent: AppErrorComponent });
}
