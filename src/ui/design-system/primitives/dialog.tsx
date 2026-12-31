import { Dialog as Base, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";

export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <Base open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogBackdrop />
      <DialogContent className={wide ? "h-[85vh] w-[90vw] gap-3 rounded-dialog p-4" : "rounded-dialog"}>
        <div className="flex items-center justify-between">
          <DialogTitle className="text-title font-semibold">{title}</DialogTitle>
          <DialogClose aria-label="Close" className="size-control border-transparent bg-transparent p-0">
            <X aria-hidden="true" className="size-3.5" />
          </DialogClose>
        </div>
        {children}
      </DialogContent>
    </Base>
  );
}
