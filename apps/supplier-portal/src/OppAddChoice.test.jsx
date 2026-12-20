// patch-opp-add-choice: Opportunities "+ Add parts" asks how (one product, or many from a file); the file read carries the car
import React from "react";
import { it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LangContext } from "./langContext";

const m = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("./auth", async (orig) => ({ ...(await orig()), readImportFile: (...a) => m.read(...a), getStoredToken: () => "tok" }));
import SmartImport from "./SmartImport";
import OpportunitiesPage from "./OpportunitiesPage";

const lang = { lang: "en", t: {}, toggle() {}, setLang() {} };
const DATA = { mainBrands: ["GEELY"], unmatched: [], ownCategories: false, categories: [], weeklyEmail: true, bonusesWon: [], totals: { models: 1, none: 1, few: 0, cat: 0, hiring: 0, buyers: 3 },
  brands: [{ id: 2, name: "GEELY", models: [{ id: 21, name: "Azkarra", years: "2020", kind: "none", demand: { garage: 3, searches: 1, quotes: 0, emptySearches: 0 }, categories: [], missing: [], mine: 0, hiring: null }] }] };
beforeEach(() => { m.read.mockReset(); window.localStorage.clear(); });

it("+ Add parts opens the choice; each choice goes on with the car; Esc closes", async () => {
  globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => DATA }));
  const onAddParts = vi.fn();
  render(<LangContext.Provider value={lang}><OpportunitiesPage onAddParts={onAddParts} /></LangContext.Provider>);
  fireEvent.click(await screen.findByTestId("opp-add"));
  expect(screen.getByTestId("opp-add-choice")).toBeTruthy();
  expect(onAddParts).not.toHaveBeenCalled();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByTestId("opp-add-choice")).toBeNull();
  fireEvent.click(screen.getByTestId("opp-add"));
  fireEvent.click(screen.getByTestId("opp-add-file"));
  expect(onAddParts).toHaveBeenLastCalledWith({ brandId: 2, modelId: 21, categoryId: null, carText: "GEELY Azkarra", years: "2020", how: "file" });
  fireEvent.click(screen.getByTestId("opp-add"));
  fireEvent.click(screen.getByTestId("opp-add-one"));
  expect(onAddParts.mock.calls[1][0].how).toBe("one");
  expect(screen.queryByTestId("opp-add-choice")).toBeNull();
});

it("Add from a file shows the car tag, sends it with the file, and ✕ removes it", async () => {
  m.read.mockResolvedValue({ file: { file: "a.csv", products: 0, photos: 0, prices: 0, cars: [], noTable: true }, products: [], carGroups: [], problems: [] });
  const car = { text: "GEELY Azkarra", years: "2020", label: "GEELY Azkarra · 2020" };
  render(<LangContext.Provider value={lang}><SmartImport forCar={car} /></LangContext.Provider>);
  expect(screen.getByTestId("for-car").textContent).toMatch(/For this car: GEELY Azkarra · 2020/);
  fireEvent.change(screen.getByTestId("smart-file"), { target: { files: [new File(["x"], "a.csv")] } });
  await waitFor(() => expect(m.read).toHaveBeenCalledTimes(1));
  expect(m.read.mock.calls[0][3]).toEqual(car);
  await waitFor(() => expect(screen.getByTestId("for-car-remove").disabled).toBe(false));
  fireEvent.click(screen.getByTestId("for-car-remove"));
  expect(screen.queryByTestId("for-car")).toBeNull();
  fireEvent.change(screen.getByTestId("smart-file"), { target: { files: [new File(["y"], "b.csv")] } });
  await waitFor(() => expect(m.read).toHaveBeenCalledTimes(2));
  expect(m.read.mock.calls[1][3]).toBeNull();
});
