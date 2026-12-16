// patch-import-progress: the file is sent with XMLHttpRequest so the portal knows how much is sent
import { readImportFile, SessionExpiredError } from "./auth";

class FakeXhr {
  static last;
  constructor() { this.upload = {}; this.headers = {}; FakeXhr.last = this; }
  open(m, u) { this.method = m; this.url = u; }
  setRequestHeader(k, v) { this.headers[k] = v; }
  send(body) { this.body = body; }
  answer(status, data) { this.status = status; this.responseText = JSON.stringify(data); this.onload(); }
}
afterEach(() => { vi.unstubAllGlobals(); });

describe("readImportFile", () => {
  it("reports sending, then reading, then gives Leap's answer", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const seen = [];
    const p = readImportFile("tok", new File(["x"], "a.pdf"), (e) => seen.push(e));
    const x = FakeXhr.last;
    expect(x.method).toBe("POST"); expect(x.url).toMatch(/\/supplier\/me\/products\/import-file$/); expect(x.headers.Authorization).toBe("Bearer tok");
    expect(x.body instanceof FormData).toBe(true);
    x.upload.onprogress({ lengthComputable: true, loaded: 25, total: 100 }); x.upload.onload();
    x.answer(200, { products: [1] });
    expect(await p).toEqual({ products: [1] });
    expect(seen).toEqual([{ phase: "send", fraction: 0.25 }, { phase: "read" }]);
  });
  it("401 is a session error, other errors carry Leap's message", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const p1 = readImportFile("tok", new File(["x"], "a.pdf")); FakeXhr.last.answer(401, {});
    await expect(p1).rejects.toBeInstanceOf(SessionExpiredError);
    const p2 = readImportFile("tok", new File(["x"], "a.pdf")); FakeXhr.last.answer(400, { error: "This file type cannot be read" });
    await expect(p2).rejects.toThrow(/cannot be read/);
  });
});
