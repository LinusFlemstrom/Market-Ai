import type { z } from "zod";
import type { AnalyzeMarketRequest, SalesRequest } from "@contracts/api";
import * as schemas from "./schemas";

const BASE = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

export class ApiFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly requestId: string | null = null,
  ) {
    super(message);
  }
}

async function call<T>(schema: z.ZodType<T>, path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/api/v1${path}`, init);
  } catch (cause) {
    if (init?.signal?.aborted) throw cause;
    throw new ApiFailure("offline", "The TAGR server does not answer. Check that it is running, then try again.");
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = schemas.apiError.safeParse(body);
    if (parsed.success) {
      const { code, message, request_id } = parsed.data.error;
      throw new ApiFailure(code, message, request_id);
    }
    throw new ApiFailure("http_error", "The server answered with an error. Try again.");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    console.error("Unexpected API answer", path, parsed.error);
    throw new ApiFailure("contract_mismatch", "The server sent data this page does not understand.");
  }
  return parsed.data;
}

export interface SearchInput {
  query: string;
  image: File | null;
  brand: string;
  category: string;
  size: string;
  minPrice: string;
  maxPrice: string;
  currency: string;
}

export const api = {
  health: (signal?: AbortSignal) => call(schemas.healthResponse, "/health", { signal }),

  /** One to three photos. With `productId` they are added to that earlier scan. */
  identify(photos: Blob[], productId?: string, signal?: AbortSignal) {
    const form = new FormData();
    for (const photo of photos) form.append("image", photo, "photo");
    if (productId) form.append("product_id", productId);
    return call(schemas.identifyResponse, "/identify", { method: "POST", body: form, signal });
  },

  product: (id: string, signal?: AbortSignal) =>
    call(schemas.productResponse, `/products/${encodeURIComponent(id)}`, { signal }),

  market: (id: string, signal?: AbortSignal) =>
    call(schemas.marketResponse, `/market/${encodeURIComponent(id)}`, { signal }),

  analyze: (body: AnalyzeMarketRequest) =>
    call(schemas.marketResponse, "/market/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  sales: (body: SalesRequest, signal?: AbortSignal) =>
    call(schemas.salesResponse, "/market/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    }),

  search(input: SearchInput, signal?: AbortSignal) {
    const form = new FormData();
    const fields = {
      query: input.query,
      currency: input.currency,
      brand: input.brand,
      category: input.category,
      size: input.size,
      min_price: input.minPrice,
      max_price: input.maxPrice,
    };
    for (const [name, value] of Object.entries(fields)) if (value.trim()) form.append(name, value.trim());
    if (input.image) form.append("image", input.image);
    return call(schemas.searchResponse, "/search", { method: "POST", body: form, signal });
  },

  imageUrl: (path: string | null) => path ? `${BASE}${path}` : null,
  scanPhotoUrl: (id: string) => `${BASE}/api/v1/products/${encodeURIComponent(id)}/image`,
};

export function messageOf(error: unknown): string {
  return error instanceof ApiFailure ? error.message : "Something went wrong. Try again.";
}
