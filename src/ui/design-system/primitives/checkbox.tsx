import { Checkbox as Base, CheckboxGroup as BaseGroup, CheckboxIndicator as BaseIndicator } from "@ui-sdk/react/checkbox";
import { Check } from "lucide-react";
import clsx from "clsx";
import type { ComponentProps } from "react";

export function Checkbox({ className, ...props }: Omit<ComponentProps<typeof Base>, "className"> & { className?: string }) {
  return (
    <Base
      className={clsx(
        "inline-flex size-3.5 shrink-0 items-center justify-center rounded-control border border-border-strong bg-surface text-on-accent data-checked:border-accent data-checked:bg-accent",
        className,
      )}
      {...props}
    >
      <BaseIndicator className="flex items-center justify-center">
        <Check aria-hidden="true" className="size-3" />
      </BaseIndicator>
    </Base>
  );
}

export function CheckboxGroup<T extends string = string>({ className, ...props }: ComponentProps<typeof BaseGroup<T>> & { className?: string }) {
  return <BaseGroup className={clsx("flex flex-col gap-1", className)} {...props} />;
}
