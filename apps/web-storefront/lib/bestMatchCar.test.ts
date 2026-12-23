// patch-best-match: the website's server adds the buyer's car ("Shopping for") to "Best match" lists only
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fetchProductsPaginated } from "./api";

describe("Best match: the buyer's car goes with the list request", () => {
  const seen: string[] = [];
  beforeEach(() => {
    seen.length = 0;
    vi.stubGlobal("window", undefined);
    (globalThis as unknown as { __leapServerCar?: () => Promise<string | null> }).__leapServerCar = async () => "gen_gac_gs3_2023~mod_gac_gs3~2024";
    vi.stubGlobal("fetch", vi.fn(async (u: string) => { seen.push(String(u)); return new Response("[]", { status: 200, headers: { "X-Total-Count": "0" } }); }));
  });
  afterEach(() => { vi.unstubAllGlobals(); delete (globalThis as unknown as { __leapServerCar?: unknown }).__leapServerCar; });
  it("Best match (no sort): the car is added", async () => {
    await fetchProductsPaginated({ search: "fog lamp" });
    const u = seen.find((x) => x.includes("/catalog/products?"))!;
    expect(u).toContain("myGenerationId=gen_gac_gs3_2023");
    expect(u).toContain("myModelId=mod_gac_gs3");
    expect(u).toContain("myYear=2024");
  });
  it("a chosen sort: no car", async () => {
    await fetchProductsPaginated({ search: "fog lamp", sort: "newest" });
    expect(seen.find((x) => x.includes("/catalog/products?"))).not.toContain("myGenerationId");
  });
});
