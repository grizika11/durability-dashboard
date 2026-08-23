import { afterEach, describe, expect, it, vi } from "vitest";

const TEST_URL = "http://127.0.0.1:54321";
const TEST_ANON_KEY = "test-anon-key";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function loadSupabaseModule() {
  vi.stubEnv("VITE_SUPABASE_URL", TEST_URL);
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", TEST_ANON_KEY);
  return import("../supabase.js");
}

describe("Supabase configuration", () => {
  it("trims configured values before creating the client", async () => {
    const { resolveSupabaseConfig } = await loadSupabaseModule();

    expect(resolveSupabaseConfig({
      VITE_SUPABASE_URL: ` ${TEST_URL} `,
      VITE_SUPABASE_ANON_KEY: ` ${TEST_ANON_KEY} `,
    })).toEqual({ url: TEST_URL, anonKey: TEST_ANON_KEY });
  });

  it("rejects missing or whitespace-only required configuration", async () => {
    const { resolveSupabaseConfig } = await loadSupabaseModule();

    expect(() => resolveSupabaseConfig({
      VITE_SUPABASE_URL: "   ",
      VITE_SUPABASE_ANON_KEY: TEST_ANON_KEY,
    })).toThrow("Missing Supabase configuration");
    expect(() => resolveSupabaseConfig({
      VITE_SUPABASE_URL: TEST_URL,
      VITE_SUPABASE_ANON_KEY: "",
    })).toThrow("Missing Supabase configuration");
  });

  it("fails during startup instead of selecting an implicit Supabase project", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", " ");
    vi.stubEnv("VITE_SUPABASE_ANON_KEY", TEST_ANON_KEY);

    await expect(import("../supabase.js")).rejects.toThrow("Missing Supabase configuration");
  });
});
