// patch-supplier-note-translated: before sending "Ask for more info", the admin sees what the supplier will read in their language
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SupplierApplications from "./SupplierApplications";

const sup = { id: "lcn", name: "GZ Parts", country: "China", verificationStatus: "pending", createdAt: "2026-12-01", verification: { sent: 5, required: 5 }, listingCount: 0 };
beforeEach(() => {
  global.fetch = vi.fn(async (url, o) => {
    const { message } = JSON.parse(o.body);
    return new Response(JSON.stringify({ lang: "zh", translated: true, text: `[zh] ${message}` }), { status: 200, headers: { "Content-Type": "application/json" } });
  });
});

describe("Ask for more info: the translated note", () => {
  it("CRITICAL: shows the Chinese the supplier will read, then sends the admin's English", async () => {
    const onDecide = vi.fn();
    render(<SupplierApplications suppliers={[sup]} onDecide={onDecide} onOpenSupplier={() => {}} />);
    fireEvent.click(screen.getByTestId("application-row-lcn"));
    fireEvent.click(screen.getByRole("button", { name: /Ask for more info/ }));
    fireEvent.change(screen.getByLabelText("Message to the supplier"), { target: { value: "Please send a clearer licence photo." } });
    const box = await screen.findByTestId("note-preview", {}, { timeout: 3000 });
    await waitFor(() => expect(box.textContent).toMatch(/The supplier will read \(Chinese\):\s*\[zh\] Please send a clearer licence photo\./), { timeout: 3000 });
    expect(global.fetch.mock.calls[0][0]).toMatch(/\/supplier\/lcn\/note-preview$/);
    fireEvent.click(screen.getByRole("button", { name: "Send the request" }));
    expect(onDecide).toHaveBeenCalledWith("lcn", "more_info", "Please send a clearer licence photo.");
  });
});
