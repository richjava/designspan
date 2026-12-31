import { usePreference } from "@ui-sdk/react/preferences";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { colorScheme, Menu, MenuContent, MenuItemIndicator, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "../design-system";

const OPTIONS = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
] as const;

export function ThemeSwitch() {
  const { value } = usePreference(colorScheme);
  const current = OPTIONS.find((option) => option.value === value) ?? OPTIONS[0];
  const Icon = current.icon;
  return (
    <Menu>
      <Tooltip>
        <TooltipTrigger render={<MenuTrigger iconOnly aria-label="Theme" />}>
          <Icon aria-hidden="true" />
        </TooltipTrigger>
        <TooltipContent>Theme</TooltipContent>
      </Tooltip>
      <MenuContent align="end">
        <MenuRadioGroup name="theme" value={value} onValueChange={(next) => (next === "system" || next === "light" || next === "dark") && colorScheme.set(next)}>
          {OPTIONS.map((option) => (
            <MenuRadioItem key={option.value} value={option.value} closeOnSelect>
              <MenuItemIndicator keepMounted>
                <Check aria-hidden="true" />
              </MenuItemIndicator>
              {option.label}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
