import { readFileSync } from "node:fs";
// patch-products-tidy
import { describe, expect, it } from "vitest";

// My Drafts (Not published): the products Leap rejected, with why, fixed and resubmitted. Reads the source text.
describe("Rejected products in My Drafts", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("all drafts in one list, with the search in the title row (patch-products-tidy)", () => {
    expect(app).not.toContain('data-testid="drafts-filter"');
    expect(app).toContain('data-testid="drafts-search"');
  });
  it("a rejected product shows its reasons and note, in Chinese or English", () => {
    expect(app).toContain("rejectionReasonsText(d.rejectionReasons, lang)");
    expect(app).toContain('wrong_category: withLangs({ zh: "分类错误", en: "Wrong category" })');
  });
  it("it is fixed and sent back for review", () => {
    expect(app).toContain("resubmitRejectedProduct(getStoredToken(), draft.id");
    expect(app).toContain("cascadeLabel('修改并重新提交', 'Fix and resubmit')");
  });
});
