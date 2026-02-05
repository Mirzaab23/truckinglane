import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  console.log("=== LOOKUP DEMO LOADS ===");

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    console.log("Request body:", JSON.stringify(body));

    const { load_number, origin_city, destination_city } = body;

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!SUPABASE_URL || !SERVICE_KEY) {
      return new Response(
        JSON.stringify({ error: "Server misconfiguration" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    // ---------- Helpers ----------

    const extractCity = (input?: string): string =>
      input ? input.split(",")[0].trim() : "";

    const normalizeLoadNumber = (input?: string): string =>
      input ? input.replace(/[-\s]/g, "") : "";

    // ---------- Query ----------

    let query = supabase
      .from("demo_loads")
      .select(
        `
        load_number,
        pickup_city,
        pickup_state,
        dest_city,
        dest_state,
        ship_date,
        trailer_type,
        weight_lbs,
        miles,
        commodity
      `,
      )
      .eq("is_active", true)
      .eq("status", "open");

    if (load_number) {
      const normalized = normalizeLoadNumber(load_number);
      query = query.ilike("load_number", `%${normalized}%`);
    }

    if (origin_city) {
      const city = extractCity(origin_city);
      query = query.ilike("pickup_city", `%${city}%`);
    }

    if (destination_city) {
      const city = extractCity(destination_city);
      query = query.ilike("dest_city", `%${city}%`);
    }

    query = query.limit(5);

    const { data, error } = await query;

    if (error) {
      console.error("Query error:", error);
      return new Response(
        JSON.stringify({ error: "Failed to query demo loads" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    if (!data || data.length === 0) {
      return new Response(
        JSON.stringify({
          found: false,
          message: "No demo loads found for that search.",
          loads: [],
          demo: true,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ---------- Format for Voice ----------

    const formattedLoads = data.map((load) => ({
      load_number: load.load_number,
      lane: `${load.pickup_city}, ${load.pickup_state} → ${load.dest_city}, ${load.dest_state}`,
      pickup: `${load.pickup_city}, ${load.pickup_state}`,
      delivery: `${load.dest_city}, ${load.dest_state}`,
      ship_date: load.ship_date,
      trailer_type: load.trailer_type,
      weight_lbs: load.weight_lbs,
      miles: load.miles,
      commodity: load.commodity,
    }));

    return new Response(
      JSON.stringify({
        found: true,
        count: formattedLoads.length,
        loads: formattedLoads,
        demo_notice:
          "This is a demo experience. Loads shown are examples and cannot be claimed.",
        demo: true,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("Unhandled error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error", demo: true }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
