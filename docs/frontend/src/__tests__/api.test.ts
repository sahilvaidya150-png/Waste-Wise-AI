import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, requestJson, setCsrfToken } from "../services/api";
import { createStockPosting } from "../services/inventory";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("API client", () => {
  it("uses VITE_API_BASE_URL for requests", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:9000/");
    vi.resetModules();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: "healthy" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { getBackendHealth } = await import("../services/api");

    await getBackendHealth();

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:9000/health");
    expect(options.credentials).toBe("include");
    expect(new Headers(options.headers).get("Accept")).toBe("application/json");
  });

  it("surfaces FastAPI error details and HTTP status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: "Model artifact unavailable." }), { status: 503 }),
      ),
    );

    await expect(requestJson("/health")).rejects.toMatchObject({
      name: "ApiError",
      message: "Model artifact unavailable.",
      status: 503,
    });
  });

  it("handles successful no-content responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

    await expect(requestJson<void>("/api/v1/products/101", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("sends stock postings with their idempotency key", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ transaction: {}, batch: {}, quantity_after: "1.000" }), {
        status: 201,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await createStockPosting(
      {
        transaction_type: "sale",
        product_id: 101,
        batch_id: 21,
        quantity_delta: "-1.000",
      },
      "0fb6a9a7-49a3-4f7d-bb1d-272c11c36d64",
    );

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/inventory/postings");
    expect(options.method).toBe("POST");
    expect(new Headers(options.headers).get("Idempotency-Key")).toBe(
      "0fb6a9a7-49a3-4f7d-bb1d-272c11c36d64",
    );
    expect(options.body).toBe(
      JSON.stringify({
        transaction_type: "sale",
        product_id: 101,
        batch_id: 21,
        quantity_delta: "-1.000",
      }),
    );
  });

  it("adds the session CSRF token to private writes but not login", async () => {
    const fetchMock = vi.fn().mockImplementation(
      () => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })),
    );
    vi.stubGlobal("fetch", fetchMock);
    setCsrfToken("session-csrf-token");

    await requestJson("/api/v1/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    await requestJson("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });

    const [, privateOptions] = fetchMock.mock.calls[0] as [string, RequestInit];
    const [, loginOptions] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(new Headers(privateOptions.headers).get("X-CSRF-Token")).toBe(
      "session-csrf-token",
    );
    expect(new Headers(loginOptions.headers).has("X-CSRF-Token")).toBe(false);
    setCsrfToken(null);
  });

  it("reports invalid JSON and network failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => Promise.resolve(new Response("not json", { status: 200 }))),
    );
    await expect(requestJson("/health")).rejects.toBeInstanceOf(ApiError);
    await expect(requestJson("/health")).rejects.toThrow("invalid JSON");

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(requestJson("/health")).rejects.toThrow("Could not connect");
  });
});
