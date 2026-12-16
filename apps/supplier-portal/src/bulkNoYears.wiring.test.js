// patch-bulk-no-years + patch-supplier-photos-100: the bulk template has no year columns, a row's years can be narrowed on the page,
// and product photos are uploaded as "product" photos (accepted from 100 px by the server)
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
const app = fs.readFileSync(path.join(__dirname, "App.jsx"), "utf8");
const auth = fs.readFileSync(path.join(__dirname, "auth.js"), "utf8");

describe("bulk template without years, photos from 100 px", () => {
  it("the template's columns have no From year / To year, and the lists line up", () => {
    const extra = /const BULK_EXTRA_HEADERS = \[([^\]]*)\]/.exec(app)[1];
    expect(extra).not.toMatch(/year|年/i);
    expect(extra).toMatch(/Brand.*Model.*Category.*Part.*Position/);
    expect(app).toMatch(/sheet\.getCell\(`G\$\{r\}`\)\.dataValidation = listOf\(range\('B', cats\.length\), 'Category 分类'\)/);
    expect(app).toMatch(/sheet\.getCell\(`I\$\{r\}`\)\.dataValidation = listOf\(range\('C', positions\.length\), 'Position 位置'\)/);
    expect(app).not.toMatch(/'From 起始年'|'To 结束年'/);
  });
  it("old files with year columns are still read", () => {
    expect(app).toMatch(/columnIndex\.carFrom = colNumber/);
    expect(app).toMatch(/columnIndex\.carTo = colNumber/);
  });
  it("each row's years can be narrowed and are checked again", () => {
    expect(app).toMatch(/const narrowYears = \(i\) =>/);
    expect(app).toMatch(/checkBulkCars\(getStoredToken\(\), \[car\]\)/);
    expect(app).toMatch(/data-testid=\{`bulk-years-\$\{i\}`\}/);
  });
  it("product photos go up as product photos (100 px minimum), and the texts say 100 px", () => {
    expect(auth).toMatch(/uploads\/product-image\?purpose=product/);
    expect(app).toMatch(/uploads\/product-image\?purpose=product/);
    expect(app).toMatch(/Photo 1 \/ 照片1 \(100x100 px or larger\)/);
    expect(app).toMatch(/min 100px \(800px or more looks best\)/);
    expect(app).not.toMatch(/\(800x800\) px/);
  });
});
