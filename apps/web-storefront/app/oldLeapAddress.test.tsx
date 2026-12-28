// patch-old-customers: an address brought from the old LEAP website asks once "Is it still right?"
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ list: vi.fn(), confirm: vi.fn() }));
vi.mock("@/components/AuthProvider", () => ({ useAuth: () => ({ user: { id: "u1", email: "b@leap.dev" }, isLoading: false }), getAuthToken: () => "tok" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => "/" }));
vi.mock("@/lib/api", () => ({ fetchMyAddresses: (...a: unknown[]) => m.list(...a), confirmOldAddress: (...a: unknown[]) => m.confirm(...a), createAddress: vi.fn(), updateAddress: vi.fn(), deleteAddress: vi.fn() }));
vi.mock("@/lib/nominatim", () => ({ currentPosition: async () => null, reverseGeocode: async () => null }));

import AddressesPage from "./addresses/page";
import { LangProvider } from "@/components/LangProvider";

const old = { id: "a1", label: "From old LEAP", recipientName: "Sara", phone: "+962 7 0000", country: "Jordan", city: "Amman", streetAddress: "1 Sample St", postalCode: null, isDefault: true, createdAt: "x", fromOldLeap: true };

describe("address book: from old LEAP", () => {
  beforeEach(() => { vi.clearAllMocks(); m.confirm.mockResolvedValue({}); });
  it("CRITICAL: shows the tag and the question, and Yes confirms it", async () => {
    m.list.mockResolvedValueOnce([old]).mockResolvedValue([{ ...old, label: "Home", fromOldLeap: false }]);
    render(<LangProvider lang="en"><AddressesPage /></LangProvider>);
    await waitFor(() => expect(screen.getByTestId("old-leap-tag").textContent).toBe("From old LEAP · please check"));
    expect(screen.getByText("We brought this address from the old LEAP website. Is it still right?")).toBeTruthy();
    fireEvent.click(screen.getByTestId("old-leap-yes"));
    await waitFor(() => expect(m.confirm).toHaveBeenCalledWith("tok", "a1"));
    await waitFor(() => expect(screen.queryByTestId("old-leap-tag")).toBeNull());
  });
  it("Arabic: the tag is in Arabic, and a normal address has no tag", async () => {
    m.list.mockResolvedValue([old, { ...old, id: "a2", label: "Work", fromOldLeap: false, isDefault: false }]);
    render(<LangProvider lang="ar"><AddressesPage /></LangProvider>);
    await waitFor(() => expect(screen.getAllByTestId("old-leap-tag")).toHaveLength(1));
    expect(screen.getByTestId("old-leap-tag").textContent).toBe("من ليب القديم · يرجى التحقق");
    expect(screen.getByText("من ليب القديم")).toBeTruthy();
  });
});
