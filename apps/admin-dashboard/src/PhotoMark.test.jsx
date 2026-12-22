// patch-photo-mark: Settings > Product photos > Leap mark on photos
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import PhotoMark, { usePhotoPass, withPass } from "./PhotoMark";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const SAVED = { style: "off", withUrl: false, strength: 35, size: "m", corner: "br", onLists: true, colour: "white", savedAt: null,
  feeds: { en: "https://beta.leapautoparts.com/feeds/google.xml?key=abc", ar: "https://beta.leapautoparts.com/feeds/google-ar.xml?key=abc" } };
function server(over = {}) {
  const calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url, opts = {}) => {
    calls.push([url, opts]);
    if (/\/preview\?/.test(url)) return { ok: true, status: 200, blob: async () => new Blob(["x"], { type: "image/webp" }) };
    if (/\/photo-mark\/admin$/.test(url) && opts.method === "PATCH") return { ok: true, status: 200, json: async () => ({ ...SAVED, ...JSON.parse(opts.body), savedAt: "2026-12-22T10:00:00Z" }) };
    if (/\/photo-mark\/admin$/.test(url)) return { ok: true, status: 200, json: async () => ({ ...SAVED, ...over }) };
    if (/\/pass$/.test(url)) return { ok: true, status: 200, json: async () => ({ pass: "1999999999.PASSPASSPASSPASSPASSPA" }) };
    return { ok: false, status: 404, json: async () => ({}) };
  }));
  globalThis.URL.createObjectURL = () => "blob:preview"; globalThis.URL.revokeObjectURL = () => {};
  return calls;
}

describe("Admin: Leap mark on photos", () => {
  it("CRITICAL: starts off; choosing a mark shows its settings and live previews; Save sends every setting", async () => {
    const calls = server();
    render(<PhotoMark onSessionExpired={() => {}} />);
    expect(await screen.findByTestId("feed-en")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Off" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("photo-mark-save").disabled).toBe(true);
    expect(screen.queryByLabelText("Strength")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Repeated across" }));
    fireEvent.change(screen.getByLabelText("Strength"), { target: { value: "30" } });
    expect(screen.queryByRole("button", { name: "Logo + leapautoparts.com" })).toBeNull();      // patch-mark-refresh: the repeated mark is the logo only
    fireEvent.click(screen.getByRole("button", { name: "Golden yellow, dark edge" }));      // patch-mark-colour
    expect(screen.getByText(/Repeated across: your logo in golden yellow, dark edge, 30% strong/)).toBeTruthy();
    await waitFor(() => expect(calls.some(([u]) => /preview\?.*style=tile.*strength=30.*colour=edge/.test(u))).toBe(true), { timeout: 2000 });
    expect(calls.some(([u]) => /preview\?.*list=1/.test(u))).toBe(true);
    expect(calls.some(([u]) => /preview\?style=off$/.test(u))).toBe(true);
    fireEvent.click(screen.getByTestId("photo-mark-save"));
    await waitFor(() => expect(calls.some(([, o]) => o.method === "PATCH")).toBe(true));
    expect(JSON.parse(calls.find(([, o]) => o.method === "PATCH")[1].body)).toEqual({ style: "tile", withUrl: false, strength: 30, size: "m", corner: "br", onLists: true, colour: "edge" });
    expect(await screen.findByText(/Saved\. Buyers see the change within a day/)).toBeTruthy();
  });
  it("the corner choice only for the corner mark; the feed addresses with their key, and a warning while the mark is on", async () => {
    server();
    render(<PhotoMark onSessionExpired={() => {}} />);
    await screen.findByTestId("feed-en");
    expect(screen.getByTestId("feed-en").textContent).toBe(SAVED.feeds.en);
    expect(screen.getByTestId("feed-ar").textContent).toBe(SAVED.feeds.ar);
    fireEvent.click(screen.getByRole("button", { name: "Small, in a corner" }));
    expect(screen.getByRole("button", { name: "Top left" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Golden yellow" })).toBeNull();      // patch-mark-colour: the corner logo is always the round gold logo
    expect(screen.getByRole("alert").textContent).toMatch(/Merchant Center before turning the mark on/);
    fireEvent.click(screen.getByRole("button", { name: "Large, faint, in the middle" }));
    expect(screen.queryByRole("button", { name: "Top left" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Logo + leapautoparts.com" }));
    expect(screen.getByText(/in the middle: your logo with leapautoparts.com/)).toBeTruthy();
  });
  it("a strange answer from the server shows a message, never a broken page", async () => {
    server({ style: undefined });
    render(<PhotoMark onSessionExpired={() => {}} />);
    expect(await screen.findByText("The mark settings could not be read.")).toBeTruthy();
  });
  it("CRITICAL: the photo pages get a pass, added only to /uploads photo addresses", async () => {
    server();
    function Probe() { usePhotoPass(); return <img alt="p" src={withPass("https://api.x/uploads/a.webp?w=480")} />; }
    render(<Probe />);
    await waitFor(() => expect(screen.getByAltText("p").getAttribute("src")).toBe("https://api.x/uploads/a.webp?w=480&k=1999999999.PASSPASSPASSPASSPASSPA"));
    expect(withPass("https://api.x/uploads/p/private.pdf")).toBe("https://api.x/uploads/p/private.pdf");
    expect(withPass("https://elsewhere/x.png")).toBe("https://elsewhere/x.png");
  });
});
