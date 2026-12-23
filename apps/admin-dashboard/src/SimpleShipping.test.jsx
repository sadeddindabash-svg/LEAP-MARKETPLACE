// patch-simple-shipping: the Delivery Rules page tells overlapping weights and gaps of the same route
import { describe, it, expect } from "vitest";
import { deliveryRuleChecks } from "./App";

const g = (id) => ({ g1: "Arab", g2: "Gulf" }[id] || null);
describe("Delivery rules: overlaps and gaps by fee weight", () => {
  it("your rules after the change: China → Arab 0–1, 1–5; Saudi → Gulf 1–200", () => {
    const out = deliveryRuleChecks([
      { warehouseCountry: "China", destinationGroupId: "g1", minWeightKg: 0, maxWeightKg: 1 },
      { warehouseCountry: "China", destinationGroupId: "g1", minWeightKg: 1, maxWeightKg: 5 },
      { warehouseCountry: "Saudi Arabia", destinationGroupId: "g2", minWeightKg: 1, maxWeightKg: 200 },
    ], g).map((x) => x.text);
    expect(out).toContain("China → Arab: above 5 kg has no rule (the general price is used).");
    expect(out).toContain("Saudi Arabia → Gulf: under 1 kg has no rule (the general price is used).");
    expect(out.some((t) => /overlap/.test(t))).toBe(false);
  });
  it("an overlap says which rule wins; a gap says the general price", () => {
    const out = deliveryRuleChecks([
      { warehouseCountry: "China", destinationGroupId: "g1", minWeightKg: 0, maxWeightKg: 5 },
      { warehouseCountry: "China", destinationGroupId: "g1", minWeightKg: 3, maxWeightKg: 10 },
      { warehouseCountry: "China", destinationGroupId: "g1", minWeightKg: 20, maxWeightKg: null },
    ], g);
    expect(out.find((x) => x.tone === "r").text).toBe("China → Arab: rules 1 (0–5 kg) and 2 (3–10 kg) overlap; for 3–5 kg rule 1 wins.");
    expect(out.find((x) => x.tone === "y").text).toBe("China → Arab: no rule for 10–20 kg (the general price is used).");
  });
  it("different routes are checked apart; chosen countries make their own route", () => {
    const out = deliveryRuleChecks([
      { warehouseCountry: "China", destinationGroupId: "g1", minWeightKg: 0, maxWeightKg: null },
      { warehouseCountry: "China", destinationGroupId: null, destinationIsos: ["EG"], minWeightKg: 0, maxWeightKg: null },
    ], g, (iso) => ({ EG: "Egypt" }[iso]));
    expect(out).toEqual([]);
  });
});
