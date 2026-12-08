"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ACCEPTED_EXTENSIONS,
  ApiError,
  MAX_UPLOAD_BYTES,
  deleteDocument,
  listDocuments,
  uploadDocument,
} from "./api";
import type { DocumentListState, DocumentResponse, PendingUpload } from "./types";

/** Checks that can be made without the server, so obvious mistakes fail immediately. */
function localProblem(file: File): string | null {
  const name = file.name.toLowerCase();
  if (!ACCEPTED_EXTENSIONS.some((extension) => name.endsWith(extension))) {
    return "Unsupported file type. Use PDF, TXT or MD.";
  }
  if (file.size > MAX_UPLOAD_BYTES) return "File is larger than 10 MB.";
  if (file.size === 0) return "File is empty.";
  return null;
}

const message = (error: unknown) =>
  error instanceof ApiError ? error.message : "Something went wrong.";

/**
 * Document list state backed by the API. `online` re-triggers loading when the backend
 * comes back, so the list recovers without a page reload.
 */
export function useDocuments(online: boolean) {
  const [documents, setDocuments] = useState<DocumentResponse[]>([]);
  const [state, setState] = useState<DocumentListState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [deletingIds, setDeletingIds] = useState<string[]>([]);
  /** A failed delete. Kept apart from `error` so that reloading the list does not hide it. */
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const nextKey = useRef(0);

  const reload = useCallback(async () => {
    try {
      setDocuments(await listDocuments());
      setState("ready");
      setError(null);
    } catch (caught) {
      setState("error");
      setError(message(caught));
    }
  }, []);

  useEffect(() => {
    if (online) void reload();
  }, [online, reload]);

  const upload = useCallback(
    async (files: File[]) => {
      // One at a time: each upload runs the embedding model on the server's CPU.
      for (const file of files) {
        const key = nextKey.current++;
        const problem = localProblem(file);
        if (problem) {
          setUploads((all) => [...all, { key, name: file.name, state: "failed", detail: problem }]);
          continue;
        }
        setUploads((all) => [...all, { key, name: file.name, state: "uploading" }]);
        try {
          await uploadDocument(file);
          setUploads((all) => all.filter((item) => item.key !== key));
          await reload();
        } catch (caught) {
          setUploads((all) =>
            all.map((item) =>
              item.key === key ? { ...item, state: "failed", detail: message(caught) } : item,
            ),
          );
        }
      }
    },
    [reload],
  );

  const dismissUpload = useCallback((key: number) => {
    setUploads((all) => all.filter((item) => item.key !== key));
  }, []);

  const remove = useCallback(
    async (documentId: string) => {
      setDeletingIds((ids) => [...ids, documentId]);
      setDeleteError(null);
      try {
        await deleteDocument(documentId);
        setDocuments((all) => all.filter((doc) => doc.document_id !== documentId));
      } catch (caught) {
        // 404 means it is already gone; anything else is shown and the list is refreshed.
        if (!(caught instanceof ApiError && caught.status === 404)) setDeleteError(message(caught));
        await reload();
      } finally {
        setDeletingIds((ids) => ids.filter((id) => id !== documentId));
      }
    },
    [reload],
  );

  return {
    documents,
    state,
    error,
    deleteError,
    uploads,
    deletingIds,
    reload,
    upload,
    dismissUpload,
    remove,
  };
}

export type DocumentsController = ReturnType<typeof useDocuments>;
