// patch-import-example: Products › Add from a file shows an example sheet and a downloadable example file
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
vi.mock("./auth", async (orig) => ({ ...(await orig()), getStoredToken: () => "tok" }));
import SmartImport, { downloadExampleFile } from "./SmartImport";
import { LangContext } from "./langContext";

const show = (lang) => render(<LangContext.Provider value={{ lang, t: {} }}><SmartImport onSaved={() => {}} /></LangContext.Provider>);

describe("Add from a file: the example", () => {
  it("CRITICAL: the example sheet shows the 3 must-have columns in gold and the optional ones, with the download", () => {
    show("en");
    const ex = screen.getByTestId("import-example");
    const heads = [...ex.querySelectorAll("th")].map((h) => h.textContent);
    expect(heads.slice(1)).toEqual(["OE number", "Part name", "Car model", "Years", "Price", "Stock", "Photo"]);
    expect(ex.querySelectorAll("tbody tr")).toHaveLength(3);
    expect(ex.textContent).toContain("7105412CRVM200");
    expect(ex.textContent).toContain("Must have");
    expect(screen.getByTestId("import-example-download").textContent).toContain("Download example file (.xlsx)");
    expect(document.body.textContent).toContain("Also used if you have them:");
  });
  it("Chinese", () => {
    show("zh");
    expect(screen.getByTestId("import-example").textContent).toContain("必须有");
    expect(screen.getByTestId("import-example-download").textContent).toContain("下载示例文件");
  });
  it("the example file has the same columns and rows", async () => {
    const T = { legendMust: "Must have", minOe: "OE number", minName: "Part name", minCar: "Car model", optYears: "Years", optPrice: "Price", optStock: "Stock", exampleName: "x.xlsx", exRows: [["A1", "Lamp", "GAC GS3", "2023", 5, 1]] };
    let written = null;
    globalThis.URL.createObjectURL = vi.fn(() => "blob:x"); globalThis.URL.revokeObjectURL = vi.fn();
    const ExcelJS = (await import("exceljs")).default;
    const orig = ExcelJS.Workbook.prototype.addWorksheet;
    ExcelJS.Workbook.prototype.addWorksheet = function (...a) { const ws = orig.apply(this, a); written = ws; return ws; };
    await downloadExampleFile(T);
    ExcelJS.Workbook.prototype.addWorksheet = orig;
    expect(written.getRow(1).values.slice(1)).toEqual(["OE number", "Part name", "Car model", "Years", "Price", "Stock"]);
    expect(written.getRow(2).values.slice(1)).toEqual(["A1", "Lamp", "GAC GS3", "2023", 5, 1]);
  });
});
