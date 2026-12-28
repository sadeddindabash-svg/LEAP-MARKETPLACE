// patch-side-live: fill this part from its other side that is already live
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SideTwinBox } from "./ModerationExtras";

afterEach(() => { vi.unstubAllGlobals(); });
const ok = (d) => ({ ok: true, status: 200, json: async () => d });
const live = { id: "pR", nameZh: "车门饰条后 电镀 R", oemNumber: "5006600XST01A", nameEn: "Rear Right Door Lower Chrome Molding (Passenger-Side Strip)",
  nameAr: "نيكل باب خلفي يمين جهة الراكب", descriptionEn: "Chrome molding for the rear right door.", descriptionAr: "يُلصق على الباب الخلفي الأيمن." };
const texts = { nameEn: "Chrome Plating Behind the Door Trim, Left", nameAr: "الطلاء، يسار", descriptionEn: "mine en", descriptionAr: "mine ar" };

describe("Admin: use the live other side's names", () => {
  it("CRITICAL: fills the four fields with the sides swapped, and Put mine back undoes it", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(ok({ kind: "LR", side: "Left", otherSide: "Right", twins: [], live: [live] }))));
    const fill = vi.fn();
    render(<SideTwinBox m={{ id: "pL" }} texts={texts} onFill={fill} />);
    await waitFor(() => expect(screen.getByTestId("side-live").textContent).toContain("The Right side is already live: use its names?"));
    expect([...screen.getByTestId("side-live-compare").querySelectorAll("mark")].map((x) => x.textContent)).toEqual(["Left", "Driver-Side", "left", "يسار", "جهة السائق", "أيسر"]);
    fireEvent.click(screen.getByTestId("side-live-use"));
    expect(fill).toHaveBeenLastCalledWith({ nameEn: "Rear Left Door Lower Chrome Molding (Driver-Side Strip)", nameAr: "نيكل باب خلفي يسار جهة السائق",
      descriptionEn: "Chrome molding for the rear left door.", descriptionAr: "يُلصق على الباب الخلفي الأيسر." });
    expect(screen.getByTestId("side-live").textContent).toContain("✓ Filled in from the Right side");
    fireEvent.click(screen.getByTestId("side-live-undo"));
    expect(fill).toHaveBeenLastCalledWith(texts);
    expect(screen.queryByTestId("side-twin")).toBeNull();
  });
});
