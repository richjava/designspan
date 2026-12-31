import { Button as Base, type ButtonProps as BaseProps } from "@ui-sdk/react/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import clsx from "clsx";
import type { ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "variation";

const variants: Record<Variant, string> = {
  primary: "border-accent bg-accent text-on-accent hover:bg-accent/90",
  secondary: "border-border-strong bg-surface text-text hover:bg-surface-hover",
  ghost: "border-transparent bg-transparent text-text hover:bg-surface-hover",
  danger: "border-danger bg-transparent text-danger hover:bg-danger/10",
  variation: "border-transparent bg-variation/12 text-variation hover:bg-variation/20",
};

export type ButtonProps = Omit<BaseProps, "className"> & { variant?: Variant; className?: string; iconOnly?: boolean; size?: "default" | "pill" | "badge"; tooltip?: string };

export function Button({ variant = "secondary", className, iconOnly, size = "default", tooltip, children, ...props }: ButtonProps) {
  const buttonProps = {
    className: clsx(
      "font-medium transition-colors [&_svg]:shrink-0",
      size === "pill"
        ? "h-control-compact gap-0.5 rounded-full px-1.5 text-caption [&_svg]:size-3"
        : size === "badge"
          ? "h-5 gap-0.5 rounded-control px-1.5 text-caption [&_svg]:size-3"
          : clsx("h-control gap-1.5 rounded-control text-body [&_svg]:size-3.5", iconOnly ? "w-control p-0" : "px-2.5"),
      variants[variant],
      className,
    ),
    ...props,
  };
  if (!tooltip) return <Base {...buttonProps}>{children}</Base>;
  return (
    <Tooltip>
      <TooltipTrigger render={<Base {...buttonProps}>{children}</Base>} />
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

export function IconButton({ label, children, className, ...props }: Omit<ButtonProps, "children"> & { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant="ghost" iconOnly aria-label={label} className={className} {...props} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
