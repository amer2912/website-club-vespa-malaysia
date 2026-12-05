// Supabase Edge Function: event-callback
// ToyyibPay calls this after an event ticket payment. The ticket page also
// calls it when the buyer comes back from the payment page (with the bill
// code), and whenever a still-unpaid ticket is opened later (with the secret
// ticket code), so a payment whose ToyyibPay notice never arrived is still
// picked up.
//
// The posted data is never trusted: the bill is checked again with ToyyibPay
// (getBillTransactions) and only a confirmed payment of the exact amount, for
// this order, marks the ticket paid. Deploy with JWT verification turned OFF.
//
// Orders paid through Billplz (event_orders.provider = 'billplz', SQL 024) are
// confirmed with the Billplz API instead: Billplz posts { id } here as its
// callback, and the ticket page sends the bill id from the Billplz redirect.
//
// Orders paid through CHIP (provider = 'chip', SQL 025) are confirmed with
// GET /purchases/{id}/ on the CHIP API: CHIP posts the purchase (JSON, with
// its id) to this URL as the success callback, and the ticket page sends the
// ticket code (CHIP's redirect adds no purchase id).
//
// Secrets: TOYYIBPAY_BASE_URL (same as event-checkout); BILLPLZ_API_KEY and
// BILLPLZ_BASE_URL for Billplz orders; CHIP_SECRET_KEY (and optional
// CHIP_BASE_URL) for CHIP orders.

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
const BP_KEY = Deno.env.get("BILLPLZ_API_KEY") ?? "";
const BP_BASE = (Deno.env.get("BILLPLZ_BASE_URL") ?? "").replace(/\/+$/, "").replace(/\/api$/, "");
const CHIP_KEY = Deno.env.get("CHIP_SECRET_KEY") ?? "";
const CHIP_BASE = (Deno.env.get("CHIP_BASE_URL") ?? "https://gate.chip-in.asia/api/v1").replace(/\/+$/, "");
type ChipPurchase = { id?: string; status?: string; reference?: string; payment?: { amount?: number } | null; purchase?: { total?: number } };
type BillplzBill = { id?: string; paid?: boolean; state?: string; paid_amount?: number; amount?: number; reference_1?: string };

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function reply(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

type ToyyibTransaction = {
  billpaymentStatus?: string | number; // "1" success, "2" pending, "3" failed
  billpaymentAmount?: string;
  billpaymentInvoiceNo?: string;
  billExternalReferenceNo?: string;
};

type CallbackInput = { billCode: string | null; ticketCode: string | null };

async function readInput(req: Request): Promise<CallbackInput> {
  const type = req.headers.get("Content-Type") ?? "";
  try {
    if (type.includes("application/json")) {
      const body = await req.json();
      return { billCode: body?.billcode ?? body?.billCode ?? body?.id ?? null, ticketCode: body?.code ?? null };
    }
    // ToyyibPay posts billcode; Billplz posts id.
    const form = await req.formData();
    return { billCode: (form.get("billcode") ?? form.get("billCode") ?? form.get("id"))?.toString() ?? null, ticketCode: form.get("code")?.toString() ?? null };
  } catch {
    return { billCode: null, ticketCode: null };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });

  const input = await readInput(req);
  const givenBill = input.billCode?.trim() ?? "";
  const ticketCode = input.ticketCode?.trim().toLowerCase() ?? "";
  const byBill = /^[A-Za-z0-9_-]{4,40}$/.test(givenBill);
  const byTicket = !byBill && /^[0-9a-f]{32}$/.test(ticketCode);
  if (!byBill && !byTicket) return reply(400, { error: "Missing bill code" });
  if (!SERVICE_KEY) return reply(500, { error: "Server keys are not configured." });

  const service = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const lookup = service.from("event_orders").select("id, amount_cents, status, bill_code, provider");
  const { data: order, error: findError } = await (byBill ? lookup.eq("bill_code", givenBill) : lookup.eq("ticket_code", ticketCode)).maybeSingle();
  if (findError) return reply(500, { error: "Lookup failed" });
  if (!order) return reply(404, { error: "Unknown bill" });
  if (order.status === "paid") return reply(200, { status: "paid" });
  const billCode: string = order.bill_code ?? "";
  if (!billCode) return reply(200, { status: order.status }); // payment page was never opened

  if (order.provider === "chip") {
    if (!CHIP_KEY) return reply(500, { error: "CHIP is not set up." });
    let p: ChipPurchase = {};
    try {
      const res = await fetch(`${CHIP_BASE}/purchases/${encodeURIComponent(billCode)}/`, {
        headers: { Authorization: `Bearer ${CHIP_KEY}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      p = await res.json();
    } catch (err) {
      console.error("CHIP get purchase failed", billCode, String(err));
      return reply(502, { error: "Could not confirm with CHIP" });
    }
    if (["paid", "cleared", "settled"].includes(p.status ?? "")) {
      if (p.reference && p.reference !== order.id) {
        console.error("Reference mismatch", billCode);
        return reply(409, { error: "Reference mismatch" });
      }
      const { error } = await service.rpc("event_mark_paid", {
        p_order: order.id,
        p_provider_ref: `chip:${billCode}`,
        p_amount_cents: Number(p.payment?.amount ?? p.purchase?.total ?? 0),
      });
      if (error) {
        console.error("event_mark_paid failed", error.message);
        return reply(500, { error: "Could not confirm the ticket" });
      }
      return reply(200, { status: "paid" });
    }
    if (["cancelled", "expired"].includes(p.status ?? "")) {
      await service.rpc("event_mark_failed", { p_order: order.id });
      return reply(200, { status: "failed" });
    }
    return reply(200, { status: "pending" });
  }

  if (order.provider === "billplz") {
    if (!BP_KEY || !BP_BASE) return reply(500, { error: "Billplz is not set up." });
    let bill: BillplzBill = {};
    try {
      const res = await fetch(`${BP_BASE}/api/v3/bills/${encodeURIComponent(billCode)}`, {
        headers: { Authorization: "Basic " + btoa(`${BP_KEY}:`) },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      bill = await res.json();
    } catch (err) {
      console.error("Billplz get bill failed", billCode, String(err));
      return reply(502, { error: "Could not confirm with Billplz" });
    }
    if (bill.paid === true && bill.state === "paid") {
      if (bill.reference_1 && bill.reference_1 !== order.id) {
        console.error("Reference mismatch", billCode);
        return reply(409, { error: "Reference mismatch" });
      }
      const { error } = await service.rpc("event_mark_paid", {
        p_order: order.id,
        p_provider_ref: `billplz:${billCode}`,
        p_amount_cents: Number(bill.paid_amount ?? bill.amount ?? 0),
      });
      if (error) {
        console.error("event_mark_paid failed", error.message);
        return reply(500, { error: "Could not confirm the ticket" });
      }
      return reply(200, { status: "paid" });
    }
    if (bill.state === "deleted") {
      await service.rpc("event_mark_failed", { p_order: order.id });
      return reply(200, { status: "failed" });
    }
    return reply(200, { status: "pending" });
  }

  let transactions: ToyyibTransaction[] = [];
  try {
    const res = await fetch(`${TP_BASE}/index.php/api/getBillTransactions`, {
      method: "POST",
      body: new URLSearchParams({ billCode }),
    });
    const parsed = await res.json();
    transactions = Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("getBillTransactions failed", String(err));
    return reply(502, { error: "Could not confirm with ToyyibPay" });
  }

  const paid = transactions.find((t) => String(t.billpaymentStatus) === "1");
  if (paid) {
    if (paid.billExternalReferenceNo && paid.billExternalReferenceNo !== order.id) {
      console.error("Reference mismatch", billCode);
      return reply(409, { error: "Reference mismatch" });
    }
    const amountCents = Math.round(parseFloat(paid.billpaymentAmount ?? "0") * 100);
    const { error } = await service.rpc("event_mark_paid", {
      p_order: order.id,
      p_provider_ref: paid.billpaymentInvoiceNo ?? billCode,
      p_amount_cents: amountCents,
    });
    if (error) {
      console.error("event_mark_paid failed", error.message);
      return reply(500, { error: "Could not confirm the ticket" });
    }
    return reply(200, { status: "paid" });
  }

  if (transactions.length > 0 && transactions.every((t) => String(t.billpaymentStatus) === "3")) {
    await service.rpc("event_mark_failed", { p_order: order.id });
    return reply(200, { status: "failed" });
  }
  return reply(200, { status: "pending" });
});
