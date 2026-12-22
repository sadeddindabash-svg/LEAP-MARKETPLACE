// patch-moderation-photo-menu: in the review window each photo has ⋯ with Replace and Download
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ModerationMedia } from "./App";

afterEach(() => { vi.unstubAllGlobals(); });

describe("Moderation review window: photo menu", () => {
  it("Replace hands the file to the window; Download saves the clean original", async () => {
    const calls = [];
    vi.stubGlobal("fetch", vi.fn((u, o = {}) => {
      calls.push([String(u), o.headers && o.headers.Authorization]);
      if (String(u).endsWith("/photo-mark/pass")) return Promise.resolve({ ok: true, json: async () => ({ pass: "1999999999.abcdefghijklmnopqrstuv" }) });
      return Promise.resolve({ ok: true, blob: async () => new Blob(["x"], { type: "image/webp" }) });
    }));
    URL.createObjectURL = vi.fn(() => "blob:x"); URL.revokeObjectURL = vi.fn();
    const onReplace = vi.fn(async () => {});
    render(<ModerationMedia images={["/uploads/a.webp", "/uploads/b.webp"]} minPhotos={1} videoRequired={false} onReplace={onReplace} fileName="Upper Deflector" />);
    fireEvent.click(screen.getByRole("button", { name: "Photo 2 options" }));
    const file = new File(["img"], "new.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Replace Photo 2"), { target: { files: [file] } });
    await waitFor(() => expect(onReplace).toHaveBeenCalledWith(1, file));
    fireEvent.click(screen.getByRole("button", { name: "Photo 1 options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Download/ }));
    await waitFor(() => expect(calls.some((c) => /\/uploads\/a\.webp\?k=1999999999/.test(c[0]) && /^Bearer/.test(c[1] || ""))).toBe(true));
  });

  it("an error while replacing is shown", async () => {
    render(<ModerationMedia images={["/uploads/a.webp"]} minPhotos={1} videoRequired={false} onReplace={async () => { throw new Error("Photo too big"); }} />);
    fireEvent.click(screen.getByRole("button", { name: "Photo 1 options" }));
    fireEvent.change(screen.getByLabelText("Replace Photo 1"), { target: { files: [new File(["x"], "x.jpg", { type: "image/jpeg" })] } });
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Photo too big"));
  });
});
