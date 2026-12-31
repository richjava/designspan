import { Toast, ToastAction, ToastClose, ToastDescription, ToastRegion, ToastTitle, toast } from "@ui-sdk/react/toast";
import { X } from "lucide-react";
import { Button } from "./button";

export function notify(title: string, options: { description?: string; error?: boolean; action?: { label: string; run: () => unknown } } = {}) {
  const show = options.error ? toast.error : toast;
  return show(title, {
    description: options.description,
    duration: options.error || options.action ? 8000 : 4000,
    action: options.action && { label: options.action.label, onAction: () => options.action!.run() },
  });
}

export function Toasts() {
  return (
    <ToastRegion side="bottom" align="center">
      {() => (
        <Toast className="flex-nowrap rounded-card bg-surface-raised p-3 data-[type=error]:border-danger">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <ToastTitle className="font-medium" />
            <ToastDescription className="text-text-muted" />
          </div>
          <ToastAction render={<Button />} />
          <ToastClose render={<Button variant="ghost" iconOnly aria-label="Dismiss" />}>
            <X aria-hidden="true" />
          </ToastClose>
        </Toast>
      )}
    </ToastRegion>
  );
}
