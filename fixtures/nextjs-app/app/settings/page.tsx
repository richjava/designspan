import { Header } from "@/components/header";
import { MaybePromo } from "@/components/maybe-promo";
import { SettingsForm } from "@/components/settings-form";

export default function SettingsPage() {
  return (
    <>
      <Header title="Settings" />
      <SettingsForm />
      <MaybePromo />
    </>
  );
}
