// patch-model-only-fit: a part whose seller gave no years shows the brand, the model and the part number: no versions, no years
import { describe, expect, it } from "vitest";
import { titleTokens } from "@/components/ProductTitle";
import { nameBandParts } from "@/components/ProductNameBand";
import { fitChipText } from "@/lib/fitGroups";

const title = { name: "Charging port cover", partNumber: "S30-5000430", allCars: false, brand: "NETA", model: "U", modelOnly: true, allVersions: false, versions: [], versionCount: 0, yearFrom: null, yearTo: null, moreCars: 0 };

describe("a part listed for the model only", () => {
  it("the card title: name · NETA U · part number", () => {
    const s = titleTokens(title, "x", "en").map((t) => t.s).join(" ");
    expect(s).toBe("Charging port cover · NETA U · S30-5000430");
  });
  it("the name band: NETA U, no 'All versions', no years", () => {
    const p = nameBandParts(title, "x", "en");
    expect(p.car).toBe("NETA U"); expect(p.years).toBeNull();
  });
  it("the chip: FITS NETA U (no years)", () => {
    const chip = fitChipText("en", { brand: null, model: null, year: null, fitGroups: [{ brand: "NETA", model: "U", ranges: [], vehicleCount: 0 }], fitGroupCount: 1 } as never);
    expect(chip).toMatch(/NETA U$/);
  });
  it("a part with years is unchanged", () => {
    const p = nameBandParts({ ...title, modelOnly: false, allVersions: true, yearFrom: 2020, yearTo: 2024 }, "x", "en");
    expect(p.car).toBe("NETA U · All versions"); expect(p.years).toBe("(2020–2024)");
  });
});
