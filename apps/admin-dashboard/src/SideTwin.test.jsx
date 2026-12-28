// patch-side-twin: copy the names to the other side waiting in Moderation
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SideTwinBox, ModerationTags } from "./ModerationExtras";
import { swapSides, isTwin } from "./sideSwap";

afterEach(() => { vi.unstubAllGlobals(); try { localStorage.clear(); } catch { /* none */ } });
const ok = (d, status = 200) => ({ ok: status < 300, status, json: async () => d });
const m = { id: "pL" };
const texts = { nameEn: "Front Left Fog Light Trim", nameAr: "زينة كشاف ضباب أمامي يسار", descriptionEn: "Fits the driver-side fog lamp.", descriptionAr: "تركب جهة السائق." };
const twin = { id: "pR", nameZh: "雾灯框亮条 R", oemNumber: "2803248XST01A", nameEn: "Fog Light Trim Strip, Right", nameAr: "شريط", descriptionEn: null, descriptionAr: null, written: false, missing: [] };
function api(calls, { twins = [twin], copyStatus = 200 } = {}) {
  return vi.fn((u, o = {}) => {
    calls.push([o.method || "GET", u, o.body]);
    if (u.includes("/side-twin")) return Promise.resolve(ok({ kind: "LR", side: "Left", otherSide: "Right", twins }));
    if (u.includes("/copy-to-twin")) {
      if (copyStatus === 409 && !JSON.parse(o.body).overwrite) return Promise.resolve(ok({ error: "An admin already wrote the names of the other side. Replace them?", code: "twin_written" }, 409));
      return Promise.resolve(ok({ ok: true, twinId: "pR", nameEn: "Front Right Fog Light Trim", nameAr: "زينة كشاف ضباب أمامي يمين", textVersion: "v1", textsCopied: { fromId: "pL", side: "Left" }, missing: [] }));
    }
    return Promise.resolve(ok({}));
  });
}

describe("sideSwap", () => {
  it("swaps only the side words, in English and Arabic", () => {
    expect(swapSides("Front Left Fog Light, driver-side. Leftover", "LR").text).toBe("Front Right Fog Light, passenger-side. Leftover");
    expect(swapSides("كشاف ضباب أمامي يسار الأيسر جهة السائق", "LR").text).toBe("كشاف ضباب أمامي يمين الأيمن جهة الراكب");
    expect(swapSides("Front bumper الأمامي", "FR").text).toBe("Rear bumper الخلفي");
  });
  it("finds the other side by the Chinese name", () => {
    expect(isTwin("雾灯框亮条（高光黑） L", "雾灯框亮条（高光黑） R")).toBe(true);
    expect(isTwin("左前翼子板内衬", "右前翼子板内衬")).toBe(true);
    expect(isTwin("大灯 LED L", "大灯（卤素） R")).toBe(false);
    expect(isTwin("尾灯平灯 L", "尾灯平灯 L")).toBe(false);
  });
});

describe("Admin: copy the names to the other side", () => {
  it("CRITICAL: shows the twin with the swapped words marked, copies, and offers Approve both", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls));
    const copied = vi.fn(); const both = vi.fn();
    render(<SideTwinBox m={m} texts={texts} onCopied={copied} onApproveBoth={both} />);
    await waitFor(() => expect(screen.getByTestId("side-twin").textContent).toContain("The Right side is also waiting in Moderation"));
    const cmp = screen.getByTestId("side-twin-compare");
    expect(cmp.textContent).toContain("Front Right Fog Light Trim");
    expect([...cmp.querySelectorAll("mark")].map((x) => x.textContent)).toEqual(["Right", "passenger-side", "يمين", "جهة الراكب"]);
    fireEvent.click(screen.getByTestId("side-twin-copy"));
    await waitFor(() => expect(copied).toHaveBeenCalledWith("pR", expect.objectContaining({ nameEn: "Front Right Fog Light Trim" })));
    const post = calls.find((c) => c[0] === "POST");
    expect(JSON.parse(post[2])).toMatchObject({ twinId: "pR", nameEn: texts.nameEn, overwrite: false });
    expect(screen.getByTestId("side-twin").textContent).toContain("✓ Right side filled in");
    fireEvent.click(screen.getByTestId("side-twin-approve-both"));
    expect(both).toHaveBeenCalledWith("pR", expect.objectContaining({ textVersion: "v1" }));
  });

  it("an admin-written twin asks before replacing", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls, { copyStatus: 409 }));
    render(<SideTwinBox m={m} texts={texts} onCopied={() => {}} />);
    await waitFor(() => screen.getByTestId("side-twin-copy"));
    fireEvent.click(screen.getByTestId("side-twin-copy"));
    await waitFor(() => screen.getByRole("button", { name: "Replace" }));
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    await waitFor(() => expect(screen.getByTestId("side-twin").textContent).toContain("filled in"));
    expect(JSON.parse(calls.filter((c) => c[0] === "POST")[1][2]).overwrite).toBe(true);
  });

  it("the auto option copies on approval when there is one twin; off when unticked", async () => {
    const calls = []; vi.stubGlobal("fetch", api(calls));
    const ref = { current: null };
    render(<SideTwinBox m={m} texts={texts} autoRef={ref} onCopied={() => {}} />);
    await waitFor(() => screen.getByTestId("side-twin-copy"));
    fireEvent.click(screen.getByTestId("side-twin-auto"));      // untick
    expect(await ref.current.run()).toBeNull();
    fireEvent.click(screen.getByTestId("side-twin-auto"));      // tick again
    const d = await ref.current.run();
    expect(d.nameEn).toBe("Front Right Fog Light Trim");
  });

  it("no twin: nothing shows; the list shows the copied tag", async () => {
    vi.stubGlobal("fetch", api([], { twins: [] }));
    const { container } = render(<SideTwinBox m={m} texts={texts} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.textContent).toBe("");
    render(<ModerationTags m={{ textsCopied: { side: "Left" } }} />);
    expect(screen.getByTestId("texts-copied").textContent).toBe("Names copied from the Left side · check and approve");
  });
});
