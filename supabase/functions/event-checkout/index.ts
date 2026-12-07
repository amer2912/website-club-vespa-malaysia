// Supabase Edge Function: event-checkout
// Public ticket checkout for events sold on the club website (no login).
// Creates a pending order in the database, then a ToyyibPay bill on the
// ORGANISER's ToyyibPay account, so the money goes straight to them.
//
// Deploy with JWT verification turned OFF (buyers do not have to log in).
// Member price: when the buyer ticks "member price", the request carries
// their member-portal login; it is verified here with Supabase Auth and the
// database decides whether the member qualifies (active on the event date,
// profile complete, one member-price order per event).
//
// Events with payment_gateway = 'billplz' (SQL 024) get a Billplz bill on
// VCM's Billplz account instead.
//
// Secrets (Dashboard -> Edge Functions -> Secrets):
//   EVENT_TOYYIBPAY_<NAME>  the organiser's ToyyibPay user secret key; the
//                           events row names which secret to use
//   TOYYIBPAY_BASE_URL      https://toyyibpay.com (live) or https://dev.toyyibpay.com
//   SITE_URL                https://vespaclubmalaysia.com
//   BILLPLZ_API_KEY, BILLPLZ_BASE_URL       (same as membership payments)
//   BILLPLZ_EVENT_COLLECTION_ID (optional)  collection for event tickets;
//                           BILLPLZ_COLLECTION_ID is used when it is not set
//   CHIP_SECRET_KEY, CHIP_BRAND_ID  for events with payment_gateway = 'chip'
//                           (SQL 025); CHIP_BASE_URL defaults to
//                           https://gate.chip-in.asia/api/v1
// SUPABASE_URL and the project keys are provided by Supabase automatically.

import { createClient } from "npm:@supabase/supabase-js@2.118.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
function firstKey(...names: string[]): string {
  for (const name of names) {
    const raw = Deno.env.get(name);
    if (!raw) continue;
    if (raw.trim().startsWith("{")) {
      try {
        const map = JSON.parse(raw) as Record<string, string>;
        const value = map["default"] ?? Object.values(map)[0];
        if (value) return value;
      } catch { /* not JSON, ignore */ }
      continue;
    }
    return raw;
  }
  return "";
}
const SERVICE_KEY = firstKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY", "VCM_SECRET_KEY");
const TP_BASE = (Deno.env.get("TOYYIBPAY_BASE_URL") ?? "https://dev.toyyibpay.com").replace(/\/+$/, "");
const SITE_URL = (Deno.env.get("SITE_URL") ?? "https://vespaclubmalaysia.com").replace(/\/+$/, "");
const BP_KEY = Deno.env.get("BILLPLZ_API_KEY") ?? "";
const BP_BASE = (Deno.env.get("BILLPLZ_BASE_URL") ?? "").replace(/\/+$/, "").replace(/\/api$/, "");
const BP_COLLECTION = Deno.env.get("BILLPLZ_EVENT_COLLECTION_ID") || Deno.env.get("BILLPLZ_COLLECTION_ID") || "";
const bpAuth = () => "Basic " + btoa(`${BP_KEY}:`);
const CHIP_KEY = Deno.env.get("CHIP_SECRET_KEY") ?? "";
const CHIP_BRAND = Deno.env.get("CHIP_BRAND_ID") ?? "";
const CHIP_BASE = (Deno.env.get("CHIP_BASE_URL") ?? "https://gate.chip-in.asia/api/v1").replace(/\/+$/, "");
// CHIP wants "<country code> <number>", e.g. "+60 123456789".
function chipPhone(phone: string | null): string {
  let d = String(phone ?? "").replace(/\D/g, "");
  if (d.startsWith("0")) d = "60" + d.slice(1);
  return /^601\d{8,9}$/.test(d) ? `+60 ${d.slice(2)}` : "";
}
function bpMobile(phone: string | null): string {
  let d = String(phone ?? "").replace(/\D/g, "");
  if (d.startsWith("0")) d = "6" + d;
  return /^601\d{8,9}$/.test(d) ? d : "";
}

const ALLOWED_ORIGINS = new Set([
  SITE_URL,
  SITE_URL.replace("://", "://www."),
  ...(Deno.env.get("EXTRA_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
]);

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.has(origin) ? origin : SITE_URL,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { error: "Method not allowed" });
  if (!SERVICE_KEY) return json(req, 500, { error: "Server keys are not configured." });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(req, 400, { error: "Invalid request." });
  }
  const eventId = text(body.event, 40);
  if (!/^[a-z0-9-]{3,40}$/.test(eventId)) return json(req, 400, { error: "Unknown event." });

  const service = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const { data: event, error: eventError } = await service
    .from("events")
    .select("id, title, venue, bill_name, toyyibpay_secret_name, toyyibpay_category_code, payment_channel, payment_gateway")
    .eq("id", eventId)
    .maybeSingle();
  if (eventError) return json(req, 500, { error: "Could not load the event." });
  if (!event) return json(req, 404, { error: "Unknown event." });

  const useBillplz = event.payment_gateway === "billplz";
  const useChip = event.payment_gateway === "chip";
  const secretName = event.toyyibpay_secret_name ?? "";
  const tpSecret = /^EVENT_TOYYIBPAY_[A-Z0-9_]{1,40}$/.test(secretName) ? Deno.env.get(secretName) ?? "" : "";
  if (useChip ? !CHIP_KEY || !CHIP_BRAND : useBillplz ? !BP_KEY || !BP_BASE || !BP_COLLECTION : !tpSecret || !event.toyyibpay_category_code) {
    return json(req, 503, { error: "Ticket payment is not open yet. Please try again later." });
  }

  // Member price: only when asked for, and only with a valid member-portal login.
  let memberUser: string | null = null;
  if (body.use_member === true) {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    const { data: who } = token ? await service.auth.getUser(token) : { data: { user: null } };
    if (!who?.user?.id) {
      return json(req, 401, { error: "Please log in to the member portal again to get the member price." });
    }
    memberUser = who.user.id;
  }

  // All checks (open, sales close, size stock, limits, member price) happen in the database.
  const { data: order, error: orderError } = await service.rpc("event_start_order", {
    p_event: eventId,
    p_full_name: text(body.full_name, 120),
    p_phone: text(body.phone, 20),
    p_email: text(body.email, 200),
    p_moto_type: text(body.moto_type, 40),
    p_moto_model: text(body.moto_model, 80),
    p_size: text(body.shirt_size, 10),
    // optional survey ("interested in"); the database keeps only the event's own options
    p_size_note: text(body.size_note, 100),
    p_interests: Array.isArray(body.interests) ? body.interests.slice(0, 10).map((v) => text(v, 80)).filter(Boolean) : [],
    p_member_user: memberUser,
  });
  if (orderError || !order) return json(req, 400, { error: orderError?.message ?? "Could not create the order." });

  const ticketUrl = `${SITE_URL}/acara/tiket.html?code=${order.ticket_code}`;
  // Registration-only events (size "Entry") have no T-shirt size to show on the bill.
  const what = order.shirt_size === "Entry" ? "Pendaftaran" : `Saiz baju ${order.shirt_size}`;

  if (useChip) {
    // CHIP Collect: POST /purchases/ (price in sen). Redirects and the callback
    // sit at the top level of the body, not inside "purchase". A failed or
    // cancelled payment goes back to the event page with a clear message
    // (not to the ticket page, which would show "waiting for payment").
    const eventPage = `${SITE_URL}/acara/${eventId === "isd-2026" ? "isd2026" : eventId}.html`;
    const payload = {
      brand_id: CHIP_BRAND,
      reference: order.id,
      client: { email: order.email, full_name: String(order.full_name).slice(0, 128), ...(chipPhone(order.phone) ? { phone: chipPhone(order.phone) } : {}) },
      purchase: {
        currency: "MYR",
        products: [{ name: `${event.title} · ${what}`.slice(0, 256), price: order.amount_cents, quantity: "1" }],
        notes: `Tiket & kod QR anda / Your ticket and QR code: ${ticketUrl}`,
      },
      success_redirect: ticketUrl,
      failure_redirect: `${eventPage}?bayaran=gagal&tiket=${order.ticket_code}#buy`,
      cancel_redirect: `${eventPage}?bayaran=batal&tiket=${order.ticket_code}#buy`,
      success_callback: `${SUPABASE_URL}/functions/v1/event-callback`,
      send_receipt: true,
    };
    let purchase: { id?: string; checkout_url?: string } = {};
    let chipRaw = "";
    try {
      const res = await fetch(`${CHIP_BASE}/purchases/`, {
        method: "POST",
        headers: { Authorization: `Bearer ${CHIP_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      chipRaw = await res.text();
      if (res.ok) purchase = JSON.parse(chipRaw);
    } catch (err) {
      chipRaw = String(err);
    }
    if (!purchase.id || !purchase.checkout_url) {
      console.error("CHIP create purchase failed", eventId, chipRaw.slice(0, 300));
      await service.rpc("event_mark_failed", { p_order: order.id });
      return json(req, 502, { error: "Could not start the payment. Please try again in a few minutes." });
    }
    const { error: chipSave } = await service.from("event_orders").update({ bill_code: purchase.id, provider: "chip" }).eq("id", order.id);
    if (chipSave) {
      console.error("Could not save CHIP purchase", chipSave.message);
      return json(req, 500, { error: "Could not start the payment. Please try again." });
    }
    // Open on FPX online banking (most buyers are on a phone; DuitNow QR stays available as a tab).
    const checkout = purchase.checkout_url.includes("?") ? `${purchase.checkout_url}&active=fpx` : `${purchase.checkout_url}?active=fpx`;
    return json(req, 200, { url: checkout, ticket: order.ticket_code });
  }

  if (useBillplz) {
    const bp = new URLSearchParams({
      collection_id: BP_COLLECTION,
      email: order.email,
      name: String(order.full_name).slice(0, 255),
      amount: String(order.amount_cents), // in sen
      description: `${event.title} · ${what}`.slice(0, 200),
      callback_url: `${SUPABASE_URL}/functions/v1/event-callback`,
      redirect_url: ticketUrl,
      reference_1_label: "Order",
      reference_1: order.id,
      reference_2_label: "Event",
      reference_2: String(event.title).slice(0, 120),
      deliver: "false",
    });
    const mobile = bpMobile(order.phone);
    if (mobile) bp.set("mobile", mobile);
    let bill: { id?: string; url?: string } = {};
    let bpRaw = "";
    try {
      const res = await fetch(`${BP_BASE}/api/v3/bills`, { method: "POST", headers: { Authorization: bpAuth() }, body: bp });
      bpRaw = await res.text();
      if (res.ok) bill = JSON.parse(bpRaw);
    } catch (err) {
      bpRaw = String(err);
    }
    if (!bill.id || !bill.url) {
      console.error("Billplz create bill failed", eventId, bpRaw.slice(0, 300));
      await service.rpc("event_mark_failed", { p_order: order.id });
      return json(req, 502, { error: "Could not start the payment. Please try again in a few minutes." });
    }
    const { error: bpSave } = await service.from("event_orders").update({ bill_code: bill.id, provider: "billplz" }).eq("id", order.id);
    if (bpSave) {
      console.error("Could not save Billplz bill", bpSave.message);
      return json(req, 500, { error: "Could not start the payment. Please try again." });
    }
    return json(req, 200, { url: bill.url, ticket: order.ticket_code });
  }

  const form = new URLSearchParams({
    userSecretKey: tpSecret,
    categoryCode: event.toyyibpay_category_code,
    billName: event.bill_name.slice(0, 30),
    billDescription: `${event.title} · ${what}`.slice(0, 100),
    billPriceSetting: "1",
    billPayorInfo: "1",
    billAmount: String(order.amount_cents),
    billReturnUrl: ticketUrl,
    billCallbackUrl: `${SUPABASE_URL}/functions/v1/event-callback`,
    billExternalReferenceNo: order.id,
    billTo: order.full_name,
    billEmail: order.email,
    billPhone: order.phone.replace(/\D/g, ""),
    billSplitPayment: "0",
    billSplitPaymentArgs: "",
    billPaymentChannel: event.payment_channel ?? "0",
    billContentEmail:
      `Terima kasih! Tiket dan kod QR anda: ${ticketUrl} . Tunjukkan kod QR ini di kaunter pada hari acara untuk ambil baju / pek anda. ` +
      `Thank you! Your ticket and QR code: ${ticketUrl}`,
    billChargeToCustomer: "",
    billExpiryDays: "1",
  });

  let billCode: string | undefined;
  let raw = "";
  try {
    const res = await fetch(`${TP_BASE}/index.php/api/createBill`, { method: "POST", body: form });
    raw = await res.text();
    const parsed = JSON.parse(raw);
    billCode = Array.isArray(parsed) ? parsed[0]?.BillCode : undefined;
  } catch {
    billCode = undefined;
  }
  if (!billCode) {
    console.error("ToyyibPay createBill failed", eventId, raw.slice(0, 300));
    await service.rpc("event_mark_failed", { p_order: order.id });
    return json(req, 502, { error: "Could not start the payment. Please try again in a few minutes." });
  }

  const { error: saveError } = await service.from("event_orders").update({ bill_code: billCode }).eq("id", order.id);
  if (saveError) {
    console.error("Could not save bill code", saveError.message);
    return json(req, 500, { error: "Could not start the payment. Please try again." });
  }
  return json(req, 200, { url: `${TP_BASE}/${billCode}`, ticket: order.ticket_code });
});
