import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/capabilities/route";
import { authReachable, mapAuthError, resetAuthProbe } from "@/lib/authServer";

/**
 * `/api/capabilities` must report auth *availability*, not just configuration:
 * Supabase set but unreachable (blocked DNS, offline laptop, paused project)
 * has to read as `local`, so the login screen uses browser accounts instead
 * of dead-ending on a server that cannot answer.
 */

const SAVED_ENV: Record<string, string | undefined> = {
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
};

beforeEach(() => {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-test-key";
  delete process.env.SUPABASE_ANON_KEY;
  resetAuthProbe();
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const [key, value] of Object.entries(SAVED_ENV)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

async function caps() {
  const response = await GET();
  return (await response.json()) as { auth: string; storage: string };
}

describe("auth reachability", () => {
  it("reports local auth when Supabase cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const body = await caps();
    expect(body.auth).toBe("local");
    // Storage still says configured — it probes per request and falls back on
    // its own, with a notice; only auth availability changes here.
    expect(body.storage).toBe("supabase");
  });

  it("keeps supabase auth when the auth API answers at all", async () => {
    // Even a 404 proves the network path works.
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    expect((await caps()).auth).toBe("supabase");
  });

  it("does not touch the network when nothing is configured", async () => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await caps()).auth).toBe("local");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("retries a failed probe once, then caches the verdict", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", fetchMock);
    expect(await authReachable()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // Cached: the next page load does not pay for another probe.
    expect(await authReachable()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("caches a healthy verdict as well", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    expect(await authReachable()).toBe(true);
    expect(await authReachable()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("mapAuthError", () => {
  it("tells network failures apart from real auth errors", () => {
    expect(mapAuthError("TypeError: fetch failed")).toBe("auth.errNetwork");
    expect(mapAuthError("getaddrinfo ENOTFOUND example.supabase.co")).toBe("auth.errNetwork");
    expect(mapAuthError("Invalid login credentials")).toBe("auth.errCreds");
    expect(mapAuthError("User already registered")).toBe("auth.errTaken");
    expect(mapAuthError("Database error creating new user")).toBe("auth.errGeneric");
  });
});
