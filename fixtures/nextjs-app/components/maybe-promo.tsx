import { Promo } from "./promo";

const views = { promo: Promo };

export function MaybePromo() {
  const View = views.promo;
  const Slot = Promo;
  return (
    <>
      <Slot />
      <View />
    </>
  );
}
