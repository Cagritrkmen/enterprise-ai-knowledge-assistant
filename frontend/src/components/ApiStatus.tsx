import type { SystemStatus } from "@/lib/types";

const dotClass: Record<SystemStatus["kind"], string> = {
  online: "bg-ok",
  offline: "bg-danger",
  loading: "bg-muted",
};

export function statusLabel(status: SystemStatus): string {
  if (status.kind === "online") return "API online";
  if (status.kind === "offline") return "API offline";
  return "Checking API…";
}

/** Header pill that shows whether the real backend is reachable. */
export function ApiStatus({ status }: { status: SystemStatus }) {
  const label = statusLabel(status);
  return (
    <p
      role="status"
      title={label}
      className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-surface px-2 py-2 text-xs text-muted sm:px-3 sm:py-1.5"
    >
      <span aria-hidden="true" className={`size-2 rounded-full ${dotClass[status.kind]}`} />
      {/* On narrow screens only the dot is shown; the text stays available to screen readers. */}
      <span className="sr-only sm:not-sr-only">{label}</span>
    </p>
  );
}
