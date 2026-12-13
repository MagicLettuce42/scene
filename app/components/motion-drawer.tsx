import type { ReactNode } from "react";

export default function MotionDrawer({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className="catalogue-filter-drawer" data-open={open} inert={!open}>
      <div>{children}</div>
    </div>
  );
}
