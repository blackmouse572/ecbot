import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * Writes a change into every cached query under `queryKey` before the server
 * answers, and returns how to put the old data back if the call fails.
 */
export async function patchQueries<T>(
  qc: QueryClient,
  queryKey: QueryKey,
  update: (old: T) => T,
): Promise<() => void> {
  await qc.cancelQueries({ queryKey });
  const previous = qc.getQueriesData<T>({ queryKey });
  qc.setQueriesData<T>({ queryKey }, (old) =>
    old === undefined ? old : update(old),
  );
  return () => previous.forEach(([key, data]) => qc.setQueryData(key, data));
}

/** Id of a row shown before the server created it. */
export const tempId = () => `tmp-${crypto.randomUUID()}`;

export const isTempId = (id: string) => id.startsWith("tmp-");

// Server id -> the temporary id its row was first drawn with, so the row
// keeps its React key (and doesn't animate in twice) once the real one lands.
const aliases = new Map<string, string>();

export const keepRowKey = (serverId: string, temporaryId: string) =>
  aliases.set(serverId, temporaryId);

export const rowKey = (id: string) => aliases.get(id) ?? id;
