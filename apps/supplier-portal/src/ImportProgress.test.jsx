// patch-import-progress: Products › Add from a file shows a percentage donut while files are sent and read
import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { LangContext } from "./langContext";

const m = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("./auth", async (orig) => ({ ...(await orig()), readImportFile: (...a) => m.read(...a), getStoredToken: () => "tok" }));
import SmartImport from "./SmartImport";

const result = { file: { file: "a.pdf", products: 0, photos: 0, prices: 0, cars: [] }, products: [], problems: [] };
const show = () => render(<LangContext.Provider value={{ lang: "en" }}><SmartImport /></LangContext.Provider>);

describe("Add from a file: progress donut", () => {
  it("replaces the drop box while two files are sent and read, then comes back", async () => {
    const waits = [];
    m.read.mockImplementation((tok, file, onProgress) => new Promise((resolve) => waits.push({ resolve, onProgress, file })));
    show();
    expect(screen.getByText("Drop your catalogue here, or choose files")).toBeTruthy();
    fireEvent.change(screen.getByTestId("smart-file"), { target: { files: [new File(["x"], "a.pdf"), new File(["y"], "b.xlsx")] } });
    await waitFor(() => expect(waits.length).toBe(1));
    expect(screen.queryByText("Drop your catalogue here, or choose files")).toBeNull();
    const bar = () => screen.getByTestId("smart-progress");
    expect(bar().getAttribute("aria-valuenow")).toBe("0");
    expect(screen.getByText("file 1 of 2")).toBeTruthy();
    expect(screen.getByText("Sending the file…")).toBeTruthy();
    act(() => waits[0].onProgress({ phase: "send", fraction: 0.5 }));
    expect(bar().getAttribute("aria-valuenow")).toBe("10");      // half of 40% of the first half
    act(() => waits[0].onProgress({ phase: "read" }));
    expect(screen.getByText("Leap is reading it…")).toBeTruthy();
    expect(Number(bar().getAttribute("aria-valuenow"))).toBeGreaterThanOrEqual(20);
    await act(async () => { waits[0].resolve(result); });
    await waitFor(() => expect(waits.length).toBe(2));
    expect(screen.getByText("file 2 of 2")).toBeTruthy();
    expect(Number(bar().getAttribute("aria-valuenow"))).toBeGreaterThanOrEqual(50);
    await act(async () => { waits[1].resolve(result); });
    await screen.findByText("Done ✓");
    expect(bar().getAttribute("aria-valuenow")).toBe("100");
    await waitFor(() => expect(screen.getByText("Drop your catalogue here, or choose files")).toBeTruthy(), { timeout: 2500 });
  });
  it("never says 100% while Leap is still reading", async () => {
    let hold;
    m.read.mockImplementation((tok, file, onProgress) => { onProgress({ phase: "read" }); return new Promise((r) => { hold = r; }); });
    show();
    fireEvent.change(screen.getByTestId("smart-file"), { target: { files: [new File(["x"], "a.csv")] } });
    await new Promise((r) => setTimeout(r, 1500));      // longer than the estimate for a small CSV
    expect(Number(screen.getByTestId("smart-progress").getAttribute("aria-valuenow"))).toBeLessThanOrEqual(97);
    await act(async () => { hold(result); });
  });
});
