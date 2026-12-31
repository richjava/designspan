import {
  Combobox as Base,
  ComboboxContent as BaseContent,
  ComboboxEmpty as BaseEmpty,
  ComboboxInput as BaseInput,
  ComboboxItem as BaseItem,
  ComboboxLabel as BaseLabel,
  ComboboxList as BaseList,
} from "@ui-sdk/react/combobox";
import clsx from "clsx";
import type { ComponentProps } from "react";

export { Base as Combobox };

export function ComboboxLabel({ className, ...props }: ComponentProps<typeof BaseLabel>) {
  return <BaseLabel className={clsx("text-caption text-text-muted", className)} {...props} />;
}

export function ComboboxInput({ className, ...props }: ComponentProps<typeof BaseInput>) {
  return <BaseInput className={clsx("h-control w-full rounded-control border border-border-strong bg-surface px-2 text-body text-text", className)} {...props} />;
}

export function ComboboxContent({ className, ...props }: ComponentProps<typeof BaseContent>) {
  return <BaseContent className={clsx("max-h-64 min-w-48 overflow-auto rounded-card border border-border bg-surface-raised p-1 shadow-float", className)} {...props} />;
}

export function ComboboxList({ className, ...props }: ComponentProps<typeof BaseList>) {
  return <BaseList className={clsx("flex flex-col", className)} {...props} />;
}

export function ComboboxItem({ className, ...props }: ComponentProps<typeof BaseItem>) {
  return <BaseItem className={clsx("flex h-control items-center rounded-control px-2 text-body text-text data-highlighted:bg-surface-hover", className)} {...props} />;
}

export function ComboboxEmpty({ className, ...props }: ComponentProps<typeof BaseEmpty>) {
  return <BaseEmpty className={clsx("px-2 py-1.5 text-body text-text-muted", className)} {...props} />;
}
