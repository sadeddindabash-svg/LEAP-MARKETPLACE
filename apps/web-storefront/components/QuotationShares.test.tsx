// patch-quote-test-methods: the share form asks for the country's payment methods WITH the sign-in (a test buyer sees the card method in test mode)
import React from "react";
import { it, expect, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { LangProvider } from "./LangProvider";

const m = vi.hoisted(() => ({ methods: vi.fn(async () => []) }));
vi.mock("@/lib/api", async (orig) => ({ ...(await orig<typeof import("@/lib/api")>()), fetchPaymentMethodsForCountry: m.methods }));
vi.mock("./AuthProvider", async (orig) => ({ ...(await orig<typeof import("./AuthProvider")>()), getAuthToken: () => "tok" }));
import QuotationShares from "./QuotationShares";

it("asks for Saudi Arabia's payment methods with the buyer's sign-in", async () => {
  const quote = { state: "open", delivery: { country: "SA" }, shares: [], currency: { code: "SAR", rate: 3.75 } } as unknown as Parameters<typeof QuotationShares>[0]["quote"];
  render(<LangProvider lang="en"><QuotationShares quote={quote} onChange={() => {}} /></LangProvider>);
  await waitFor(() => expect(m.methods).toHaveBeenCalledWith("SA", "tok"));
});
