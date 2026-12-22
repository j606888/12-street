import { PILL } from "./ui";

/** Whether the customer has ever opened their link. */
export function ShareStatePill({ opened }: { opened: boolean }) {
  return (
    <span
      className={`${PILL} ${opened ? "bg-ok-bg text-ok-fg" : "bg-admin-chip text-ink-2"}`}
    >
      {opened ? "已開啟" : "尚未開啟"}
    </span>
  );
}
