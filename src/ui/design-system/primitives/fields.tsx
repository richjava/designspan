import { Input as BaseInput } from "@ui-sdk/react/input";
import { Switch as BaseSwitch, SwitchThumb } from "@ui-sdk/react/switch";
import { Textarea as BaseTextarea } from "@ui-sdk/react/textarea";
import { SegmentedControl as BaseSegmented, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import clsx from "clsx";
import type { ComponentProps } from "react";

export function Input({ className, ...props }: Omit<ComponentProps<typeof BaseInput>, "className"> & { className?: string }) {
  return <BaseInput className={clsx("h-control rounded-control text-body", className)} {...props} />;
}

export function Textarea({ className, ...props }: Omit<ComponentProps<typeof BaseTextarea>, "className"> & { className?: string }) {
  return <BaseTextarea className={clsx("min-h-16 rounded-control text-body", className)} {...props} />;
}

export function Switch(props: ComponentProps<typeof BaseSwitch>) {
  return (
    <BaseSwitch {...props}>
      <SwitchThumb />
    </BaseSwitch>
  );
}

export function SegmentedControl<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <BaseSegmented<T> aria-label={label} value={value} onValueChange={(next) => next && onChange(next)}>
      <SegmentedControlIndicator />
      {options.map((o) => (
        <SegmentedControlItem key={o.value} value={o.value} className="h-control-compact px-2 text-body">
          {o.label}
        </SegmentedControlItem>
      ))}
    </BaseSegmented>
  );
}
