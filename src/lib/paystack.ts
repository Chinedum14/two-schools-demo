import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// A small Paystack client. The secret key never leaves the server.
// API reference: https://paystack.com/docs/api/transaction/

const BASE_URL = "https://api.paystack.co";

export class PaystackError extends Error {
  constructor(
    message: string,
    readonly httpStatus: number,
  ) {
    super(message);
    this.name = "PaystackError";
  }
}

function secretKey(): string {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not set");
  return key;
}

export function isTestMode(): boolean {
  return secretKey().startsWith("sk_test_");
}

type Envelope<T> = { status: boolean; message: string; data: T };

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !body?.status) {
    throw new PaystackError(
      body?.message ?? `Paystack answered HTTP ${res.status}`,
      res.status,
    );
  }
  return body.data;
}

export type InitializedTransaction = {
  authorization_url: string;
  access_code: string;
  reference: string;
};

export function initializeTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
}): Promise<InitializedTransaction> {
  return call<InitializedTransaction>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo, // Paystack takes the smallest unit: kobo
      currency: "NGN",
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: JSON.stringify({
        ...input.metadata,
        cancel_action: input.cancelUrl,
      }),
    }),
  });
}

export type VerifiedTransaction = {
  id: number;
  status: "success" | "failed" | "abandoned" | "ongoing" | "pending" | "reversed";
  reference: string;
  amount: number;
  currency: string;
  channel: string;
  paid_at: string | null;
  gateway_response: string;
};

export function verifyTransaction(reference: string): Promise<VerifiedTransaction> {
  return call<VerifiedTransaction>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  );
}

// Paystack signs each webhook with HMAC-SHA512 of the raw request body,
// keyed with your secret key, in the x-paystack-signature header.
export function isGenuineWebhook(rawBody: Buffer, signature: string | null): boolean {
  if (!signature) return false;
  const expected = createHmac("sha512", secretKey()).update(rawBody).digest();
  const given = Buffer.from(signature, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
