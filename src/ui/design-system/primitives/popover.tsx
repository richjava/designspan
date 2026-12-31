import {
  Popover,
  PopoverClose as BaseClose,
  PopoverContent as BaseContent,
  PopoverDescription as BaseDescription,
  PopoverTitle as BaseTitle,
  PopoverTrigger as BaseTrigger,
} from "@ui-sdk/react/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import clsx from "clsx";
import type { ComponentProps } from "react";
import { PopupChevron } from "./display";

export { Popover };

export function PopoverTrigger({ className, tooltip, children, ...props }: ComponentProps<typeof BaseTrigger> & { tooltip?: string }) {
  const trigger = (
    <BaseTrigger
      className={clsx(
        "group inline-flex h-control shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-control border border-border-strong bg-surface px-2.5 text-body font-medium text-text hover:bg-surface-hover data-[open]:bg-surface-hover data-disabled:opacity-50 data-disabled:hover:bg-surface [&_svg]:size-3.5",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          <span>{typeof children === "function" ? children(state) : children}</span>
          <PopupChevron />
        </>
      )}
    </BaseTrigger>
  );
  if (!tooltip) return trigger;
  return (
    <Tooltip>
      <TooltipTrigger render={trigger} />
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

export function PopoverContent({ className, ...props }: ComponentProps<typeof BaseContent>) {
  return <BaseContent className={clsx("w-80 rounded-card border border-border-strong bg-surface-raised p-3 shadow-float", className)} {...props} />;
}

export function PopoverTitle({ className, ...props }: ComponentProps<typeof BaseTitle>) {
  return <BaseTitle className={clsx("text-title font-semibold text-text", className)} {...props} />;
}

export function PopoverDescription({ className, ...props }: ComponentProps<typeof BaseDescription>) {
  return <BaseDescription className={clsx("text-caption text-text-muted", className)} {...props} />;
}

export function PopoverClose({ className, ...props }: ComponentProps<typeof BaseClose>) {
  return (
    <BaseClose
      className={clsx(
        "inline-flex h-control items-center justify-center rounded-control border border-border-strong bg-surface px-2.5 text-body font-medium text-text hover:bg-surface-hover",
        className,
      )}
      {...props}
    />
  );
}
