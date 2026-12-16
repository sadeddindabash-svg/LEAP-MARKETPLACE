// patch-smart-import: Products › Add from a file
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { LangContext } from "./langContext";

const m = vi.hoisted(() => ({ read: vi.fn(), cars: vi.fn(), bulk: vi.fn() }));
vi.mock("./auth", async (orig) => ({ ...(await orig()), readImportFile: (...a) => m.read(...a), sendMissingCars: (...a) => m.cars(...a), bulkImportProducts: (...a) => m.bulk(...a), getStoredToken: () => "tok" }));
import SmartImport from "./SmartImport";

const prod = (over) => ({ key: Math.random().toString(36), file: "23款_X70.pdf", row: 2, oe: "F01-2804530NF", rawOe: "F01-2804530NF", oeFixed: false, nameZh: "后杠支架 左", nameEn: "", note: "",
  car: { ok: true, brand: "Jetour", model: "X70", years: "2023", label: "Jetour X70 · 2023", allYears: false }, price: null, stock: null, category: "bumpers", part: "Bumper Bracket", position: "Left", photos: ["/uploads/a.webp"], inShop: false, missing: [], ...over });
const fileResult = (products) => ({ file: { file: "23款_X70.pdf", products: products.length, photos: products.length, prices: products.filter((p) => p.price).length, cars: [{ label: "Jetour X70 · 2023", count: 2, ok: true }] }, products, problems: [] });
const show = () => render(<LangContext.Provider value={{ lang: "en" }}><SmartImport /></LangContext.Provider>);
const drop = (names) => fireEvent.change(screen.getByTestId("smart-file"), { target: { files: names.map((n) => new File(["x"], n)) } });
beforeEach(() => { m.read.mockReset(); m.cars.mockReset(); m.bulk.mockReset(); });

describe("Add from a file", () => {
  it("reads each file, shows what was found and the products", async () => {
    m.read.mockResolvedValueOnce(fileResult([prod({}), prod({ oe: "F01-2804540NF", nameZh: "后杠支架 右", price: 80 })]));
    show(); drop(["23款_X70.pdf", "notes.docx"]);
    await screen.findByText("Review the products · 2");
    expect(m.read).toHaveBeenCalledTimes(1);      // a .docx is not sent
    expect(within(screen.getByTestId("smart-files")).getByText(/2 products/)).toBeTruthy();
    expect(screen.getAllByTestId("smart-row").length).toBe(2);
    expect(screen.getByTestId("smart-filter-needPrice").textContent).toMatch(/Needs a price 1/);
  });
  it("sets one price for the ticked rows and saves with both kinds: priced and draft", async () => {
    m.read.mockResolvedValueOnce(fileResult([prod({}), prod({ oe: "F01-2804540NF", nameZh: "后杠支架 右" }), prod({ oe: "1081421ECC", nameZh: "左前门", nameEn: "Front Door(L)", car: { ok: false, reason: "not_in_list", text: "TESLA MODEL 3" } })]));
    m.bulk.mockResolvedValue({ results: [{ index: 0, success: true, status: "translating" }, { index: 1, success: true, status: "draft", missing: ["price"] }] });
    show(); drop(["a.pdf"]);
    await screen.findByText("Review the products · 3");
    fireEvent.click(screen.getAllByRole("checkbox")[0]);
    fireEvent.change(screen.getByLabelText("Price (each)"), { target: { value: "55" } });
    fireEvent.click(screen.getByTestId("smart-apply-price"));
    expect(screen.getByLabelText("Price F01-2804530NF").value).toBe("55");
    expect(screen.getByText(/2 products will be saved \(1 without a price as drafts\)/)).toBeTruthy();
    expect(screen.getByText(/1 products are for cars not in Leap's list/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("smart-save"));
    await screen.findByTestId("smart-result");
    const sent = m.bulk.mock.calls[0][1];
    expect(sent.fromFile).toBe(true);
    expect(sent.items.length).toBe(2);
    expect(sent.items[0]).toMatchObject({ oemNumber: "F01-2804530NF", price: 55, car: { brand: "Jetour", model: "X70", years: "2023" }, images: ["/uploads/a.webp"] });
    expect(sent.items[1].price).toBeUndefined();
    expect(screen.getByTestId("smart-result").textContent).toMatch(/Sent to Leap for review: 1.*Kept as drafts.*: 1/);
  });
  it("cars not in Leap's list: Leap can be told", async () => {
    m.read.mockResolvedValueOnce(fileResult([prod({ car: { ok: false, reason: "not_in_list", text: "TESLA MODEL 3" } }), prod({ oe: "X2", car: { ok: false, reason: "not_in_list", text: "TESLA MODEL 3" } })]));
    m.cars.mockResolvedValue({ sent: 1 });
    show(); drop(["t.xlsx"]);
    fireEvent.click(await screen.findByTestId("smart-tell"));
    await screen.findByText(/Leap has been told/);
    expect(m.cars.mock.calls[0][1]).toEqual([{ text: "TESLA MODEL 3", count: 2 }]);
    expect(screen.getByTestId("smart-save").disabled).toBe(true);
  });
  it("the same product twice in the files is saved once", async () => {
    m.read.mockResolvedValueOnce(fileResult([prod({ price: 10 })])).mockResolvedValueOnce(fileResult([prod({ price: 10 })]));
    m.bulk.mockResolvedValue({ results: [{ index: 0, success: true, status: "translating" }] });
    show(); drop(["a.pdf", "b.pdf"]);
    await waitFor(() => expect(screen.getAllByTestId("smart-row").length).toBe(2));
    expect(screen.getByTestId("smart-filter-dup").textContent).toMatch(/Twice in the files 1/);
    fireEvent.click(screen.getByTestId("smart-save"));
    await screen.findByTestId("smart-result");
    expect(m.bulk.mock.calls[0][1].items.length).toBe(1);
  });
  it("a file that can't be read says why", async () => {
    m.read.mockRejectedValueOnce(new Error("This file type cannot be read"));
    show(); drop(["x.pdf"]);
    expect(await screen.findByText(/Could not read: This file type cannot be read/)).toBeTruthy();
  });
});
