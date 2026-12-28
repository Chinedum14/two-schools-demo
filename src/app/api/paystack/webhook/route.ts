import { isGenuineWebhook } from "@/lib/paystack";
import { confirmWithPaystack } from "@/lib/settle";

// Paystack calls this when a charge succeeds, even if the parent closed the
// tab before coming back to /payments/callback. Set the URL in the Paystack
// dashboard: Settings > API Keys & Webhooks > Test Webhook URL.
export async function POST(request: Request) {
  // The signature covers the exact bytes Paystack sent, so check the raw
  // body before parsing it.
  const rawBody = Buffer.from(await request.arrayBuffer());
  if (!isGenuineWebhook(rawBody, request.headers.get("x-paystack-signature"))) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event: { event?: string; data?: { reference?: string } };
  try {
    event = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  if (event.event === "charge.success" && event.data?.reference) {
    try {
      const { outcome } = await confirmWithPaystack(event.data.reference);
      console.log(`webhook ${event.data.reference}: ${outcome}`);
    } catch (err) {
      console.error("webhook settle failed", err);
      // A non-2xx answer makes Paystack retry later.
      return new Response("Try again", { status: 500 });
    }
  }

  return new Response("OK", { status: 200 });
}
