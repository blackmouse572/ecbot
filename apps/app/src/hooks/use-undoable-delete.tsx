import { readApiError } from "@/libs/api-error";
import { pendingDeletesAtom, UNDO_DELETE_MS } from "@/libs/pending-deletes";
import { toast } from "@medusajs/ui";
import { useAtom } from "jotai";
import { useCallback } from "react";
import { UndoToastButton } from "@/components/undo-toast/undo-toast-button";

type UndoableDelete = {
  id: string;
  /** The toast, e.g. 'Đã xóa nhãn "Khách sỉ"'. */
  message: string;
  /** Sends the delete, once Hoàn tác has not been pressed in time. */
  commit: () => Promise<unknown>;
  /** The toast when the delete fails and the row comes back. */
  failedMessage: string;
};

/**
 * A restorable delete (DESIGN.md, errors and recovery): the row goes at
 * once, a toast offers Hoàn tác for 10 seconds, and only then is the delete
 * sent. Lists pass their rows through `visible` to hide what is pending.
 */
export function useUndoableDelete() {
  const [pending, setPending] = useAtom(pendingDeletesAtom);

  const release = useCallback(
    (id: string) =>
      setPending((ids) => {
        const next = new Set(ids);
        next.delete(id);
        return next;
      }),
    [setPending],
  );

  const remove = useCallback(
    ({ id, message, commit, failedMessage }: UndoableDelete) => {
      setPending((ids) => new Set(ids).add(id));
      // The id stays hidden after the delete goes through: the list's own
      // refetch drops the row, and showing it again would flash it back.
      const timer = setTimeout(() => {
        commit().catch((error: unknown) => {
          release(id);
          toast.error(readApiError(error).message ?? failedMessage);
        });
      }, UNDO_DELETE_MS);

      const toastId = `undo-delete-${id}`;
      toast.success(message, {
        id: toastId,
        duration: UNDO_DELETE_MS,
        description: (
          <UndoToastButton
            toastId={toastId}
            onUndo={() => {
              clearTimeout(timer);
              release(id);
            }}
          />
        ),
      });
    },
    [release, setPending],
  );

  const visible = useCallback(
    <T extends { id: string }>(rows: T[]) =>
      pending.size ? rows.filter((row) => !pending.has(row.id)) : rows,
    [pending],
  );

  return { remove, visible };
}
