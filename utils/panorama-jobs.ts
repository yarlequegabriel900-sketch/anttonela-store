import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { triggerPanoramaWorkflow } from "./trigger-panorama-workflow";

/**
 * Leaves the durable work in Supabase and only uses GitHub Actions as the
 * immediate wake-up signal. The unique partial index makes this idempotent
 * when the database trigger also enqueues the product.
 */
export async function enqueuePanoramaJob(
  supabase: SupabaseClient,
  productId: string,
  operation: "generate" | "regenerate" = "generate",
) {
  const { error } = await supabase.from("panorama_jobs").insert({
    product_id: productId,
    operation,
    status: "pending",
  });

  if (error && error.code !== "23505") {
    throw new Error(`No se pudo crear la solicitud de escaparate: ${error.message}`);
  }

  const dispatched = await triggerPanoramaWorkflow();
  return { created: !error, dispatched };
}
