// patch-portal-clean-photos: inside the portal, product photos are asked for with the pass (no Leap mark)
import { describe, it, expect, vi } from "vitest";
import { waitFor } from "@testing-library/react";
import { installPhotoProgress } from "./photoProgress";

describe("Portal photos without the Leap mark", () => {
  it("asks for the pass once with the sign-in, then every API product photo with ?k=", async () => {
    const asked = [];
    URL.createObjectURL = URL.createObjectURL || (() => "blob:x");
    vi.stubGlobal("fetch", vi.fn((u, o = {}) => {
      asked.push([String(u), o.headers && o.headers.Authorization]);
      if (String(u).endsWith("/photo-mark/pass")) return Promise.resolve({ ok: true, json: async () => ({ pass: "1999999999.abcdefghijklmnopqrstuv" }) });
      const body = new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1, 2, 3])); c.close(); } });
      return Promise.resolve({ ok: true, body, headers: new Headers({ "content-type": "image/webp", "content-length": "3" }) });
    }));
    installPhotoProgress({ getToken: () => "tok123" });
    const base = new URL(import.meta.env.VITE_API_BASE_URL || "http://localhost:4000").origin;
    for (const src of [`${base}/uploads/a.webp`, `${base}/uploads/b.webp?k=old.pass`, `${base}/uploads/p/logo.png`]) {
      const img = document.createElement("img"); img.src = src; document.body.appendChild(img);
    }
    await waitFor(() => expect(asked.filter((a) => a[0].includes("/uploads/")).length).toBe(3));
    const passCalls = asked.filter((a) => a[0].endsWith("/photo-mark/pass"));
    expect(passCalls.length).toBe(1);
    expect(passCalls[0][1]).toBe("Bearer tok123");
    const photos = asked.filter((a) => a[0].includes("/uploads/")).map((a) => a[0]);
    expect(photos).toContain(`${base}/uploads/a.webp?k=1999999999.abcdefghijklmnopqrstuv`);
    expect(photos).toContain(`${base}/uploads/b.webp?k=1999999999.abcdefghijklmnopqrstuv`);
    expect(photos).toContain(`${base}/uploads/p/logo.png`);      // not a product photo: no pass
  });
});
