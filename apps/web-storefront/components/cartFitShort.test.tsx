import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { LangProvider } from "@/components/LangProvider";
import { CartFitShort } from "@/components/CartFit";

// patch-cart-line-c: the short fit line: the car's brand and model only
describe("short fit line", () => {
  it("not fit: one red sentence and the link; fit: one green line; Arabic", () => {
    const { rerender } = render(<LangProvider lang="en"><CartFitShort fit={{ kind: "not_fit", forText: "GAC GS3 · 2023, GAC GS3 · 2024", car: "CHANGAN UNI-K · 2025 · Elite 4WD", short: "Changan UNI-K", findHref: "/search?x=1" }} /></LangProvider>);
    expect(screen.getByTestId("cart-not-fit")).toHaveTextContent("Doesn't fit your Changan UNI-K. Find it for my car");
    expect(screen.getByTestId("cart-not-fit")).not.toHaveTextContent("2023");
    rerender(<LangProvider lang="en"><CartFitShort fit={{ kind: "fit", car: "CHANGAN UNI-K · 2025", short: "Changan UNI-K" }} /></LangProvider>);
    expect(screen.getByTestId("cart-fit")).toHaveTextContent("✓ Fits your Changan UNI-K");
    rerender(<LangProvider lang="ar"><CartFitShort fit={{ kind: "fit", car: "x", short: "شانجان" }} /></LangProvider>);
    expect(screen.getByTestId("cart-fit")).toHaveTextContent("تناسب سيارتك شانجان");
  });
});
