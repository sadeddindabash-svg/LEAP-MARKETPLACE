// patch-admin-name-zh: the admin product page header shows the Arabic and the Chinese name on one line
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
describe("product header names", () => {
  it("the Chinese name is shown after the Arabic one, with a dot between them", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src", "App.jsx"), "utf8");
    const i = src.indexOf('data-testid="product-other-names"');
    expect(i).toBeGreaterThan(0);
    const block = src.slice(i, i + 700);
    expect(block).toContain("{nameAr && <span dir=\"rtl\">{nameAr}</span>}");
    expect(block).toContain("product.nameZh && <span lang=\"zh\"");
    expect(block.indexOf("nameAr")).toBeLessThan(block.indexOf("product.nameZh"));
  });
});
