// patch-info-box-full
// patch-info-box-full: the "i" box opens on top of the page (in document.body), whole, and closes again
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import InfoDot from "@/components/InfoDot";

describe("the i box", () => {
  it("opens outside any box that hides its overflow, shows the whole text, and closes on a second click, Esc or a click elsewhere", () => {
    render(<div style={{ overflow: "hidden", height: 20 }} data-testid="clip"><h1>My account</h1><InfoDot text="Your details, your numbers and your membership at a glance." /></div>);
    expect(screen.queryByTestId("info-dot-box")).toBeNull();
    fireEvent.click(screen.getByTestId("info-dot"));
    const box = screen.getByTestId("info-dot-box");
    expect(box.textContent).toContain("Your details, your numbers and your membership at a glance.");
    expect(screen.getByTestId("clip").contains(box)).toBe(false);      // not inside the clipping box
    expect(box.parentElement).toBe(document.body);
    expect(box.style.position).toBe("fixed");
    fireEvent.click(screen.getByTestId("info-dot"));
    expect(screen.queryByTestId("info-dot-box")).toBeNull();
    fireEvent.click(screen.getByTestId("info-dot"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("info-dot-box")).toBeNull();
    fireEvent.click(screen.getByTestId("info-dot"));
    fireEvent.pointerDown(document.body);
    expect(screen.queryByTestId("info-dot-box")).toBeNull();
  });
});
