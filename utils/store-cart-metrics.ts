import { createClient } from "@/utils/client";
import { cartMetricKey, preferenceKey } from "@/utils/store-metric-preference";

let cartSent: string | undefined;
let pendingCart: Promise<boolean> | undefined;

export async function recordCartStage(stage: "cart" | "quote") {
  try {
    if (localStorage.getItem(preferenceKey) !== "accepted") return;
    let id = sessionStorage.getItem(cartMetricKey);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(cartMetricKey, id);
    }

    const supabase = createClient();
    if (cartSent !== id) {
      const cartId = id;
      pendingCart ??= Promise.resolve(supabase.from("store_cart_events")
        .insert({ cart_id: cartId, stage: "cart" }))
        .then(({ error }) => {
          if (error && error.code !== "23505") return false;
          cartSent = cartId;
          return true;
        }).finally(() => { pendingCart = undefined; });
      if (!(await pendingCart) || cartSent !== id) return;
    }

    if (stage === "quote" && localStorage.getItem(preferenceKey) === "accepted") {
      await supabase.from("store_cart_events").insert({ cart_id: id, stage });
    }
  } catch {
    // Measurement is optional and does not affect checkout.
  }
}
