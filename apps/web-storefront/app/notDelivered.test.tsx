import { describe, it, expect, beforeEach, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Cart, CartItem, NotDeliveredItem } from "@/lib/api";
import { totals } from "@/lib/cart";

// patch-sell-rules: parts not delivered to the buyer's country stay in the basket, greyed, with where they are sold; the checkout keeps the page (to choose another address) and the order waits.
const m = vi.hoisted(() => ({ cart: { current: null as unknown }, placeOrder: vi.fn(), remove: vi.fn() }));
vi.mock("@/components/CartProvider", () => ({ useCart: () => m.cart.current }));
vi.mock("@/components/AuthProvider", () => ({ useAuth: () => ({ user: null, isLoading: false }), getAuthToken: () => null }));
vi.mock("@/components/FitCheck", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => "/cart" }));
vi.mock("@/lib/api", () => ({
  placeOrder: (...a: unknown[]) => m.placeOrder(...a), createAddress: vi.fn(), fetchMyAddresses: vi.fn(async () => []),
  fetchPaymentMethodsForCountry: vi.fn(async () => []), fetchShipTogether: vi.fn(async () => null), deleteAddress: vi.fn(), updateAddress: vi.fn(), startCardPayment: vi.fn(), resolveImageUrl: (u: string) => u,
}));
vi.mock("@/lib/nominatim", () => ({ currentPosition: vi.fn(async () => null), reverseGeocode: vi.fn(async () => null) }));
import CartPage from "./cart/page";
import CheckoutPage from "./checkout/page";
import { LangProvider } from "@/components/LangProvider";

const line = (over: Partial<CartItem> = {}): CartItem => ({ productId: "p1", quantity: 1, name: "Front Brake Disc", price: 40, currencyCode: "USD", supplierName: "S", stockQuantity: 20, imageUrl: null, ...over });
const nd: NotDeliveredItem = { productId: "p9", name: "Fog Lamp", imageUrl: "/uploads/x.webp", quantity: 2, country: "JO", countryName: "Jordan", soldTo: [{ isoCode: "SA", name: "Saudi Arabia" }, { isoCode: "AE", name: "United Arab Emirates" }] };
function setCart(items: CartItem[], notDelivered: NotDeliveredItem[]) {
  const cart: Cart = { cartId: "c", items, notDelivered, appliedDiscountUsd: 0, appliedDiscountSource: "none", loyaltyDiscountPercentage: 0, lockActive: false, lockExpiresAt: null };
  m.cart.current = {
    cart, selected: cart, isLoading: false, error: null, itemCount: items.length, total: 0, summary: totals(cart), selectedSummary: totals(cart),
    unselected: new Set(), toggleSelected: vi.fn(), setAllSelected: vi.fn(),
    addItem: vi.fn(), updateQuantity: vi.fn(), removeItem: m.remove, lockPrices: vi.fn(async () => {}), applyPromo: vi.fn(), clearAfterOrder: vi.fn(), setPriceCountry: vi.fn(),
  };
}
const show = (node: React.ReactNode, lang: "en" | "ar" = "en") => render(<LangProvider lang={lang}>{node}</LangProvider>);
beforeEach(() => { vi.clearAllMocks(); m.remove.mockResolvedValue(undefined); });

describe("parts not delivered to the buyer's country", () => {
  it("CRITICAL: the basket keeps them greyed, says where they are sold, and Remove removes them", async () => {
    setCart([line()], [nd]); show(<CartPage />);
    const box = screen.getByTestId("not-delivered");
    expect(box).toHaveTextContent("Not delivered to Jordan");
    expect(box).toHaveTextContent("Sold to: Saudi Arabia, United Arab Emirates");
    expect(box).toHaveTextContent("Fog Lamp");
    expect(screen.getByRole("checkbox", { name: "Order this part: Front Brake Disc" })).toBeInTheDocument();      // the other parts as before
    fireEvent.click(screen.getByRole("button", { name: "Remove: Fog Lamp" }));
    await waitFor(() => expect(m.remove).toHaveBeenCalledWith("p9"));
  });
  it("CRITICAL: only such parts: the basket is not 'empty', it shows them", () => {
    setCart([], [nd]); show(<CartPage />);
    expect(screen.getByTestId("not-delivered")).toBeInTheDocument();
    expect(screen.queryByText("Your cart is empty.")).not.toBeInTheDocument();
  });
  it("Arabic: the country names in Arabic", () => {
    setCart([], [nd]); show(<CartPage />, "ar");
    expect(screen.getByTestId("not-delivered")).toHaveTextContent("لا يتوفر التوصيل إلى");
    expect(screen.getByTestId("not-delivered")).toHaveTextContent("تُباع في:");
  });
  it("CRITICAL: the checkout keeps the page, shows them, and Place order waits", async () => {
    setCart([line()], [nd]); show(<CheckoutPage />);
    expect(await screen.findByTestId("not-delivered-block")).toHaveTextContent("Remove the parts not delivered to Jordan, or choose another address, to place the order.");
    expect(screen.getByRole("button", { name: "Place order" })).toBeDisabled();
  });
  it("the checkout with only such parts is not empty either (the address can be changed)", async () => {
    setCart([], [nd]); show(<CheckoutPage />);
    expect(await screen.findByTestId("not-delivered-block")).toBeInTheDocument();
    expect(screen.queryByText("Your cart is empty.")).not.toBeInTheDocument();
  });
  it("none: as before", async () => {
    setCart([line()], []); show(<CartPage />);
    expect(screen.queryByTestId("not-delivered")).not.toBeInTheDocument();
  });
});
