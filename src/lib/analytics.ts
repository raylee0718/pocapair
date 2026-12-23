import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";

export type FunnelEventName =
  | "REGISTER_SUBMIT"
  | "REGISTER_SUCCESS"
  | "AUTH_RATE_LIMIT"
  | "LISTING_CREATED"
  | "PROPOSAL_SENT"
  | "MATCH_CONFIRMED"
  | "PRICE_ALERT_SET";

export function trackFunnelEvent(
  eventName: FunnelEventName,
  meta: Record<string, unknown> = {}
): void {
  if (!isSupabaseConfigured || !supabase) return;
  supabase
    .rpc("log_funnel_event_rpc", {
      p_event_name: eventName,
      p_meta: meta,
    })
    .then(
      () => {},
      () => {}
    );
}
