import {
  Menu,
  MenuContent as BaseContent,
  MenuItemIndicator as BaseIndicator,
  MenuRadioGroup as BaseRadioGroup,
  MenuRadioItem as BaseRadioItem,
  MenuTrigger as BaseTrigger,
} from "@ui-sdk/react/menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import clsx from "clsx";
import type { ComponentProps } from "react";
import { PopupChevron } from "./display";

export { Menu };

export function MenuTrigger({ className, iconOnly, tooltip, children, ...props }: ComponentProps<typeof BaseTrigger> & { iconOnly?: boolean; tooltip?: string }) {
  const trigger = (
    <BaseTrigger
      className={clsx(
        "group inline-flex items-center justify-center rounded-control text-text hover:bg-surface-hover data-[open]:bg-surface-hover data-disabled:opacity-50 data-disabled:hover:bg-surface [&_svg]:size-3.5",
        iconOnly ? "size-control border-transparent bg-transparent p-0 font-medium" : "h-control shrink-0 gap-1 whitespace-nowrap border border-border-strong bg-surface px-2.5 text-body",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          {iconOnly ? (typeof children === "function" ? children(state) : children) : <span>{typeof children === "function" ? children(state) : children}</span>}
          {!iconOnly && <PopupChevron />}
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

export function MenuContent({ className, ...props }: ComponentProps<typeof BaseContent>) {
  return <BaseContent className={clsx("min-w-36 rounded-card border border-border-strong bg-surface-raised p-1 shadow-float", className)} {...props} />;
}

export function MenuRadioGroup({ className, ...props }: ComponentProps<typeof BaseRadioGroup>) {
  return <BaseRadioGroup className={clsx("flex flex-col", className)} {...props} />;
}

export function MenuRadioItem({ className, ...props }: ComponentProps<typeof BaseRadioItem>) {
  return <BaseRadioItem className={clsx("flex h-control items-center gap-2 rounded-control px-2 text-body text-text data-highlighted:bg-surface-hover", className)} {...props} />;
}

export function MenuItemIndicator({ className, ...props }: ComponentProps<typeof BaseIndicator>) {
  return <BaseIndicator className={clsx("size-3.5 text-accent", className)} {...props} />;
}
