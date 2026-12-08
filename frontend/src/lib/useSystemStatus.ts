"use client";

import { useEffect, useState } from "react";
import { getHealth, getVersion } from "./api";
import type { SystemStatus } from "./types";

const POLL_MS = 15000;

/** Polls the real backend. This is the only live data in the Milestone 1 UI. */
export function useSystemStatus(): SystemStatus {
  const [status, setStatus] = useState<SystemStatus>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        // Health decides online/offline; version details are optional extras.
        const [health, version] = await Promise.all([
          getHealth(),
          getVersion().catch(() => null),
        ]);
        if (!cancelled) setStatus({ kind: "online", health, version });
      } catch {
        if (!cancelled) setStatus({ kind: "offline" });
      }
    }

    check();
    const timer = setInterval(check, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  return status;
}
