import type { ComponentType } from "react";
import { Promo } from "./promo";

const views = { promo: Promo };

function lookup(): { view: ComponentType } {
  return { view: Promo };
}

export function MaybePromo() {
  const View = views.promo;
  const Slot = Promo;
  const Runtime = lookup().view;
  return (
    <>
      <Slot />
      <View />
      <Runtime />
    </>
  );
}
