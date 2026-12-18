// patch-garage-optional-year: a garage car saved as just its brand and model
import { describe, expect, it } from "vitest";
import { fitVerdict } from "./fitVerdict";
import { searchHrefFor, vehicleKey, vehicleLabel } from "./garage";

const car = { generationId: null, year: null, modelId: "m1", brandId: "b1", brand: "BAIC", model: "EU5", versionId: null };

describe("a garage car without its year", () => {
  it("is never 'fits': a part for its model asks for the year; a part for another model is not listed", () => {
    expect(fitVerdict(car, { fitKeys: ["g1|2021"], fitModelIds: ["m1"] }, "en").kind).toBe("model_only");
    expect(fitVerdict(car, { fitKeys: ["g9|2021"], fitModelIds: ["m9"] }, "en").kind).toBe("not_listed");
    expect(fitVerdict(car, { fitKeys: ["g1|2021"] }, "en").kind).toBe("model_only");      // an older server without the models: no red mark
  });
  it("is named, keyed and searched by its model", () => {
    expect(vehicleLabel("en", car)).toBe("BAIC EU5");
    expect(vehicleKey(car)).toBe("model:m1");
    expect(searchHrefFor(car)).toBe("/search?brandId=b1&modelId=m1");
  });
  it("a car with its year is unchanged", () => {
    expect(fitVerdict({ generationId: "g1", year: 2021, modelId: "m1" }, { fitKeys: ["g1|2021"], fitModelIds: ["m1"] }, "en").kind).toBe("fits");
    expect(vehicleLabel("en", { ...car, year: 2021 })).toBe("BAIC EU5 · 2021");      // patch-model-only-fit: the type check
  });
});
