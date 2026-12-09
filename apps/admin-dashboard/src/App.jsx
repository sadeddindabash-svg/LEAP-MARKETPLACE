import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, createContext, useContext } from "react";
import { createPortal } from "react-dom";      // patch-moderation-media-zoom
// LEAP portals design on every admin page (patch-admin-all-pages)
import ExcelJS from "exceljs";
import MarketsPage from "./MarketsPage";      // patch-countries-currencies
import LoginPage from "./LoginPage";
import { TwoStepSetup, needsTwoStepSetup } from "./TwoStep";      // patch-portals-mfa
import { TwoStepPill, ResetTwoStepButton, SignInHelpSection } from "./TwoStepAdmin";      // patch-two-step-help
import { ProductRulesCard, FlowBadges } from "./ProductRules";      // patch-products-go-live
import { PartVisibility, NoPartNotice, HiddenProductsBox, fetchCategoryVisibility } from "./CategoryVisibility";      // patch-category-visibility
import { NewPassword } from "./NewPassword";      // patch-portal-password
import { exportToExcel } from "./exportToExcel";
import { sidebarEntries, groupOfPage, accessibleChildren, landingPage, TAB_LABELS } from "./adminNav";
import { PageTabsContext, useGroupTabs, FolderTabs, FilterButtons, toolbarButtonStyle, useSlidingMark, lessMotion, SLIDE_MS, SLIDE_EASE, BrandLogo } from "./components/PageChrome";      // the common page design: header, main tabs, buttons
import { FONT_IMPORT, C, disp, body, mono, SHADOW } from "./theme";
import { useAutoRefresh, setIfChanged, sameData } from "./autoRefresh";
import HomePicturesSection from "./HomePicturesSection";
import ProfitsPanel from "./ProfitsPanel";      // Financial -> Profits
import ShippingCostsPanel from "./ShippingCostsPanel";
import OrderShippingCostAlert from "./OrderShippingCostAlert";
import RefusalDecision, { OrderRefusalAlert, requestText } from "./RefusalDecision";      // patch-refusal-requests
import RefundsPanel from "./RefundsPanel";
import StaffChip from "./StaffChip";      // patch-flags-simple: the hub person (photo, name, email)
import { FlagDecisionCard, FlagRulesCard, supplierSaid } from "./FlagsSimple";      // patch-flags-simple
import ReturnLanes from "./ReturnLanes";      // patch-return-lanes      // patch-hub-checkout-fixes: the yellow "Shipping cost needs you" bar on the order page
// patch-admin-supply-offers: how long an offer has waited ("3 h", "2 days")
const offerAge = (t) => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`; };
import { fetchWaitingChanges, changesBySupplier, setSuppliersFocus, takeSuppliersFocus, revealWaitingChange, WaitingChangesBanner, PayoutChangesWarning } from "./changesWaiting";      // patch-admin-changes-waiting
import { fetchAdminCounts, menuBadge, tabBadge } from "./adminCounts";
import { ReturnRulesCard, BuyerLimitsCard } from "./ReturnLimits";      // patch-return-limits
import { SupplierCountryTag } from "./CountryFlag";      // patch-two-country-orders
import TranslatedMessage from "./TranslatedMessage";      // patch-returns-translate
import SupplierChatPanel from "./SupplierChatPanel";      // patch-admin-messages-chat      // the numbers in the side menu and on the group tabs      // Financial -> Shipping costs (migration 127)
import TierPhotosSection from "./TierPhotosSection";
import HomeTextSection from "./HomeTextSection";
import HomeBannerSection from "./HomeBannerSection";
import FooterTextSection from "./FooterTextSection";
import SocialLinksSection from "./SocialLinksSection";
import LegalPagesSection from "./LegalPagesSection";
import { PlateChip, Badge, Stars, KpiCard, Card, Th, Td, ConfirmDialog, EditDialog, EnlargeablePhoto } from "./components/ui";
import FitmentSummary from "./FitmentSummary";
import SupplierVerificationCard, { TrustBadge } from "./SupplierVerificationCard";      // patch-supplier-verification
import SupplierApplications from "./SupplierApplications";      // patch-supplier-applications
import FreeShippingSection from "./FreeShippingSection";
import VehicleVersionsPage from "./VehicleVersionsPage";      // patch-vehicle-data-redesign: a year's versions are their own page now (was VersionsPanel under each year)
import VehicleImportPanel from "./VehicleImportPanel";
import VehicleExportPanel from "./VehicleExportPanel";
import ProductDeleteDialog, { ProductSelectionBar, SelectBox, SelectAllBox, useProductSelection, ProductViewSwitch, ProductReviewDialog, ProductPageDelete } from "./ProductDeleteDialog";
import CategoryInUseDialog from "./CategoryInUseDialog";
import CategoriesTabs from "./CategoriesTabs";
import { CardMenu, OrderArrows, TagInput, cardStyle } from "./CatalogCards";
import NavyProductCard, { navyProductGrid } from "./NavyProductCard";      // patch-products-navy
import { ProductCard, ModerationCard, productGrid } from "./ProductCards";      // patch-product-cards      // patch-categories-redesign
import SupplierPaymentTermsCard from "./SupplierPaymentTermsCard";
import SupplierDossier from "./SupplierDossier";
import SupplierDevices from "./SupplierDevices";      // patch-supplier-devices: Suppliers > Devices
import SupplierHolidaysAdmin from "./SupplierHolidaysAdmin";      // patch-supplier-holidays: Suppliers > Holidays
import ChinaPayouts from "./ChinaPayouts";      // patch-china-payouts: Payouts > China transfers (bank / Alipay)
import CoverageGaps from "./CoverageGaps";      // patch-supplier-gaps: Suppliers > Coverage gaps (Leap is hiring)      // patch-supplier-page: the supplier page, redesigned (header, Needs you, tabs)
import OwedSuppliersTable from "./OwedSuppliersTable";
import PayPanel from "./PayPanel";      // patch-admin-pay-panel: Pay… (bank or Alipay, reference or receipt)
import DeliveryProofCard from "./DeliveryProofCard";
import DeliveryProofPanel from "./DeliveryProofPanel";      // patch-order-hub-passport
import { PhotoCheckSection, DirectPartPanel, usePhotoCheckCount } from "./PhotoCheck";      // patch-direct-inspection
import { BuyerWithFlag, SupplierFlags, OrderPlaces, CountryFlag } from "./Flag";      // patch-order-flags, patch-supplier-flags
import { SupplierCard, SupplierSortControls, SupplierActionDialog, SupplierDetailActions, sortSuppliers, countryKey, SUPPLIER_GRID_CSS } from "./SupplierAdmin";      // patch-supplier-freeze
// (DeliveryDriversSection is no longer used: migration 121, no delivery driver accounts)
import { getStoredToken, saveToken, clearToken, getCurrentUser, fetchSupplierResponses, fetchResponseAlternatives, reassignSupplierResponse, markResponseHandled, fetchNoAnswerRules, saveNoAnswerRules, fetchWaitingOrders, fetchResponseHistory, fetchResponseCandidates, resendSupplierResponse, moveSupplierResponse, markResponseRefunded, fetchOrders, fetchOrderById, fetchCancellations, markCancellationRefunded, retryCancellationRefund, adminCancelOrder, fetchSuppliers, fetchSupplierById, verifySupplier, updateSupplierCountry, fetchModerationQueue, moderateProduct, bulkModerateProducts, fetchTickets, fetchTicketById, replyToTicket, updateTicketStatus, fetchReturnCases, fetchReturnCaseById, replyToReturnCaseBuyer, replyToReturnCaseSupplier, updateReturnCaseStatus, approveReturnCase, askSupplierAgain, replyToReturnCaseHub, markReturnReceived, markReturnRefunded, retryReturnRefund, fetchOverview, API_BASE_URL, SessionExpiredError,
  fetchCountriesList, fetchDeliverySettings, saveDeliverySettings, previewDelivery, fetchWarehouseCountries, fetchCountryGroups, createCountryGroup, deleteCountryGroup, addCountryGroupMember, removeCountryGroupMember,
  fetchAdminProducts, fetchAdminProductDetail, updateAdminProduct,
  fetchProductRequirements, updateProductRequirements,
  fetchDeliveryRules, createDeliveryRule, updateDeliveryRule, deleteDeliveryRule, reorderDeliveryRules,
  fetchBrands, fetchModelsForBrand, fetchGenerationsForModel, fetchVersionsForGeneration, createBrand, deleteBrand, createModel, deleteModel, deleteGeneration, fetchVinWmiCodes, saveVinWmiCode, deleteVinWmiCode,
  fetchVinModelPatterns, saveVinModelPattern, deleteVinModelPattern, bulkUploadVinModelPatterns, resolveVinModelPatternConflict,
  fetchHubLocations, createHubLocation, deleteHubLocation, assignHubToSubOrder, assignDirectToSubOrder,
  fetchFeeComponents, createFeeComponent, updateFeeComponent, deleteFeeComponent, moveFeeComponent, fetchFxRate, updateFxRate, fetchFxRateMode, updateFxRateMode, previewPricing,
  fetchDiscountRules, createDiscountRule, updateDiscountRule, deleteDiscountRule, fetchDiscountHoldRules, saveDiscountHoldRules, fetchDiscountHoldEvents,
  fetchLoyaltyTiers, createLoyaltyTier, updateLoyaltyTier, deleteLoyaltyTier,
  fetchFlaggedShipments,
  fetchCategories, createCategory, deleteCategory, fetchPartsForCategory, createPart, deletePart, uploadImage, uploadCatalogImage, updateCategoryPhoto, updatePartPhoto, updateGenerationPhoto, createYear, moveCategory, movePart, moveBrand, moveModel, updateBrandPhoto, updateCategory, updatePart, updateBrand, updateModel, updateGeneration, fetchPaymentMethods, fetchAvailableCountries, fetchAvailableProviders, createPaymentMethod, updatePaymentMethod, updatePaymentMethodPhoto, movePaymentMethod, activatePaymentMethodCountry, deactivatePaymentMethodCountry, deletePaymentMethod, setPaymentMethodActive, bulkSetPaymentMethodCountries,
  fetchPaymentProviders, savePaymentProviderCredentials, deletePaymentProviderCredentials,
  fetchSupplierMessagesInbox, fetchSupplierMessageThread, sendSupplierMessage, createTicketForOrder,
  fetchPromoCodes, createPromoCode, updatePromoCode, deletePromoCode,
  fetchAdminUsers, createAdminUser, updateAdminPermissions, deleteAdminUser,
  fetchPayoutsOwed, fetchPayoutHistory, recordPayout, fetchSupplierPayoutMethod, fetchReturnWindow, updateReturnWindow, fetchReceiptFooter, fetchAnnouncements, updateAnnouncements, updateReceiptFooter, updateCategoryCommission, sendTestEmail,
  fetchPendingReviews, moderateReview, fetchRequireVerifiedPurchase, updateRequireVerifiedPurchase,
  fetchAuditLog,
  fetchSupplierAnalytics,
  fetchHubWorkload, updateHubCapacity,
  fetchHubStaff, createHubStaff, updateHubStaff, setHubStaffDisabled, resetHubStaffPassword,
  resolveFlaggedShipment, openFaultCase, confirmFaultRefund, markFaultRefunded, fetchSupplierReturnAddress, saveSupplierReturnAddress, updateOrderAddressEnglish, confirmFaultReplacement, releaseSupplierPayment, closeFaultCase,
  fetchHubPerformance,
  fetchFlaggedReviews, dismissReviewFlags,
  searchAdmin,
} from "./auth";
import { SHIPPING_FIELDS, emptyShipping, isShippingEmpty, parseShipping, describeShipping } from "./partShipping";
import {
  LayoutGrid, ShoppingBag, Store, PackageSearch, Wallet, LifeBuoy, Settings,
  LogOut, Search, Bell, ChevronDown, ChevronUp, ChevronRight, TrendingUp, TrendingDown, Truck, Plus, Pencil,
  CheckCircle2, XCircle, Clock, AlertTriangle, MoreHorizontal, ArrowUpRight,
  Filter as FilterIcon, Download, Check, X, MessageSquare, Star, Globe, Users,
  CreditCard, ExternalLink, ChevronLeft, RotateCcw, Warehouse, Calculator, Layers, Send, Tag, ImagePlus, Key, Package
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar, PieChart, Pie, Cell,
} from "recharts";

/* ============================================================
   LEAP OPS — token system (shared brand, ops-tool execution)
   Color:  Asphalt #14171C (chrome/sidebar) · Cloud #F5F6F8 (canvas)
           Signal #F2A71B (primary action / attention) · Torque #2A5FD9 (data / links)
           Gauge #1E9D6B (success) · Amber #B9791F (pending) · Red #C0362C (risk)
   Type:   Manrope (headings/UI/body, matching the mobile app exactly) · JetBrains Mono (codes/IDs)
   Signature: "plate chip" tags for order/supplier/tracking codes — same device as the buyer app.
   ============================================================ */

/* ---------------- Mock data ---------------- */
// GMV_TREND and CATEGORY_SPLIT mock arrays removed — OverviewPage now
// fetches real aggregate data from GET /overview. See that endpoint's
// header comment for why GMV (a blended dollar figure) was deliberately
// NOT replicated with real data — it would require FX conversion across
// 26+ currencies that doesn't exist anywhere in this system yet.

const ORDER_STATUS_META = {
  to_pay: { label: "To pay", color: C.amber, bg: C.amberBg },
  to_ship: { label: "To ship", color: C.torque, bg: C.torqueBg },
  processing: { label: "Processing", color: C.amber, bg: C.amberBg },
  shipped: { label: "Shipped", color: C.torque, bg: C.torqueBg },
  delivered: { label: "Delivered", color: C.gauge, bg: C.gaugeBg },
  to_review: { label: "Awaiting review", color: C.amber, bg: C.amberBg },
  dispute: { label: "Dispute", color: C.red, bg: C.redBg },
  returns: { label: "Returns", color: C.red, bg: C.redBg },
};
// Falls back gracefully for any status the backend returns that isn't
// mapped above yet, rather than throwing — real API data can drift from
// what a UI was built against.
function getOrderStatusMeta(status) {
  return ORDER_STATUS_META[status] || { label: status || "Unknown", color: C.muted, bg: "#EEEFF1" };
}

// A flagged shipment whose flag was CLOSED reads "closed" (the hub shipment keeps its "flagged" status; only resolvedAt says it is over).
function effectiveHubStatus(hubShipment) {
  return hubShipment && hubShipment.status === "flagged" && hubShipment.resolvedAt ? "closed" : hubShipment?.status;
}

// Confirmed with the person: the real, detailed hub_shipments
// workflow's own labels/colors -- a genuinely separate, more
// granular set from ORDER_STATUS_META above, which stays the coarse
// buyer-facing bucket.
const HUB_STATUS_META = {
  awaiting_receipt: { label: "Awaiting receipt", color: C.muted, bg: "#EEEFF1" },
  received: { label: "Received", color: C.torque, bg: C.torqueBg },
  opened: { label: "Opened", color: C.torque, bg: C.torqueBg },
  inspected: { label: "Inspected", color: C.amber, bg: C.amberBg },
  packed: { label: "Packed", color: C.amber, bg: C.amberBg },
  shipped_to_buyer: { label: "Shipped to buyer", color: C.gauge, bg: C.gaugeBg },
  delivered: { label: "Delivered", color: C.gauge, bg: C.gaugeBg },
  flagged: { label: "Flagged", color: C.red, bg: C.redBg },
  // A flag the platform has CLOSED (by hand, or finished normally): no longer an open problem.
  closed: { label: "Closed", color: C.muted, bg: "#EEEFF1" },
  // A confirmed real fault whose unit has left the hub (migration 091).
  returned_to_supplier: { label: "Returned to supplier", color: C.red, bg: C.redBg },
  discarded_at_hub: { label: "Discarded at hub", color: C.red, bg: C.redBg },
};
function getHubStatusMeta(status) {
  return HUB_STATUS_META[status] || { label: "—", color: C.muted, bg: "#EEEFF1" };
}

/* ---------------- shared bits ---------------- */



// Real, minimal context (new) -- so TopBar (rendered once per page, ~20
// call sites, each only passing title/subtitle) can read the real
// logged-in admin without threading currentUser through every single
// page component's props. Provided once, at AdminDashboardShell.
const CurrentUserContext = createContext(null);

// Real navigation context (new) -- lets TopBar's real search results
// (see below) actually navigate, the same reason CurrentUserContext
// exists: TopBar is rendered once PER PAGE COMPONENT (OrdersPage,
// SuppliersPage, etc. each render their own <TopBar>), not once at
// the shell level, so it has no direct access to AdminDashboardShell's
// own setOpenOrder/setOpenTicket/setOpenCase/setPage without this.
const NavigationContext = createContext(null);

// REAL BUG FOUND AND FIXED HERE: this previously always showed a
// hardcoded "Omar M. / Ops Admin" placeholder, regardless of who was
// actually logged in -- flagged as a known gap in this project's own
// README for a while, never fixed until now. Now reads the real
// logged-in admin via CurrentUserContext (same currentUser already
// used correctly in the sidebar footer below).
// Every page's header (the common page design): the title and its description on the left; search, notifications and the admin's name on the right.
// Under it, the page's main tabs: those of its group (handed down by the shell), and/or the page's own (`tabs`: { label, tabs: [{ id, label }], activeId, onSelect }).
// The header's colors: golden yellow, with dark text that reads well on it.
const HEADER = { bg: C.navy, line: "rgba(255,255,255,0.12)", text: "#fff", soft: C.onNavyMuted };      // golden yellow, the same as the side menu, with dark text
function TopBar({ title, subtitle, tabs }) {
  const groupTabs = useGroupTabs();
  const currentUser = useContext(CurrentUserContext);
  const nav = useContext(NavigationContext);
  const displayName = currentUser?.name || currentUser?.email || "Admin";
  const initials = displayName
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('') || "A";
  const roleLabel = currentUser?.isOwner ? "Owner" : "Admin";

  // the page's own tabs replace the one tab a page outside any group gets (its own name); a group's tabs stay, with the page's own under them
  const showGroup = Boolean(groupTabs && groupTabs.tabs.length > 0 && !(tabs && groupTabs.single));
  const hasTabs = showGroup || Boolean(tabs && tabs.tabs.length > 0);
  return (
    <div data-leap-header="" style={{ position: "relative", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)`, padding: hasTabs ? "24px 32px 0" : "24px 32px 26px", boxShadow: "inset 0 -1px 0 rgba(255,255,255,0.06)" }}>
    {/* a soft gloss across the top, like the app's navy cards */}
    <span aria-hidden="true" style={{ position: "absolute", inset: "0 0 55% 0", background: "linear-gradient(180deg, rgba(255,255,255,0.07), rgba(255,255,255,0))", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 320px", minWidth: 0 }}>
        <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: C.signal, marginBottom: 6 }}>Leap admin</div>
        <div style={{ ...disp, fontSize: 28, lineHeight: "34px", fontWeight: 800, letterSpacing: "-0.02em", color: HEADER.text }}>{title}</div>
        {subtitle && <div style={{ ...body, fontSize: 13, lineHeight: "19px", color: HEADER.soft, marginTop: 4, maxWidth: 760 }}>{subtitle}</div>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexShrink: 0 }}>
        <GlobalSearch nav={nav} />
        <NotificationBell nav={nav} />
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ width: 38, height: 38, borderRadius: "50%", background: C.signal, color: C.onSignal, boxShadow: "0 0 0 3px rgba(249,179,23,0.25)", display: "flex", alignItems: "center", justifyContent: "center", ...body, fontWeight: 700, fontSize: 12.5 }}>{initials}</div>
          <div>
            <div style={{ ...body, fontSize: 12.5, fontWeight: 700, color: HEADER.text }}>{displayName}</div>
            <div style={{ ...body, fontSize: 10.5, color: HEADER.soft }}>{roleLabel}</div>
          </div>
        </div>
      </div>
    </div>
    {showGroup && <FolderTabs dark label={groupTabs.label} tabs={groupTabs.tabs} activeId={groupTabs.activeId} onSelect={groupTabs.onSelect} />}
    {tabs && tabs.tabs.length > 0 && <FolderTabs dark label={tabs.label} tabs={tabs.tabs} activeId={tabs.activeId} onSelect={tabs.onSelect} maxVisible={tabs.maxVisible || 7} />}
    </div>
  );
}

// REAL BUG FOUND AND FIXED HERE: this search box was 100% decorative
// before -- a <span> with placeholder text, not even a real <input>,
// confirmed directly by reading the component before assuming
// anything needed building. Real debounced search across the three
// real categories the placeholder text always claimed
// ("orders, suppliers, tickets"), via the new GET /admin/search.
function GlobalSearch({ nav }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults(null);
      return;
    }
    setIsSearching(true);
    const handle = setTimeout(() => {
      searchAdmin(getStoredToken(), query.trim())
        .then((data) => { setResults(data); setIsSearching(false); })
        .catch(() => { setResults(null); setIsSearching(false); });
    }, 300);
    return () => clearTimeout(handle);
  }, [query]);

  const handleSelectOrder = (id) => { nav?.onOpenOrder(id); setQuery(""); setResults(null); setIsOpen(false); };
  const handleSelectTicket = (id) => { nav?.onOpenTicket(id); setQuery(""); setResults(null); setIsOpen(false); };
  // Real, honest scope boundary: there's no supplier detail deep-link
  // from outside SuppliersPage today (its own drill-down is local
  // component state, not lifted to the shell like orders/tickets/cases
  // are) -- navigating to the real Suppliers page is a real, useful
  // result, just not a direct deep-link into that one supplier yet.
  // REAL BUG FOUND AND FIXED HERE: this used to only navigate to the
  // whole Suppliers list page, since there was no per-supplier detail
  // view to deep-link into at all -- confirmed directly (not assumed)
  // while revisiting this exact spot. Now navigates to the real
  // specific supplier, the same way order/ticket/case results already do.
  const handleSelectSupplier = (id) => {
    nav?.onNavigateToPage("suppliers");
    nav?.onOpenSupplier(id);
    setQuery(""); setResults(null); setIsOpen(false);
  };

  const hasResults = results && (results.orders.length > 0 || results.suppliers.length > 0 || results.tickets.length > 0);

  return (
    <div style={{ position: "relative", width: 280 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, height: 40, boxSizing: "border-box", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 10, padding: "0 12px" }}>
        <Search size={15} color={C.onNavyMuted} />
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setIsOpen(true); }}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setTimeout(() => setIsOpen(false), 150)} // real delay so a click on a result registers before the dropdown closes
          placeholder="Search orders, suppliers, tickets…"
          aria-label="Search"
          data-leap-plain=""
          style={{ ...body, fontSize: 12.5, color: "#fff", border: "none", background: "none", outline: "none", width: "100%" }}
        />
      </div>
      {isOpen && query.trim().length >= 2 && (
        <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 8, boxShadow: "0 4px 16px rgba(0,0,0,0.08)", zIndex: 20, maxHeight: 360, overflowY: "auto" }}>
          {isSearching && <div style={{ ...body, fontSize: 12, color: C.muted, padding: 14 }}>Searching…</div>}
          {!isSearching && !hasResults && <div style={{ ...body, fontSize: 12, color: C.muted, padding: 14 }}>No matches.</div>}
          {!isSearching && results?.orders.map((r) => (
            <div key={`order-${r.id}`} onClick={() => handleSelectOrder(r.id)} style={{ padding: "9px 14px", cursor: "pointer", borderBottom: `1px solid ${C.line}` }}>
              <div style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.ink }}>{r.label}</div>
              <div style={{ ...body, fontSize: 11, color: C.muted }}>Order · {r.sublabel}</div>
            </div>
          ))}
          {!isSearching && results?.suppliers.map((r) => (
            <div key={`supplier-${r.id}`} onClick={() => handleSelectSupplier(r.id)} style={{ padding: "9px 14px", cursor: "pointer", borderBottom: `1px solid ${C.line}` }}>
              <div style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.ink }}>{r.label}</div>
              <div style={{ ...body, fontSize: 11, color: C.muted }}>Supplier · {r.sublabel}</div>
            </div>
          ))}
          {!isSearching && results?.tickets.map((r) => (
            <div key={`ticket-${r.id}`} onClick={() => handleSelectTicket(r.id)} style={{ padding: "9px 14px", cursor: "pointer" }}>
              <div style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.ink }}>{r.label}</div>
              <div style={{ ...body, fontSize: 11, color: C.muted }}>Ticket · {r.sublabel}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// REAL BUG FOUND AND FIXED HERE: the Bell icon in TopBar was 100%
// decorative before this -- no badge, no click handler, nothing.
// Reuses the SAME real aggregate counts the Overview page already
// computes (GET /overview) plus the same real flagged-shipments count
// the sidebar badge already uses -- no new backend endpoint needed,
// all of this data was already real and already correct, just never
// surfaced anywhere an admin would actually notice it.
function NotificationBell({ nav }) {
  const [isOpen, setIsOpen] = useState(false);
  const counts = nav?.pendingCounts || { pendingSuppliers: 0, openDisputes: 0, pendingModeration: 0, openTickets: 0, shippingCostsWaiting: 0 };
  const flaggedCount = nav?.flaggedCount || 0;
  const total = counts.pendingSuppliers + counts.openDisputes + counts.pendingModeration + counts.openTickets + flaggedCount + (counts.shippingCostsWaiting || 0) + (nav?.navCounts?.supplierChanges || 0) + (nav?.navCounts?.supplierLeads || 0);      // patch-admin-changes-waiting · patch-admin-supply-offers

  const items = [
    { count: counts.pendingSuppliers, label: "Suppliers pending review", page: "suppliers" },
    { count: nav?.navCounts?.supplierBankChanges || 0, label: "Bank account changes to approve", page: "suppliers", key: "bankChanges", focus: "bank" },      // patch-admin-changes-waiting
    { count: Math.max(0, (nav?.navCounts?.supplierChanges || 0) - (nav?.navCounts?.supplierBankChanges || 0)), label: "Document changes to approve", page: "suppliers", key: "docChanges", focus: "changes" },
    { count: nav?.navCounts?.supplierLeads || 0, label: "Offers to supply a car model", page: "suppliers", key: "supplierLeads", focus: "leads" },      // patch-admin-supply-offers
    { count: counts.openDisputes, label: "Open returns/disputes", page: "returns" },
    { count: counts.pendingModeration, label: "Products pending moderation", page: "moderation" },
    { count: counts.openTickets, label: "Open support tickets", page: "tickets" },
    { count: flaggedCount, label: "Flagged shipments", page: "flagged" },
    { count: counts.shippingCostsWaiting || 0, label: "Shipping costs to approve", page: "shippingCosts", order: counts.shippingCostsOrderId || null },      // patch-hub-checkout-fixes: opens the oldest order first
  ].filter((i) => i.count > 0);

  return (
    <div style={{ position: "relative" }}>
      <button
        onClick={() => setIsOpen((v) => !v)}
        onBlur={() => setTimeout(() => setIsOpen(false), 150)} // real delay so a click on an item registers before the dropdown closes
        aria-label="Notifications"
        style={{ position: "relative", width: 40, height: 40, boxSizing: "border-box", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 10, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}
      >
        <Bell size={17} color="#fff" />
        {total > 0 && (
          <span style={{ position: "absolute", top: -6, right: -6, background: C.red, color: "#fff", borderRadius: 999, minWidth: 18, height: 18, fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 3px" }}>
            {total > 9 ? "9+" : total}
          </span>
        )}
      </button>
      {isOpen && (
        <div style={{ position: "absolute", top: "calc(100% + 8px)", right: 0, width: 260, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 8, boxShadow: "0 4px 16px rgba(0,0,0,0.08)", zIndex: 20 }}>
          {items.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 14 }}>Nothing needs your attention right now.</div>}
          {items.map((item) => (
            <div
              key={item.key || item.page}
              onClick={() => { if (item.order) { nav?.onOpenOrder(item.order); return; } if (item.focus) setSuppliersFocus(item.focus); nav?.onNavigateToPage(item.page); }}
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", cursor: "pointer", borderBottom: `1px solid ${C.line}` }}
            >
              <span style={{ ...body, fontSize: 12.5, color: C.ink }}>{item.label}</span>
              <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.onSignal, background: C.signal, borderRadius: 999, padding: "1px 8px" }}>{item.count}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- Pages ---------------- */

// Matches the mobile app's real category IDs (see
// apps/mobile/lib/features/home/home_screen.dart kCategories) so labels
// are consistent across apps.
const CATEGORY_LABELS = {
  brake: "Brake System", engine: "Engine", electrical: "Electrical",
  filters: "Filters", suspension: "Suspension", lighting: "Lighting",
};
const CATEGORY_COLORS = [C.signal, C.torque, C.gauge, C.amber, "#7B5EA7", "#2A9D8F", "#9AA1AC"];      // 6 categories and "Other", each its own colour

// Real supplier analytics (confirmed scope, picked from a list of 10
// real options): revenue+volume over time, top-selling products,
// order status breakdown, low-stock products at a glance, and payout
// summary. Confirmed scope for the admin side: an admin picks any one
// real supplier to view, not a platform-wide aggregate -- same real
// shape as the supplier portal's own equivalent section, which shows
// this same data forced to that supplier's own account.
function SupplierAnalyticsPicker({ onSessionExpired }) {
  const nav = useContext(NavigationContext);
  const [suppliers, setSuppliers] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [analytics, setAnalytics] = useState(null);
  const [loadState, setLoadState] = useState("idle");
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    fetchSuppliers(getStoredToken())
      .then((data) => setSuppliers(Array.isArray(data) ? data : []))
      .catch((err) => {
        if (err instanceof SessionExpiredError) onSessionExpired();
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelect = (id) => {
    setSelectedId(id);
    if (!id) { setAnalytics(null); return; }
    setLoadState("loading");
    setErrorMessage(null);
    fetchSupplierAnalytics(getStoredToken(), id)
      .then((data) => { setAnalytics(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };

  const revenueTrend = analytics ? analytics.revenueAndVolume.map((d) => ({
    d: new Date(d.day).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    revenue: d.revenue,
  })) : [];

  return (
    <Card
      title="Supplier analytics"
      action={
        <select
          value={selectedId}
          onChange={(e) => handleSelect(e.target.value)}
          style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "6px 10px", fontSize: 12.5 }}
        >
          <option value="">Select a supplier…</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      }
    >
      <div style={{ padding: 16 }}>
        {loadState === "idle" && <div style={{ ...body, fontSize: 12.5, color: C.muted, textAlign: "center", padding: 20 }}>Pick a supplier above to see their analytics.</div>}
        {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted, textAlign: "center", padding: 20 }}>Loading…</div>}
        {loadState === "error" && <div style={{ ...body, fontSize: 12.5, color: C.red, textAlign: "center", padding: 20 }}>{errorMessage}</div>}
        {loadState === "ready" && analytics && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", gap: 24 }}>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, fontWeight: 600 }}>Total paid out</div>
                <div style={{ ...disp, fontSize: 22, fontWeight: 700, color: C.ink, marginTop: 2 }}>{CUR_SYM[analytics.payoutSummary.currencyCode] || "¥"}{analytics.payoutSummary.totalPaid.toFixed(2)}</div>
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, fontWeight: 600 }}>Current amount owed</div>
                <div style={{ ...disp, fontSize: 22, fontWeight: 700, color: analytics.payoutSummary.amountOwed > 0 ? C.gauge : C.ink, marginTop: 2 }}>{CUR_SYM[analytics.payoutSummary.currencyCode] || "¥"}{analytics.payoutSummary.amountOwed.toFixed(2)}</div>
              </div>
            </div>

            <div style={{ height: 180 }}>
              {revenueTrend.length === 0 ? (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", ...body, fontSize: 12.5, color: C.muted }}>No revenue in the last 30 days.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueTrend} margin={{ left: 0, right: 10, top: 6, bottom: 0 }}>
                    <CartesianGrid stroke={C.line} vertical={false} />
                    <XAxis dataKey="d" tick={{ fontSize: 11, fill: C.muted }} axisLine={{ stroke: C.line }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: C.muted }} axisLine={false} tickLine={false} width={40} />
                    <Tooltip formatter={(v) => [`¥${Number(v).toFixed(2)}`, "Revenue"]} contentStyle={{ fontSize: 12, borderRadius: 8, border: `1px solid ${C.line}` }} />
                    <Bar dataKey="revenue" fill={C.signal} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            <div style={{ display: "flex", gap: 16 }}>
              <div style={{ flex: 1 }}>
                <div style={{ ...body, fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Top-selling products</div>
                {analytics.topProducts.length === 0 && <div style={{ ...body, fontSize: 12, color: C.muted }}>No sales data yet.</div>}
                {analytics.topProducts.map((p) => (
                  <div key={p.productId} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "5px 0", borderBottom: `1px solid ${C.line}` }}>
                    <span style={{ fontWeight: 600 }}>{p.name}</span>
                    <span style={{ color: C.muted }}>{p.unitsSold} units · ¥{p.revenue.toFixed(2)}</span>
                  </div>
                ))}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ ...body, fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Order status breakdown</div>
                {analytics.statusBreakdown.map((s) => {
                  const total = analytics.statusBreakdown.reduce((sum, x) => sum + x.count, 0);
                  const pct = total > 0 ? (s.count / total) * 100 : 0;
                  return (
                    <div key={s.status} style={{ marginBottom: 8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5 }}>
                        <span style={{ textTransform: "capitalize", fontWeight: 600 }}>{s.status.replace(/_/g, " ")}</span>
                        <span style={{ color: C.muted }}>{s.count}</span>
                      </div>
                      <div style={{ height: 5, borderRadius: 3, background: C.line, overflow: "hidden", marginTop: 2 }}>
                        <div style={{ height: "100%", width: `${pct}%`, background: C.signal, borderRadius: 3 }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {analytics.lowStockProducts.length > 0 && (
              <div>
                <div style={{ ...body, fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Low-stock products</div>
                {analytics.lowStockProducts.slice(0, 6).map((p) => (
                  <div key={p.productId} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "5px 0", borderBottom: `1px solid ${C.line}` }}>
                    <span style={{ fontWeight: 600 }}>{p.name}</span>
                    <span style={{ fontWeight: 700, color: p.stockQuantity === 0 ? C.red : C.amber }}>{p.stockQuantity} / {p.lowStockThreshold}</span>
                  </div>
                ))}
                {/* Real "View all" link (new) -- closes a real gap: this
                    card previously capped at 6 with no way to see the
                    rest for a supplier with more low-stock items than
                    that, and no way to act on what's shown (no link
                    anywhere). Reuses the real supplier detail page
                    (batch 19) already built for exactly this. */}
                {analytics.lowStockProducts.length > 6 && (
                  <button
                    onClick={() => nav?.onOpenSupplier(selectedId)}
                    style={{ ...body, background: "none", border: "none", padding: "8px 0 0", fontSize: 12, fontWeight: 700, color: C.signal, cursor: "pointer" }}
                  >
                    View all {analytics.lowStockProducts.length} →
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

function OverviewPage({ onSessionExpired }) {
  const [data, setData] = useState(null);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  // The real categories (Categories page), so "Units sold by category" shows their names, not their ids.
  const [categoryNames, setCategoryNames] = useState({});
  // The redesigned Overview (approved mockup): the greeting uses the admin's name, "Needs attention" opens each page, and the 5 latest orders.
  const me = useContext(CurrentUserContext);
  const nav = useContext(NavigationContext);
  const [recent, setRecent] = useState([]);
  const loadRecent = () => fetchOrders(getStoredToken())
    .then((list) => setRecent((Array.isArray(list) ? list : []).slice().sort((x, y) => new Date(y.placedAt || 0) - new Date(x.placedAt || 0)).slice(0, 5)))
    .catch(() => {});      // not essential: the card just says "No orders yet"
  useEffect(() => { loadRecent(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(loadRecent);
  useEffect(() => {
    fetchCategories().then((list) => setCategoryNames(Object.fromEntries((Array.isArray(list) ? list : []).map((c) => [c.id, c.nameEn || c.nameZh || c.id])))).catch(() => {});
  }, []);

  useEffect(() => {
    fetchOverview(getStoredToken())
      // Whatever the server sends, the lists this page maps over always exist: a reply missing one (or an empty one) must not take the whole admin down.
      .then((d) => { setData({ totalOrders: 0, activeSuppliers: 0, pendingSuppliers: 0, openDisputes: 0, pendingModeration: 0, openTickets: 0, ordersByDay: [], topSuppliers: [], unitsByCategory: [], recentOrders: [], ...d }); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  }, [onSessionExpired]);
  useAutoRefresh(() => fetchOverview(getStoredToken())
    .then((d) => { setData({ totalOrders: 0, activeSuppliers: 0, pendingSuppliers: 0, openDisputes: 0, pendingModeration: 0, openTickets: 0, ordersByDay: [], topSuppliers: [], unitsByCategory: [], recentOrders: [], ...d });  }), { enabled: loadState === "ready" });

  if (loadState === "loading") {
    return (
      <div>
        <TopBar title="Overview" subtitle="Loading…" />
        <div style={{ padding: 24 }}><Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading dashboard…</div></Card></div>
      </div>
    );
  }
  if (loadState === "error") {
    return (
      <div>
        <TopBar title="Overview" subtitle="" />
        <div style={{ padding: 24 }}><Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>Couldn't load the overview: {errorMessage}</div></Card></div>
      </div>
    );
  }

  const dayTrend = data.ordersByDay.map(d => ({ d: new Date(d.day).toLocaleDateString(undefined, { weekday: "short" }), v: d.count }));
  const totalUnits = data.unitsByCategory.reduce((sum, c) => sum + c.units, 0);
  // Units sold by category: the real category names, the 6 that sell most, then the rest together as "Other" (each its own colour).
  const byUnits = [...data.unitsByCategory].filter((c) => c.units > 0).sort((a, b) => b.units - a.units);
  const topCategories = byUnits.slice(0, 6);
  const otherUnits = byUnits.slice(6).reduce((sum, c) => sum + c.units, 0);
  const categorySplit = [
    ...topCategories.map((c) => ({ name: categoryNames[c.category] || CATEGORY_LABELS[c.category] || c.category || "Uncategorised", units: c.units })),
    ...(otherUnits > 0 ? [{ name: `Other (${byUnits.length - 6})`, units: otherUnits }] : []),
  ].map((c, i) => ({
    ...c,
    value: totalUnits > 0 ? Math.round((c.units / totalUnits) * 100) : 0,
    color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
  }));

  // What is waiting for someone, biggest first-hand problems first: each opens its page (only pages this admin may open).
  const canOpen = (id) => !me || me.isOwner || me.allowedPages === "all" || (me.allowedPages || []).includes(id);
  const waiting = [
    { page: "returns", count: data.openDisputes, tone: "bad", title: "Returns and disputes", sub: "Awaiting your decision" },
    { page: "flagged", count: nav?.flaggedCount || 0, tone: "bad", title: "Flagged shipments", sub: "A hub found a problem" },
    { page: "moderation", count: data.pendingModeration, tone: "warn", title: "Products to moderate", sub: "New listings from suppliers" },
    { page: "suppliers", count: data.pendingSuppliers, tone: "info", title: "Suppliers to verify", sub: "Documents uploaded" },
    // patch-admin-changes-waiting: a supplier's new bank account or documents waiting for approval (opens Suppliers on that list)
    { page: "suppliers", key: "bankChanges", focus: "bank", count: nav?.navCounts?.supplierBankChanges || 0, tone: "bad", title: "Bank account changes to approve", sub: "Payouts keep going to the old account until you decide" },
    { page: "suppliers", key: "docChanges", focus: "changes", count: Math.max(0, (nav?.navCounts?.supplierChanges || 0) - (nav?.navCounts?.supplierBankChanges || 0)), tone: "warn", title: "Document changes to approve", sub: "License, address, photos…" },
    // patch-admin-supply-offers: suppliers who say they can fill a gap (opens Suppliers > Coverage gaps > Leads)
    { page: "suppliers", key: "supplierLeads", focus: "leads", count: nav?.navCounts?.supplierLeads || 0, tone: "good", title: "Offers to supply a car model", sub: `Suppliers say they can fill a gap${nav?.navCounts?.supplierLeadsOldestAt ? ` · oldest ${offerAge(nav.navCounts.supplierLeadsOldestAt)}` : ""}` },
    { page: "tickets", count: data.openTickets, tone: "warn", title: "Support tickets", sub: "Buyers waiting for an answer" },
    { page: "shippingCosts", order: data.shippingCostsOrderId || null, count: data.shippingCostsWaiting || 0, tone: "warn", title: "Shipping costs to approve", sub: data.shippingCostsOrderId ? "Hubs sent new costs · opens the oldest order" : "Hubs sent new costs" },
  ].filter((w) => w.count > 0 && canOpen(w.page));
  const waitingTotal = waiting.reduce((s, w) => s + w.count, 0);
  const TONE = { bad: { bg: C.redBg, fg: C.redInk }, warn: { bg: C.amberBg, fg: C.amberInk }, info: { bg: C.torqueBg, fg: C.torqueInk }, good: { bg: C.gaugeBg, fg: C.gaugeInk } };      // patch-admin-supply-offers: + good
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  // patch-overview-compact: the admin's whole name as saved ("Mr. Ahmed Al-Harbi"), not only its first word
  const fullName = String(me?.name || "").trim().replace(/\s+/g, " ");
  const todayLabel = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const maxDay = Math.max(1, ...dayTrend.map((d) => d.v));
  const maxSupplier = Math.max(1, ...data.topSuppliers.map((s) => s.orderCount));
  const label11 = { ...body, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted };

  return (
    <div>
      <TopBar title="Overview" subtitle="Real counts across the platform, refreshed by themselves" />
      <div style={{ padding: "14px 18px 24px", display: "flex", flexDirection: "column", gap: 12 }}>
        <HiddenProductsBox onSessionExpired={onSessionExpired} />      {/* patch-category-visibility */}
        {/* the greeting: what to start with */}
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={label11}>{todayLabel}</div>
            <div data-testid="overview-greeting" style={{ ...disp, fontSize: 22, lineHeight: "28px", fontWeight: 800, letterSpacing: "-0.02em", color: C.ink, marginTop: 2 }}>{fullName ? `${greeting}, ${fullName}` : greeting}</div>
          </div>
          {waiting.length > 0 && (
            <button type="button" onClick={() => (waiting[0].order ? nav?.onOpenOrder(waiting[0].order) : nav?.onNavigateToPage(waiting[0].page))}
              style={{ ...body, display: "inline-flex", alignItems: "center", gap: 8, height: 36, padding: "0 16px", borderRadius: 10, border: "none", background: C.signal, color: C.onSignal, fontSize: 13.5, fontWeight: 800, cursor: "pointer", boxShadow: SHADOW.goldRaised }}>
              Open {waiting[0].title.toLowerCase()} <ChevronRight size={16} />
            </button>
          )}
        </div>

        {/* the key numbers as small charts (approved picture): sales split, orders, tickets, what suppliers are owed; then a strip of four more */}
        {(() => {
          const usd0 = (n) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
          const cny0 = (n) => `¥${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
          const num = (n) => Number(n || 0).toLocaleString();
          const card = (navy, onClick) => ({
            role: onClick ? "button" : undefined, tabIndex: onClick ? 0 : undefined, onClick: onClick || undefined,
            onKeyDown: onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined,
            style: { position: "relative", overflow: "hidden", minWidth: 0, borderRadius: 12, padding: "12px 14px", cursor: onClick ? "pointer" : "default",
              background: navy ? `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})` : C.card, border: `1px solid ${navy ? C.navyDeep : C.line}`,
              boxShadow: navy ? SHADOW.navyRaised : SHADOW.card, color: navy ? "#fff" : C.ink },
          });
          const lbl = (navy) => ({ ...body, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: navy ? C.signal : C.muted });
          const big = { ...mono, fontSize: 21, fontWeight: 700, letterSpacing: "-0.02em", marginTop: 3, whiteSpace: "nowrap" };
          const sub = (navy) => ({ ...body, fontSize: 11.5, fontWeight: 600, color: navy ? C.onNavyMuted : C.muted, marginTop: 1 });
          const legend = (parts, fmt, navy) => (
            <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
              {parts.map((p) => (
                <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 7, ...body, fontSize: 11.5 }}>
                  <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 3, background: p.color, flexShrink: 0 }} />
                  <span style={{ flex: 1, color: navy ? "#C9D6E0" : "#3B4350" }}>{p.name}</span>
                  <b style={{ ...mono, fontSize: 12 }}>{fmt(p.value)}</b>
                </div>
              ))}
            </div>
          );
          const head = (navy, label, value, note, parts) => (
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
              <div style={{ minWidth: 0 }}>
                <div style={lbl(navy)}>{label}</div>
                <div style={big}>{value}</div>
                {note && <div style={sub(navy)}>{note}</div>}
              </div>
              {parts && <MiniDonut parts={parts} dark={navy} label={label} size={64} width={10} />}
            </div>
          );
          const ss = data.salesSplit;
          const salesParts = ss ? [
            { name: "Supplier price", value: ss.supplierUsd, color: "#DCE6EE" },
            { name: "Leap's markup and fees", value: ss.markupUsd, color: C.signal },
            { name: "Shipping", value: ss.shippingUsd, color: "#5FA0C8" },
          ] : null;
          const os = data.orderSplit;
          const orderParts = os ? [
            { name: "Completed", value: os.completed, color: C.gauge },
            { name: "In progress", value: os.inProgress, color: C.torque },
            { name: "Returned", value: os.returned, color: C.amber },
            { name: "Cancelled", value: os.cancelled, color: C.red },
          ] : null;
          const ts = data.ticketSplit;
          const ticketParts = ts ? [
            { name: "Open", value: ts.open, color: C.red },
            { name: "In progress", value: ts.inProgress, color: C.amber },
            { name: "Resolved", value: ts.resolved, color: C.gauge },
          ] : null;
          const top = Array.isArray(data.owedTop) ? data.owedTop : [];
          const topMax = Math.max(1, ...top.map((t) => t.amountCny));
          // patch-overview-compact: each supplier's amount in their own currency
          const own = (n, cur) => `${({ SAR: "SAR ", TRY: "₺" })[cur] || "¥"}${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
          const byCur = data.owedByCurrency || {};
          const otherCur = Object.keys(byCur).filter((c) => c !== "CNY" && byCur[c] > 0);
          const lostPct = os && os.total > 0 ? Math.round(((os.returned + os.cancelled) / os.total) * 1000) / 10 : null;
          const strip = [
            typeof data.totalProfitUsd === "number" ? { label: "Total profit", value: usd0(data.totalProfitUsd), page: "profits" } : null,
            { label: "Active suppliers", value: num(data.activeSuppliers), page: "suppliers" },
            { label: "Open disputes", value: num(data.openDisputes), page: "returns" },
            typeof data.totalProducts === "number" ? { label: "Total products", value: num(data.totalProducts), page: "allProducts", note: `${num(data.liveProducts)} live` } : null,
            typeof data.totalBuyers === "number" ? { label: "Buyers", value: num(data.totalBuyers), page: "buyers", note: `${num(data.newBuyers7d)} new this week` } : null,      // patch-overview-compact
            data.avgOrderUsd30d != null ? { label: "Avg. order", value: `$${Number(data.avgOrderUsd30d).toLocaleString(undefined, { maximumFractionDigits: 1 })}`, page: "orders", note: "last 30 days" } : null,
          ].filter(Boolean);
          return (
            <>
              <div data-testid="overview-kpis" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 12, alignItems: "stretch" }}>
                {ss && (
                  <div {...card(true, canOpen("profits") ? () => nav?.onNavigateToPage("profits") : null)}>
                    <span aria-hidden="true" style={{ position: "absolute", inset: "0 0 55% 0", background: "linear-gradient(180deg, rgba(255,255,255,0.08), rgba(255,255,255,0))", pointerEvents: "none" }} />
                    <div style={{ position: "relative" }}>
                      {head(true, "Total sales", usd0(ss.salesUsd), `${num(os ? os.total - os.cancelled : data.totalOrders)} orders`, salesParts)}
                      {legend(salesParts, usd0, true)}
                    </div>
                  </div>
                )}
                <div {...card(true, canOpen("orders") ? () => nav?.onNavigateToPage("orders") : null)}>
                  {head(true, "Total orders", data.totalOrders.toLocaleString(), lostPct != null ? `${lostPct}% returned or cancelled` : null, orderParts)}
                  {orderParts && legend(orderParts, num, true)}
                </div>
                <div {...card(true, canOpen("tickets") ? () => nav?.onNavigateToPage("tickets") : null)}>
                  {head(true, ts ? "Support tickets" : "Open tickets", ts ? num(ts.total) : data.openTickets.toLocaleString(), ts ? `${num(ts.open + ts.inProgress)} waiting for an answer` : null, ticketParts)}
                  {ticketParts && legend(ticketParts, num, true)}
                </div>
                {typeof data.owedToSuppliersUsd === "number" ? (      // patch-owed-usd: the total in US dollars at today's rate, each supplier in their own currency
                  <div {...card(true, canOpen("payouts") ? () => nav?.onNavigateToPage("payouts") : null)}>
                    {head(true, "Owed to suppliers", `≈ ${usd0(data.owedToSuppliersUsd)}`,
                      [data.suppliersOwed ? `${data.suppliersOwed} to pay now` : "Nothing due now", data.notDueToSuppliersUsd ? `≈ ${usd0(data.notDueToSuppliersUsd)} not due yet` : null].filter(Boolean).join(" · "))}
                    {Object.keys(byCur).length > 0 && <div style={{ ...mono, fontSize: 11, color: C.onNavyMuted, marginTop: 2 }}>{Object.keys(byCur).filter((c) => byCur[c] > 0).map((c) => own(byCur[c], c)).join(" + ")}{(data.owedNoRate || []).length ? ` · ${data.owedNoRate.join(", ")} has no rate yet` : ""}</div>}
                    {top.length === 0 && <div style={{ ...body, fontSize: 12, color: C.onNavyMuted, marginTop: 10 }}>No supplier is owed anything right now.</div>}
                    {top.slice(0, 4).map((t) => (
                      <div key={t.supplierId} style={{ marginTop: 8 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, ...body, fontSize: 11.5 }}>
                          <span style={{ color: "#C9D6E0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.name}</span>
                          <span style={{ whiteSpace: "nowrap" }}><b style={{ ...mono, fontSize: 11.5 }}>{own(t.amount, t.currencyCode)}</b>{typeof t.amountUsd === "number" && <span style={{ ...mono, fontSize: 11, color: C.onNavyMuted }}> ≈ {usd0(t.amountUsd)}</span>}</span>
                        </div>
                        <div style={{ height: 5, borderRadius: 3, background: "rgba(255,255,255,0.12)", marginTop: 4 }}><div style={{ width: `${top[0].amountUsd > 0 ? Math.max(4, Math.round(((t.amountUsd || 0) / top[0].amountUsd) * 100)) : 0}%`, height: "100%", borderRadius: 3, background: C.signal }} /></div>
                      </div>
                    ))}
                    <div style={{ ...body, fontSize: 10.5, color: C.onNavyMuted, marginTop: 10 }}>USD at today's rate</div>
                  </div>
                ) : typeof data.owedToSuppliersCny === "number" && (
                  <div {...card(true, canOpen("payouts") ? () => nav?.onNavigateToPage("payouts") : null)}>
                    {head(true, "Owed to suppliers", `${otherCur.length ? "≈ " : ""}${cny0(data.owedToSuppliersCny)}`,
                      [data.suppliersOwed ? `${data.suppliersOwed} to pay now` : "Nothing due now", otherCur.length ? `incl. ${otherCur.map((c) => own(byCur[c], c)).join(" + ")}` : null, data.notDueToSuppliersCny ? `${cny0(data.notDueToSuppliersCny)} not due yet` : null].filter(Boolean).join(" · "), null)}
                    {top.length === 0 && <div style={{ ...body, fontSize: 12, color: C.onNavyMuted, marginTop: 10 }}>No supplier is owed anything right now.</div>}
                    {top.slice(0, 4).map((t) => (
                      <div key={t.supplierId} style={{ marginTop: 6 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, ...body, fontSize: 11.5 }}>
                          <span style={{ color: "#C9D6E0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.name}</span>
                          <b style={{ ...mono, fontSize: 11.5 }}>{t.currencyCode ? own(t.amount, t.currencyCode) : cny0(t.amountCny)}</b>
                        </div>
                        <div style={{ height: 5, borderRadius: 999, background: "rgba(255,255,255,0.12)", marginTop: 3, overflow: "hidden" }}>
                          <div style={{ width: `${Math.max(3, Math.round((t.amountCny / topMax) * 100))}%`, height: "100%", borderRadius: 999, background: C.signal }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div data-testid="overview-strip" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
                {strip.map((m) => {
                  const go = canOpen(m.page) ? () => nav?.onNavigateToPage(m.page) : null;
                  return (
                    <div key={m.label} {...card(true, go)} style={{ ...card(true, go).style, padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                      <span style={{ minWidth: 0 }}>
                        <span style={{ ...lbl(true), display: "block" }}>{m.label}</span>
                        {m.note && <span style={{ ...sub(true), display: "block" }}>{m.note}</span>}
                      </span>
                      <span style={{ ...mono, fontSize: 18, fontWeight: 700, whiteSpace: "nowrap" }}>{m.value}</span>
                    </div>
                  );
                })}
              </div>
            </>
          );
        })()}

        {/* patch-overview-compact (view B): three columns. Left: orders per day and units by category; middle: recent orders and top suppliers;
            right: what needs attention. The columns stretch to the same height. */}
        <div data-testid="overview-columns" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.05fr) minmax(0, 1.25fr) minmax(0, 0.9fr)", gap: 12, alignItems: "stretch" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
          <Card title="Orders per day (last 7 days)" style={{ minWidth: 0, boxSizing: "border-box" }}>
            <div style={{ padding: "10px 14px 8px" }}>
              {dayTrend.every((d) => d.v === 0) ? (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 130, ...body, fontSize: 12.5, color: C.muted }}>No orders in the last 7 days.</div>
              ) : (
                <>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 10, height: 130, borderBottom: `1px solid ${C.line}` }}>
                    {dayTrend.map((d, i) => {
                      const today = i === dayTrend.length - 1;
                      return (
                        <div key={i} title={`${d.d}: ${d.v} orders`} style={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: 6 }}>
                          <span style={{ ...mono, fontSize: 12, fontWeight: today ? 700 : 500, color: today ? C.ink : C.muted }}>{`${d.v}`}&#8203;</span>
                          <div style={{ width: "100%", maxWidth: 34, height: `${Math.max(3, Math.round((d.v / maxDay) * 104))}px`, borderRadius: "6px 6px 0 0", background: today ? C.signal : C.navySoft, boxShadow: today ? SHADOW.goldRaised : "none" }} />
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ display: "flex", gap: 10, paddingTop: 5 }}>
                    {dayTrend.map((d, i) => <span key={i} style={{ flex: 1, textAlign: "center", ...body, fontSize: 12, fontWeight: i === dayTrend.length - 1 ? 700 : 500, color: i === dayTrend.length - 1 ? C.ink : C.muted }}>{i === dayTrend.length - 1 ? "Today" : d.d}</span>)}
                  </div>
                </>
              )}
            </div>
          </Card>

          <Card title="Units sold by category" style={{ minWidth: 0, flex: 1, boxSizing: "border-box" }}>
            {categorySplit.length === 0 ? (
              <div style={{ padding: 32, textAlign: "center", ...body, fontSize: 12.5, color: C.muted }}>No sales data yet.</div>
            ) : (
              <div style={{ padding: "10px 14px", display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ width: 96, height: 96, flexShrink: 0 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={categorySplit} dataKey="value" innerRadius={28} outerRadius={46} paddingAngle={2}>
                        {categorySplit.map((c, i) => <Cell key={i} fill={c.color} />)}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1, minWidth: 0 }}>
                  {categorySplit.map(c => (
                    <div key={c.name} style={{ display: "flex", alignItems: "center", gap: 7 }}>
                      <div style={{ width: 8, height: 8, borderRadius: 2, background: c.color }} />
                      <span style={{ ...body, fontSize: 12, color: C.ink }}>{c.name}</span>
                      <span style={{ ...mono, fontSize: 12, color: C.muted, marginLeft: "auto", paddingLeft: 10 }}>{c.value}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
          <Card title="Recent orders" style={{ minWidth: 0, flex: 1, boxSizing: "border-box" }} action={canOpen("orders") ? <button type="button" onClick={() => nav?.onNavigateToPage("orders")} style={{ ...body, border: "none", background: "transparent", color: C.torque, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>See all orders</button> : null}>
            {recent.length === 0 ? (
              <div style={{ padding: 32, textAlign: "center", ...body, fontSize: 12.5, color: C.muted }}>No orders yet.</div>
            ) : (
              <div>
                <table data-fit="patch-overview-compact: the table fits its column" style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
                  <thead><tr><Th>Order</Th><Th>Buyer</Th><Th>Status</Th><Th align="right">Total</Th></tr></thead>
                  <tbody>
                    {recent.slice(0, 4).map((o) => {
                      const meta = getHubStatusMeta(o.hubStatus);
                      return (
                        <tr key={o.id} onClick={() => nav?.onOpenOrder(o.id)} style={{ cursor: "pointer" }}>
                          <Td><span style={{ ...mono, fontWeight: 700 }}>{o.id}</span><span style={{ display: "block", fontSize: 12, color: C.muted }}>{o.placedAt ? new Date(o.placedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}</span></Td>
                          <Td><BuyerWithFlag delivery={o.delivery}>{o.buyerName || (o.guestEmail ? `Guest · ${o.guestEmail}` : "—")}</BuyerWithFlag></Td>
                          <Td>{o.hubStatus ? <Badge label={meta.label} color={meta.color} bg={meta.bg} /> : <span style={{ color: C.muted }}>Waiting for supplier</span>}</Td>
                          <Td align="right" style={{ ...mono, fontWeight: 700 }}>{Number(o.total).toFixed(2)} {o.currencyCode}</Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Top suppliers by order volume" style={{ minWidth: 0, flex: 1, boxSizing: "border-box" }}>
            {data.topSuppliers.length === 0 ? (
              <div style={{ padding: 32, textAlign: "center", ...body, fontSize: 12.5, color: C.muted }}>No orders yet.</div>
            ) : (
              <div style={{ padding: "10px 14px 12px", display: "flex", flexDirection: "column", gap: 9 }}>
                {data.topSuppliers.map((s) => (
                  <div key={s.id}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, ...body, fontSize: 12.5 }}>
                      <b style={{ color: C.ink, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</b>
                      <span style={{ ...mono, fontWeight: 700, color: C.ink }}>{s.orderCount}</span>
                    </div>
                    <div style={{ height: 6, borderRadius: 999, background: C.surfaceHigh, marginTop: 4, overflow: "hidden" }}>
                      <div style={{ width: `${Math.round((s.orderCount / maxSupplier) * 100)}%`, height: "100%", borderRadius: 999, background: C.navy }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
          </div>
          <Card style={{ minWidth: 0, height: "100%", boxSizing: "border-box" }} title="Needs attention" action={waitingTotal > 0 ? <Badge label={`${waitingTotal} waiting`} color={C.amber} bg={C.amberBg} /> : null}>
            <div style={{ padding: "4px 20px 8px" }}>
              {waiting.length === 0 && <div style={{ ...body, fontSize: 13, color: C.muted, padding: "20px 0", textAlign: "center" }}>Nothing needs your attention right now.</div>}
              {waiting.map((w, i) => (
                <button key={w.key || w.page} type="button" onClick={() => { if (w.order) { nav?.onOpenOrder(w.order); return; } if (w.focus) setSuppliersFocus(w.focus); nav?.onNavigateToPage(w.page); }}
                  style={{ ...body, width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "9px 0", border: "none", borderBottom: i === waiting.length - 1 ? "none" : `1px solid ${C.line}`, background: "transparent", cursor: "pointer", textAlign: "left" }}>
                  <span aria-hidden="true" style={{ minWidth: 34, height: 26, padding: "0 8px", boxSizing: "border-box", borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center", ...mono, fontSize: 12.5, fontWeight: 700, background: TONE[w.tone].bg, color: TONE[w.tone].fg }}>{`${w.count}`}&#8203;</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: C.ink }}>{w.title} ({w.count})</span>
                    <span style={{ display: "block", fontSize: 12.5, color: C.muted }}>{w.sub}</span>
                  </span>
                  <ChevronRight size={16} color={C.muted} />
                </button>
              ))}
            </div>
          </Card>
        </div>
        <div style={{ minWidth: 0 }}>
            <SupplierAnalyticsPicker onSessionExpired={onSessionExpired} />
        </div>
      </div>
    </div>
  );
}

// A small ring chart for the Overview's key numbers: one coloured arc per part, in order, clockwise from the top.
function MiniDonut({ parts, size = 96, width = 14, dark = false, label = "" }) {
  const r = (size - width) / 2;
  const c = 2 * Math.PI * r;
  const total = parts.reduce((s, p) => s + Math.max(0, Number(p.value) || 0), 0);
  let offset = 0;
  const shown = parts.filter((p) => Number(p.value) > 0);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${parts.map((p) => `${p.name} ${p.value}`).join(", ")}`} style={{ flexShrink: 0 }}>
      <circle r={r} cx={size / 2} cy={size / 2} fill="none" stroke={dark ? "rgba(255,255,255,0.12)" : "#EEF1F4"} strokeWidth={width} />
      {total > 0 && shown.map((p) => {
        const len = (c * Number(p.value)) / total;
        const gap = shown.length > 1 ? Math.min(2, len / 2) : 0;
        const arc = (
          <circle key={p.name} r={r} cx={size / 2} cy={size / 2} fill="none" stroke={p.color} strokeWidth={width}
            strokeDasharray={`${Math.max(0, len - gap)} ${c - Math.max(0, len - gap)}`} strokeDashoffset={-offset} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        );
        offset += len;
        return arc;
      })}
    </svg>
  );
}

function AttentionRow(
{ icon: Icon, color, text, sub, last }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", borderBottom: last ? "none" : `1px solid ${C.line}` }}>
      <div style={{ width: 32, height: 32, borderRadius: 8, background: `${color}18`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <Icon size={15} color={color} />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ ...body, fontSize: 12.5, fontWeight: 600, color: C.ink }}>{text}</div>
        <div style={{ ...body, fontSize: 11, color: C.muted }}>{sub}</div>
      </div>
      <ChevronRight size={15} color={C.muted} />
    </div>
  );
}

// ---------------------------------------------------------------- Orders: the refused orders, and the ones nobody answered in 24 hours (a supplier answers a NEW order: accept or refuse)
const cny2 = (n) => `¥${Number(n).toFixed(2)}`;
// Orders > Rules: the flow of a pending order, step by step, with what happens at each step set right there (confirmed with the person via mockup).
// The system follows it by itself; the panel on the right says it in plain words and shows the longest wait.
function NoAnswerRulesCard({ onSessionExpired }) {
  const [rules, setRules] = useState(null);
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState(null);
  const [waitingNow, setWaitingNow] = useState([]);      // orders waiting for their supplier's answer (step 1 preview)
  const [confirming, setConfirming] = useState(false);
  const loadWaiting = () => fetchWaitingOrders(getStoredToken()).then(setWaitingNow).catch(() => setWaitingNow([]));
  useEffect(() => { fetchNoAnswerRules(getStoredToken()).then((r) => { setRules(r); setDraft(r); }).catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setState(err.message); }); loadWaiting(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!draft) return state ? <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red, marginBottom: 8 }}>{state}</div> : <Card><div style={{ padding: 24, ...body, fontSize: 13, color: C.muted }}>Loading the rules…</div></Card>;
  const keys = ["waitHours", "remindEveryHours", "onRefuse", "maxResends", "pickBy", "maxPriceIncreasePct", "ifTooDear", "newSupplierMode", "refundMode", "notifyMode", "summaryHour", "onLonger", "onShorter", "shorterMinHours", "tellSupplierDeadline"];
  const changed = keys.some((k) => String(draft[k]) !== String(rules[k]));
  const set = (k, v) => { setDraft((d) => ({ ...d, [k]: v })); setState(null); };
  const chip = (k, v, label, red) => (
    <button key={String(v)} type="button" onClick={() => set(k, v)} style={{ ...body, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "5px 11px", cursor: "pointer", color: draft[k] === v ? "#fff" : C.ink, background: draft[k] === v ? (red ? C.red : C.navy) : "#fff", border: `1px solid ${draft[k] === v ? (red ? C.red : C.navy) : C.line}` }}>{label}</button>
  );
  const num = (k, min, max, step = 1) => <input type="number" min={min} max={max} step={step} value={draft[k]} onChange={(e) => set(k, e.target.value === "" ? "" : Number(e.target.value))} style={{ ...body, width: 60, fontSize: 12.5, fontWeight: 800, border: `1px solid ${C.line}`, borderRadius: 6, padding: "4px 6px", textAlign: "center" }} />;
  const hint = (t) => <span style={{ ...body, fontSize: 11.5, color: C.muted }}>{t}</span>;
  const ctl = (label, content) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "7px 0", borderTop: `1px dashed ${C.line}`, ...body, fontSize: 12.5 }}>
      <b style={{ minWidth: 230 }}>{label}</b>{content}
    </div>
  );
  const branch = (tone, title, content) => {
    const t = { g: ["#9ed9b7", "#f3fbf6"], r: ["#f2b8b2", "#fff6f5"], y: ["#f6d58c", "#fffaf0"] }[tone];
    return <div style={{ border: `1.5px solid ${t[0]}`, background: t[1], borderRadius: 10, padding: "8px 10px", ...body, fontSize: 12 }}><b style={{ display: "block", fontSize: 12.5, marginBottom: 4 }}>{title}</b>{content}</div>;
  };
  const tagGo = (t) => <span style={{ display: "inline-block", marginTop: 4, fontSize: 11, fontWeight: 800, color: C.ink, background: C.signal, borderRadius: 6, padding: "1px 7px" }}>{t}</span>;
  const tagEnd = (t) => <span style={{ display: "inline-block", marginTop: 4, fontSize: 11, fontWeight: 800, color: "#fff", background: C.gauge, borderRadius: 6, padding: "1px 7px" }}>{t}</span>;
  const step = (n, title, desc, children, last) => (
    <div style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: 12 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ width: 34, height: 34, borderRadius: "50%", background: C.navy, color: C.signal, fontWeight: 900, display: "grid", placeItems: "center", ...body }}>{n}</div>
        {!last && <div style={{ width: 3, flex: 1, background: C.line, margin: "4px 0" }} />}
      </div>
      <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 14px", marginBottom: 12 }}>
        <div style={{ ...body, fontSize: 14.5, fontWeight: 800 }}>{title}</div>
        <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 8 }}>{desc}</div>
        {children}
      </div>
    </div>
  );
  const w = Math.min(72, Math.max(1, Number(draft.waitHours) || 24));
  const every = Math.min(12, Math.max(1, Number(draft.remindEveryHours) || 4));
  const marks = []; for (let h = every; h < w; h += every) marks.push(h);
  const firstWait = w * (1 + (Number(draft.maxResends) || 0));
  // What the new answer time does to the orders already waiting (same sums as the API when saving).
  const timeDiff = w - Number(rules.waitHours);
  const minLeft = Math.min(12, Math.max(1, Number(draft.shorterMinHours) || 2));
  const afterSave = (iso) => {
    const by = new Date(iso).getTime();
    if (timeDiff > 0 && draft.onLonger === "all") return by + timeDiff * 3600000;
    if (timeDiff < 0 && draft.onShorter === "all") return Math.max(by + timeDiff * 3600000, Math.min(by, Date.now() + minLeft * 3600000));
    return by;
  };
  const preview = waitingNow.map((o) => ({ ...o, after: afterSave(o.respondBy) }));
  const movedCount = preview.filter((o) => o.after !== new Date(o.respondBy).getTime()).length;
  const fmtLeft = (ms) => { if (!(ms > 0)) return "Overdue"; const m = Math.floor(ms / 60000); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`; };
  const leftColor = (ms, hours) => { const f = ms / (Math.max(1, hours) * 3600000); return !(ms > 0) ? "#3d0707" : f > 0.5 ? "#17663a" : f > 0.1 ? "#d92d20" : "#7a0f0f"; };
  const changeLine = timeDiff === 0 ? null : movedCount === 0
    ? <>The <b>{waitingNow.length}</b> order{waitingNow.length === 1 ? "" : "s"} waiting now keep{waitingNow.length === 1 ? "s" : ""} {waitingNow.length === 1 ? "its" : "their"} deadline; only new orders get <b>{w} h</b>.</>
    : timeDiff > 0 ? <><b>{movedCount}</b> order{movedCount === 1 ? "" : "s"} waiting now get{movedCount === 1 ? "s" : ""} <b>{timeDiff} h more</b>{draft.tellSupplierDeadline ? "; their suppliers are told" : ""}.</>
    : <><b>{movedCount}</b> order{movedCount === 1 ? "" : "s"} waiting now get{movedCount === 1 ? "s" : ""} <b>less time</b> (up to {-timeDiff} h, never under {minLeft} h left){draft.tellSupplierDeadline ? "; their suppliers are told" : ""}.</>;
  const plain = [
    <>The supplier has <b>{w} h</b> to answer, with a reminder every <b>{every} h</b>.</>,
    ...(changeLine ? [changeLine] : []),
    draft.onRefuse === "move" ? <>If the supplier <b>refuses</b>, the order goes straight to step 4.</> : <>If the supplier <b>refuses</b>, you decide.</>,
    Number(draft.maxResends) ? <>No answer: sent back to the same supplier <b>{draft.maxResends}×</b> ({w} h each).</> : <>No answer: <b>not</b> sent back; straight to step 4.</>,
    <>Then moved to the {draft.pickBy === "price" ? <b>cheapest</b> : <>supplier with <b>most stock</b></>} with the same OEM number, if at most <b>{draft.maxPriceIncreasePct}%</b> dearer{draft.ifTooDear === "move_anyway" ? "; if all are dearer, to the cheapest anyway" : "; if all are dearer, cancelled"}.</>,
    draft.newSupplierMode === "same" ? <>The new supplier gets the same {w} h and steps.</> : <>The new supplier gets one try of {w} h, then step 5.</>,
    <>Nobody can take it: cancelled and {draft.refundMode === "auto" ? <b>refunded automatically</b> : <b>you refund by hand</b>}.</>,
    draft.notifyMode === "each" ? <>You are told at every step.</> : draft.notifyMode === "daily" ? <>You get one summary a day at <b>{String(draft.summaryHour).padStart(2, "0")}:00</b>; failures at once.</> : <>You are told only when something fails.</>,
  ];
  const save = async () => {
    setConfirming(false);
    setState("Saving…");
    try {
      const payload = Object.fromEntries(keys.map((k) => [k, ["waitHours", "remindEveryHours", "maxResends", "maxPriceIncreasePct", "summaryHour"].includes(k) ? Number(draft[k]) : draft[k]]));
      payload.summaryTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Riyadh";
      payload.shorterMinHours = Number(draft.shorterMinHours);
      payload.tellSupplierDeadline = draft.tellSupplierDeadline !== false;
      const r = await saveNoAnswerRules(getStoredToken(), payload); setRules(r); setDraft(r);
      setState(r.ordersChanged ? `Saved. ${r.ordersChanged} waiting order${r.ordersChanged === 1 ? "" : "s"} got a new deadline.` : "Saved.");
      loadWaiting();
    } catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setState(err.message); }
  };
  return (
    <div data-testid="no-answer-rules" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: 18, alignItems: "start" }}>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <span style={{ ...disp, fontSize: 17, fontWeight: 800 }}>How a pending order works</span>
          <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.gauge, background: "#e3f6ea", borderRadius: 999, padding: "3px 10px" }}>● Fully automatic</span>
        </div>
        {step(1, "The buyer places the order", "Each supplier gets its own part; the stock is set aside.", <>
          {ctl("Supplier has to answer within", <>{num("waitHours", 1, 72)} hours {hint(`(1 to 72) · now saved: ${rules.waitHours} hours`)}</>)}
          <div data-testid="answer-time-change" style={{ border: "1.5px dashed #9ed9b7", background: "#f6fcf8", borderRadius: 10, padding: "4px 10px", marginTop: 6 }}>
            {ctl("If you make it longer", [chip("onLonger", "all", "Orders already waiting get the extra time too"), chip("onLonger", "new", "Only new orders")])}
            {ctl("If you make it shorter", <>{chip("onShorter", "new", "Only new orders (orders waiting keep their deadline)")}{chip("onShorter", "all", "Orders waiting too, but leave at least")}{draft.onShorter === "all" && <>{num("shorterMinHours", 1, 12)} hour(s)</>}</>)}
            {ctl("Tell the supplier when its deadline changes", <>{chip("tellSupplierDeadline", true, "Yes")}{chip("tellSupplierDeadline", false, "No")} {hint("(Chinese and English, in the portal)")}</>)}
          </div>
          <div data-testid="answer-time-preview" style={{ marginTop: 10, border: `1px solid ${C.line}`, borderRadius: 10, overflow: "hidden" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 10px", background: "#f4f6f9", ...body, fontSize: 12.5 }}>
              <b>Orders waiting right now ({waitingNow.length})</b>{hint(timeDiff === 0 ? "change the hours to see the effect" : "countdown now → after saving")}
            </div>
            {waitingNow.length === 0 ? <div style={{ padding: "10px", ...body, fontSize: 12, color: C.muted }}>No order is waiting for a supplier's answer, so a new time only affects new orders.</div> : (
              <table style={{ width: "100%", borderCollapse: "collapse", ...body, fontSize: 12 }}>
                <thead><tr style={{ color: C.muted, textAlign: "left" }}><th style={{ padding: "5px 10px", fontWeight: 700 }}>Order</th><th style={{ fontWeight: 700 }}>Supplier</th><th style={{ fontWeight: 700 }}>Now</th><th style={{ fontWeight: 700 }}>After saving</th></tr></thead>
                <tbody>{preview.slice(0, 8).map((o) => {
                  const nowMs = new Date(o.respondBy).getTime() - Date.now(); const afterMs = o.after - Date.now(); const moved = o.after !== new Date(o.respondBy).getTime();
                  return (
                    <tr key={o.subOrderId} style={{ borderTop: `1px solid ${C.line}` }}>
                      <td style={{ padding: "5px 10px", fontWeight: 700 }}>{o.orderId}</td>
                      <td>{o.supplierName}</td>
                      <td style={{ color: leftColor(nowMs, Number(rules.waitHours)), fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{fmtLeft(nowMs)}</td>
                      <td style={{ color: moved ? leftColor(afterMs, w) : C.muted, fontWeight: moved ? 800 : 500, fontVariantNumeric: "tabular-nums" }}>{moved ? `${fmtLeft(afterMs)} (${afterMs > nowMs ? "+" : "−"}${fmtLeft(Math.abs(afterMs - nowMs))})` : "no change"}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            )}
            {preview.length > 8 && <div style={{ padding: "5px 10px", ...body, fontSize: 11.5, color: C.muted, borderTop: `1px solid ${C.line}` }}>+ {preview.length - 8} more</div>}
          </div>
        </>)}
        {step(2, "Waiting for the supplier's answer", "The supplier hub shows the time left.", <>
          {ctl("Remind the supplier every", <>{num("remindEveryHours", 1, 12)} hours {hint("(1 to 12)")}</>)}
          <div style={{ display: "flex", margin: "8px 0 2px", ...body, fontSize: 10.5, color: C.muted }}>
            {[0, ...marks.slice(0, 8)].map((h) => <div key={h} style={{ flex: 1, textAlign: "center", borderTop: `3px solid ${C.signal}`, paddingTop: 4 }}>{h} h<br />{h === 0 ? "order" : "reminder"}</div>)}
            {marks.length > 8 && <div style={{ flex: 1, textAlign: "center", borderTop: `3px solid ${C.signal}`, paddingTop: 4 }}>…</div>}
            <div style={{ flex: 1, textAlign: "center", borderTop: `3px solid ${C.red}`, paddingTop: 4, color: C.red, fontWeight: 800 }}>{w} h<br />time is up</div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 8 }}>
            {branch("g", "✓ Accepts", <>Normal order: ship to the hub, inspection, delivery.<br />{tagEnd("Normal order ✓")}</>)}
            {branch("r", "✕ Refuses (with a reason)", <>Then:<div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>{chip("onRefuse", "move", "Move to another supplier (step 4)")}{chip("onRefuse", "ask", "Ask me")}</div></>)}
            {branch("y", "… No answer in time", tagGo("Go to step 3 ↓"))}
          </div>
        </>)}
        {step(3, "No answer: send back to the same supplier", "Each time with the same answer time and reminders. Shown in Refused → ↻ Working on it.",
          ctl("Send back", <>{[0, 1, 2, 3].map((n) => chip("maxResends", n, String(n)))} {hint("time(s), then step 4")}</>))}
        {step(4, "Move to another supplier", "Same OEM number and enough stock; never back to a supplier that left or refused this order. The buyer keeps the price.", <>
          {ctl("Choose the new supplier by", [chip("pickBy", "price", "Lowest price"), chip("pickBy", "stock", "Most stock")])}
          {ctl("Only if it is at most", <>{num("maxPriceIncreasePct", 1, 15, 0.5)} % dearer than the first supplier {hint("(1 to 15)")}</>)}
          {ctl("If they all cost more than that", [chip("ifTooDear", "cancel", "Cancel and refund"), chip("ifTooDear", "move_anyway", "Move anyway to the cheapest")])}
          {ctl("The new supplier gets", [chip("newSupplierMode", "same", "the same answer time and steps"), chip("newSupplierMode", "once", "one try only, then step 5")])}
          {ctl("If nobody has the part", <span style={{ ...body, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "5px 11px", color: "#fff", background: C.red }}>Cancel and refund (step 5)</span>)}
        </>)}
        {step(5, "Cancel and refund", "The part is cancelled, its stock goes back on the shelf; the whole order is cancelled when it was the only part.",
          ctl("Refund", <>{chip("refundMode", "auto", "Automatically, to the card / PayPal used")}{chip("refundMode", "manual", "I do it by hand")} {hint("a failed refund always comes to you")}</>))}
        {step(6, "What you are told", "Buyers and suppliers are always told each step (English and Arabic).", <>
          {ctl("Tell me", [chip("notifyMode", "each", "Every time"), chip("notifyMode", "daily", "Once a day (summary)"), chip("notifyMode", "failures", "Only when something fails")])}
          {draft.notifyMode === "daily" && ctl("Daily summary at", <>{num("summaryHour", 0, 23)}:00 {hint("(your time)")}</>)}
        </>, true)}
      </div>
      <div style={{ position: "sticky", top: 12, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 14 }}>
        <div style={{ ...body, fontSize: 14, fontWeight: 800, marginBottom: 8 }}>In plain words</div>
        <ol style={{ paddingLeft: 18, margin: 0, ...body, fontSize: 12.5, lineHeight: 1.6 }}>{plain.map((p, i) => <li key={i}>{p}</li>)}</ol>
        <div style={{ marginTop: 10, ...body, fontSize: 12.5, background: "#f4f6f9", borderRadius: 8, padding: "8px 10px" }}>
          <b>Longest wait before the order moves or is cancelled:</b> {firstWait} h ({Math.round((firstWait / 24) * 10) / 10} days)<br />
          {hint(draft.newSupplierMode === "same" ? `a new supplier can add up to ${firstWait} h more` : `a new supplier adds at most ${w} h`)}
        </div>
        {confirming && (
          <div data-testid="answer-time-confirm" style={{ marginTop: 12, border: `1.5px solid ${C.ink}`, borderRadius: 10, padding: "10px 12px", ...body, fontSize: 12.5, background: "#fffdf5" }}>
            <b style={{ display: "block", fontSize: 13.5, marginBottom: 4 }}>Save the new answer time?</b>
            <div>Answer time {rules.waitHours} h → <b>{w} h</b> for new orders.</div>
            <div style={{ marginTop: 4 }}>{changeLine}</div>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button type="button" onClick={() => setConfirming(false)} style={{ flex: 1, ...body, fontSize: 12.5, fontWeight: 700, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 8, padding: 8, cursor: "pointer" }}>Cancel</button>
              <button type="button" data-testid="answer-time-confirm-save" onClick={save} style={{ flex: 1, ...body, fontSize: 12.5, fontWeight: 800, color: "#fff", background: C.signal, border: "none", borderRadius: 8, padding: 8, cursor: "pointer" }}>Save rules</button>
            </div>
          </div>
        )}
        <button type="button" data-testid="no-answer-rules-save" disabled={!changed} onClick={() => (timeDiff !== 0 && waitingNow.length > 0 ? setConfirming(true) : save())} style={{ display: "block", width: "100%", marginTop: 12, ...body, fontSize: 13, fontWeight: 800, color: "#fff", background: changed ? C.signal : "#D1D5DB", border: "none", borderRadius: 8, padding: 10, cursor: changed ? "pointer" : "default" }}>Save rules</button>
        <div style={{ marginTop: 6 }}>{hint(state || (rules.updatedAt ? `Last saved ${new Date(rules.updatedAt).toLocaleString()}` : ""))}</div>
      </div>
    </div>
  );
}

// The supplier's time left to accept or refuse (same colours as the supplier portal): more than 50% left = green; 50% to 10% = red;
// the last 10% = dark red, blinking; time up = "Overdue". In the orders list (soonest part) and, large, in each part's card.
const ADMIN_ANSWER_COLORS = {
  ok: { fg: "#17663a", bg: "#e3f6ea", t1: "#1f9d6b", t2: "#17663a" },
  mid: { fg: "#d92d20", bg: "#fde7e7", t1: "#f04438", t2: "#d92d20" },
  hot: { fg: "#ffffff", bg: "#7a0f0f", t1: "#9b1c1c", t2: "#7a0f0f" },
  over: { fg: "#ffffff", bg: "#3d0707", t1: "#3d0707", t2: "#2a0505" },
};
function useAdminNowTick(enabled) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!enabled) return undefined; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [enabled]);
  return now;
}
function adminAnswerLeft(dueAt, windowHours, now) {
  if (!dueAt) return null;
  const end = new Date(dueAt).getTime(); if (!Number.isFinite(end)) return null;
  const ms = end - now; const frac = Math.max(0, Math.min(1, ms / (Math.max(1, Number(windowHours) || 24) * 3600000)));
  const level = ms <= 0 ? "over" : frac > 0.5 ? "ok" : frac > 0.1 ? "mid" : "hot";
  const s = Math.max(0, Math.floor(ms / 1000));
  return { ms, frac, level, h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
const adminTwo = (n) => String(n).padStart(2, "0");
const ADMIN_BLINK_CSS = "@keyframes leapBlink{50%{opacity:.55}}.leap-blink{animation:leapBlink 1s infinite}";
function AdminAnswerChip({ dueAt, windowHours, waiting, testId, awaitingHub = 0 }) {
  const now = useAdminNowTick(Boolean(dueAt));
  const left = adminAnswerLeft(dueAt, windowHours, now);
  // patch-hub-first: a China supplier's order is not sent to them before its hub is assigned, so their time has not started
  if (!left && awaitingHub > 0) return <span data-testid={testId} title="Not sent to the supplier yet: it is sent, and their answer time starts, when you assign the inspection hub" style={{ ...body, display: "inline-flex", alignItems: "center", gap: 5, borderRadius: 8, padding: "4px 9px", fontWeight: 800, fontSize: 12, whiteSpace: "nowrap", color: C.amber, background: C.amberBg }}>⏸ Starts after you assign</span>;
  if (!left) return <span style={{ color: C.muted }}>—</span>;
  const c = ADMIN_ANSWER_COLORS[left.level];
  return (
    <div data-testid={testId} title={waiting > 1 ? `${waiting} supplier parts are waiting; this is the soonest` : "The supplier has to accept or refuse by then"}>
      <span className={left.level === "hot" ? "leap-blink" : undefined} style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, borderRadius: 8, padding: "4px 9px", fontWeight: 800, fontSize: 12, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", color: c.fg, background: c.bg }}>
        {left.level === "over" ? "Overdue" : `⏱ ${adminTwo(left.h)}:${adminTwo(left.m)}:${adminTwo(left.s)}`}
      </span>
      {waiting > 1 && <span style={{ ...body, fontSize: 11, color: C.muted, marginLeft: 6 }}>+{waiting - 1}</span>}
      {left.level !== "over" && <div style={{ width: 70, height: 4, borderRadius: 9, background: "#eef1f5", overflow: "hidden", marginTop: 4 }}><i style={{ display: "block", height: "100%", width: `${Math.round((1 - left.frac) * 100)}%`, background: c.t2 }} /></div>}
      <style>{ADMIN_BLINK_CSS}</style>
    </div>
  );
}
// patch-supplier-status: the admin list's "Supplier status": the supplier's latest step (answer, photo check, shipping), not only their answer.
// While they still have to answer (or the hub is not assigned yet) it is the countdown / "Not sent yet" chip as before.
const SUPPLIER_STEP_LOOK = {
  no_answer: ["No answer · overdue", "redBg", "redInk"], refused: ["✕ Refused", "redBg", "redInk"],
  leap_deciding: ["⚠ Refused · waiting for you", "amberBg", "amberInk"], leap_staff: ["👤 Refused · with Leap staff", "amberBg", "amberInk"],      // patch-leap-decides-share
  preparing: ["✓ Accepted · preparing", "gaugeBg", "gaugeInk"], adding_photos: ["✓ Accepted · adding photos", "gaugeBg", "gaugeInk"],
  photos_to_check: ["📷 Photos to check", "signal", "onSignal"], photos_again: ["Photos asked again", "amberBg", "amberInk"],
  photos_rejected: ["✕ Photos rejected", "redBg", "redInk"], photos_approved: ["✓ Photos approved · to ship", "torqueBg", "torqueInk"],
  to_hub: ["🚚 Shipped to hub", "torqueBg", "torqueInk"], to_buyer: ["🚚 Shipped to buyer", "torqueBg", "torqueInk"], done: ["✓ Supplier part done", "gaugeBg", "gaugeInk"],
};
function adminWhen(at) {
  if (!at) return null;
  const d = new Date(at); const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins >= 0 && mins < 60) return `${Math.max(1, mins)} min ago`;
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay ? `today ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
// patch-photo-progress: an order with several suppliers lists each one (flag, name, its own step), nothing cut off
const SUPPLIER_WAIT_LOOK = { waiting: ["⏱ Waiting for the answer", "amberBg", "amberInk"], hub: ["⏸ Starts after you assign", "amberBg", "amberInk"] };
function AdminSupplierStatusList({ list, testId }) {
  return (
    <div data-testid={testId} data-step="list" style={{ display: "flex", flexDirection: "column", gap: 7, minWidth: 0 }}>
      {list.map((x, i) => {
        const look = SUPPLIER_STEP_LOOK[x.kind] || SUPPLIER_WAIT_LOOK[x.kind];
        return (
          <div key={i} style={{ minWidth: 0 }}>
            <div style={{ ...body, display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 700, color: C.ink, minWidth: 0 }}><CountryFlag country={x.country} /><span style={{ overflowWrap: "anywhere" }}>{x.name || "Supplier"}</span></div>
            {look && <span style={{ ...body, display: "inline-block", marginTop: 3, borderRadius: 7, padding: "2px 8px", fontWeight: 800, fontSize: 11.5, lineHeight: 1.35, whiteSpace: "normal", background: C[look[1]], color: C[look[2]] }}>{x.kind === "leap_staff" && x.staff ? `👤 Refused · with ${x.staff}` : look[0]}</span>}
          </div>
        );
      })}
    </div>
  );
}
function AdminSupplierStatus({ o, testId }) {
  const st = o.supplierStatus;
  if (st && Array.isArray(st.list) && st.list.length > 1) return <AdminSupplierStatusList list={st.list} testId={testId} />;      // patch-photo-progress
  if (!st || st.kind === "waiting" || st.kind === "hub") return <AdminAnswerChip dueAt={o.answerDueAt} windowHours={o.answerWindowHours} waiting={o.answerWaiting} awaitingHub={o.awaitingHub} testId={testId} />;
  const look = SUPPLIER_STEP_LOOK[st.kind];
  if (!look) return <span style={{ color: C.muted }}>—</span>;
  const when = adminWhen(st.at);
  const detail = {
    no_answer: when ? `answer time ran out ${when}` : "answer time ran out",
    refused: when ? `refused ${when}` : null,
    leap_deciding: `${when ? `refused ${when} · ` : ""}decide in Refused orders or on the order`,      // patch-leap-decides-share
    leap_staff: when ? `refused ${when}` : null,
    preparing: when ? `accepted ${when}` : null,
    adding_photos: when ? `accepted ${when} · ships straight to the buyer` : "ships straight to the buyer",
    photos_to_check: `${when ? `sent ${when} · ` : ""}round ${st.round || 1} · open the order to check`,
    photos_again: when ? `you asked ${when}` : null,
    photos_rejected: when ? `rejected ${when} · cancel or move the part` : "cancel or move the part",
    photos_approved: when ? `approved ${when}` : null,
    to_hub: [when, st.tracking ? `tracking …${st.tracking}` : null].filter(Boolean).join(" · ") || null,
    to_buyer: [when, st.tracking ? `tracking …${st.tracking}` : null].filter(Boolean).join(" · ") || null,
    done: st.direct ? "delivered to the buyer" : "the hub has it now",
  }[st.kind];
  return (
    <div data-testid={testId} data-step={st.kind} style={{ minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
        <span style={{ ...body, display: "inline-flex", alignItems: "center", borderRadius: 8, padding: "4px 9px", fontWeight: 800, fontSize: 12, whiteSpace: "normal", lineHeight: 1.35, background: C[look[1]], color: C[look[2]] }}>{st.kind === "leap_staff" && st.staff ? `👤 Refused · with ${st.staff}` : look[0]}</span>
        {st.others > 0 && <span title={`${st.others} more supplier part${st.others === 1 ? "" : "s"} in this order`} style={{ ...body, fontSize: 11, color: C.muted, flexShrink: 0 }}>+{st.others}</span>}
      </div>
      {detail && <div style={{ ...body, fontSize: 11, color: C.muted, marginTop: 3, whiteSpace: "normal", overflowWrap: "anywhere" }}>{detail}</div>}
    </div>
  );
}
function AdminAnswerBig({ subOrder }) {
  const now = useAdminNowTick(true);
  const left = adminAnswerLeft(subOrder.respondBy, subOrder.answerWindowHours, now);
  if (!left) return null;
  const c = ADMIN_ANSWER_COLORS[left.level];
  const tile = (n, label) => (
    <span style={{ position: "relative", background: `linear-gradient(${c.t1} 50%, ${c.t2} 50%)`, color: "#fff", borderRadius: 8, minWidth: 54, padding: "7px 4px 4px", textAlign: "center", boxShadow: "0 3px 6px rgba(0,0,0,.2)" }}>
      <b style={{ ...disp, display: "block", fontSize: 26, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{adminTwo(n)}</b>
      <small style={{ ...body, fontSize: 9.5, opacity: 0.8 }}>{label}</small>
      <span aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: "50%", height: 1, background: "rgba(0,0,0,.35)" }} />
    </span>
  );
  const colon = <span style={{ fontWeight: 900, color: c.t2, fontSize: 20, alignSelf: "center" }}>:</span>;
  const deadline = new Date(subOrder.respondBy).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div data-testid={`admin-answer-countdown-${subOrder.subOrderId}`} role="timer" aria-live="off" style={{ margin: "4px 0 10px 25px", border: `1px solid ${C.line}`, borderRadius: 10, padding: "10px 12px", background: "#fafbfc" }}>
      <div style={{ ...body, fontSize: 12, fontWeight: 800, color: C.ink, marginBottom: 8 }}>Waiting for the supplier's answer{subOrder.timesSent > 1 ? ` · sent ${ordinal(subOrder.timesSent)} time` : ""}</div>
      {left.level === "over" ? (
        <div style={{ ...body, textAlign: "center", fontWeight: 900, fontSize: 17, color: c.fg, background: c.bg, borderRadius: 8, padding: "9px 0" }}>Overdue</div>
      ) : (
        <div className={left.level === "hot" ? "leap-blink" : undefined} style={{ display: "flex", gap: 4, justifyContent: "center" }}>
          {tile(left.h, "hours")}{colon}{tile(left.m, "min")}{colon}{tile(left.s, "sec")}
        </div>
      )}
      {left.level !== "over" && <div style={{ height: 7, borderRadius: 9, background: "#eef1f5", overflow: "hidden", marginTop: 8 }}><i style={{ display: "block", height: "100%", width: `${Math.round((1 - left.frac) * 100)}%`, background: c.t2 }} /></div>}
      <div style={{ ...body, fontSize: 11.5, color: C.muted, textAlign: "center", marginTop: 6 }}>Answer by <b style={{ color: C.ink }}>{deadline}</b> ({subOrder.answerWindowHours} h window). Then the rules in Orders → Rules apply.</div>
      <style>{ADMIN_BLINK_CSS}</style>
    </div>
  );
}

const ordinal = (n) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
/* renamed: timeLeft is already the discount rules' helper */ const answerTimeLeft = (iso) => { const ms = new Date(iso).getTime() - Date.now(); if (!(ms > 0)) return "time is up"; const h = Math.floor(ms / 3600000); const m = Math.floor((ms % 3600000) / 60000); return `${h} h ${m} min left`; };
const HISTORY_TEXT = { request_confirmed: "Request confirmed", request_declined: "Request refused", sent_to_staff: "Given to staff", moved: "Moved by the admin", sent: "Sent", no_answer: "No answer", resent: "Sent again", moved_auto: "Moved automatically", moved_admin: "Moved by the admin", asked_admin: "Needs attention", cancelled_refund: "Cancelled", refunded: "Refunded", refund_failed: "Refund failed" };

function RefusedOrdersSection({ onSessionExpired, counts, onChanged }) {
  const [filter, setFilter] = useState("open");
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [alts, setAlts] = useState({});
  const [picks, setPicks] = useState({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [cands, setCands] = useState({});      // unanswered orders: the other suppliers that can take them (same OEM number), by sub-order
  const [candPick, setCandPick] = useState({});
  const [history, setHistory] = useState({});
  const failWith = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); };
  const load = () => fetchSupplierResponses(getStoredToken(), filter).then((d) => { setRows(Array.isArray(d) ? d.filter((r) => r && r.subOrderId !== undefined && Array.isArray(r.items)) : []); setError(null); }).catch(failWith);      // anything that is not a list of refused orders is ignored
  useEffect(() => { load(); }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => fetchSupplierResponses(getStoredToken(), filter).then((d) => setIfChanged(setRows)(Array.isArray(d) ? d.filter((r) => r && r.subOrderId !== undefined && Array.isArray(r.items)) : [])), { enabled: !busy });
  const toggle = async (row) => {
    setMessage(null); setNote(""); setPicks({});
    if (openId === row.subOrderId) return setOpenId(null);
    setOpenId(row.subOrderId);
    if (row.kind === "refused" && !row.handledAt && !alts[row.subOrderId]) {
      try { const a = await fetchResponseAlternatives(getStoredToken(), row.subOrderId); setAlts((cur) => ({ ...cur, [row.subOrderId]: a })); } catch (err) { failWith(err); }
    }
    if (row.kind === "no_answer" && !row.handledAt) {
      try { const list = await fetchResponseCandidates(getStoredToken(), row.subOrderId); setCands((cur) => ({ ...cur, [row.subOrderId]: list })); const first = list.find((x) => x.withinPrice) || list[0]; if (first) setCandPick((cur) => ({ ...cur, [row.subOrderId]: first.supplierId })); } catch (err) { failWith(err); }
    }
    try { const h = await fetchResponseHistory(getStoredToken(), row.subOrderId); setHistory((cur) => ({ ...cur, [row.subOrderId]: h })); } catch (err) { failWith(err); }
  };
  const act = async (call, doneText) => { setBusy(true); setError(null); try { await call(); setMessage(doneText); setOpenId(null); await load(); if (onChanged) onChanged(); } catch (err) { failWith(err); } finally { setBusy(false); } };
  const reassign = (row) => act(() => reassignSupplierResponse(getStoredToken(), row.subOrderId, row.items.map((i) => ({ productId: i.productId, alternativeProductId: picks[i.productId] }))), "Reassigned: the new supplier has been asked, and the buyer was told.");
  const handled = (row) => act(() => markResponseHandled(getStoredToken(), row.subOrderId, note), "Marked as handled.");
  const moveTo = (row) => { const c = (cands[row.subOrderId] || []).find((x) => x.supplierId === candPick[row.subOrderId]); if (!c) return; act(() => moveSupplierResponse(getStoredToken(), row.subOrderId, c.items.map((i) => ({ productId: i.productId, alternativeProductId: i.alternativeProductId }))), `Moved to ${c.supplierName}: they have 24 hours to answer, and the buyer has been told.`); };
  const resend = (row) => act(() => resendSupplierResponse(getStoredToken(), row.subOrderId), `Sent again to ${row.supplierName}: they have the same wait again to answer.`);
  const when = (v) => (v ? new Date(v).toLocaleString() : "");
  const yuan = (n) => (n == null ? "—" : `¥ ${Number(n).toFixed(2)}`);
  return (
    <div data-testid="refused-section" style={{ marginBottom: 16 }}>
      <Card title={{ open: "Refused by a supplier, or not answered in time: needs you", staff: "Given to a Leap staff member", working: "Sent back to the same supplier: waiting for its answer", auto: "Done automatically by the rules", handled: "Handled by you" }[filter] || "Refused by a supplier, or not answered in time"}>
        <div style={{ padding: 12 }}>
          <div data-leap-segments="" style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            {[["open", "⚠ Needs you"], ["staff", "👤 With Leap staff"], ["working", "↻ Working on it"], ["auto", "✓ Done automatically"], ["handled", "Handled by you"]].map(([k, label]) => (
              <button key={k} type="button" aria-pressed={filter === k} data-testid={`refused-filter-${k}`} onClick={() => setFilter(k)} style={{ ...body, padding: "6px 12px", borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: "pointer", border: filter === k ? `2px solid ${C.signal}` : `1px solid ${C.line}`, background: filter === k ? "#FDF1EB" : "#fff", color: k === "open" && counts && counts.open > 0 ? C.red : C.ink }}>{label}{counts ? ` (${counts[k] ?? 0})` : ""}</button>
            ))}
          </div>
          {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red, marginBottom: 8 }}>{error}</div>}
          {message && <div role="status" style={{ ...body, fontSize: 12.5, color: C.gauge, marginBottom: 8 }}>{message}</div>}
          {rows === null && !error && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading...</div>}
          {rows && rows.length === 0 && <div data-testid="refused-empty" style={{ ...body, fontSize: 12.5, color: C.muted }}>{filter === "open" ? "Nothing needs attention: no refused or unanswered orders." : "Nothing handled yet."}</div>}
          {rows && rows.map((r) => (
            <div key={r.subOrderId} data-testid={`refused-row-${r.subOrderId}`} style={{ border: `1px solid ${C.line}`, borderRadius: 10, marginBottom: 8 }}>
              <div onClick={() => toggle(r)} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", cursor: "pointer" }}>
                <PlateChip small>{r.orderId}</PlateChip>
                {r.kind === "request" ? <Badge label={r.request && r.request.status === "staff" ? `👤 With ${r.request.staffName || "staff"}` : "Asks Leap"} color="#7A5300" bg="#FFF6E0" /> : r.kind === "refused" ? <Badge label="Refused" color={C.red} bg={C.redBg} /> : r.kind === "refund" ? (r.refundStatus === "failed" ? <Badge label="Refund failed → needs you" color={C.red} bg={C.redBg} /> : <Badge label={r.refundIssuedAt ? (r.handledAutomatically ? "Cancelled · refunded automatically" : "Cancelled · refunded") : "Cancelled · refund needed"} color="#8a5a00" bg="#fff4e0" />) : r.waiting && r.resendCount > 0 ? <Badge label={`↻ Sent again · ${ordinal(r.resendCount + 1)} time`} color="#8a5a00" bg="#fff4e0" /> : r.handledAutomatically ? <Badge label="Moved automatically" color={C.gauge} bg="#e3f6ea" /> : <Badge label="No answer" color={C.torque} bg={C.torqueBg} />}
                <span style={{ ...body, fontSize: 12.5, fontWeight: 600 }}>{r.supplierName}</span>
                <span style={{ ...body, fontSize: 12.5, color: C.muted, flex: 1 }}>{r.kind === "request" ? `${r.reasonText}${requestText(r) ? ` · ${requestText(r)}` : ""}` : r.kind === "refused" ? `${r.reasonText}${r.note ? `: ${r.note}` : ""}${r.request && r.request.status === "staff" ? ` · 👤 with ${r.request.staffName || "staff"}` : ""}` : r.kind === "refund" ? `No supplier could take it. $${Number(r.refundAmountUsd).toFixed(2)} for ${r.buyerContact || "the buyer"}${r.refundReference ? ` · ref ${r.refundReference}` : ""}${r.refundStatus === "failed" && r.refundError ? ` · ${r.refundError}` : ""}` : r.waiting ? `Waiting for the supplier's answer · ${answerTimeLeft(r.respondBy)}` : r.handledAutomatically ? (r.handledNote || "Moved to another supplier") : `Not accepted or refused since ${when(r.respondBy)}. NOT cancelled.`}</span>
                <span style={{ ...body, fontSize: 11.5, color: C.muted }}>{r.handledAt ? (r.reassignedToSubOrderId ? "Reassigned" : "Handled") : when(r.refusedAt || r.escalatedAt)}</span>
              </div>
              {openId === r.subOrderId && (
                <div style={{ padding: "0 12px 12px", borderTop: `1px solid ${C.line}` }}>
                  <div style={{ ...body, fontSize: 12, color: C.muted, margin: "8px 0" }}>Buyer: {r.buyerContact || "—"} · order status: {r.orderStatus}</div>
                  {r.items.map((i) => (
                    <div key={i.productId} style={{ padding: "6px 0", borderBottom: `1px solid ${C.line}` }}>
                      <div style={{ display: "flex", justifyContent: "space-between", ...body, fontSize: 12.5 }}><span style={{ fontWeight: 600 }}>{i.name} × {i.quantity} {i.oemNumber ? <span style={{ color: C.muted, fontWeight: 400 }}>(OEM {i.oemNumber})</span> : null}</span><span style={{ color: C.muted }}>buyer ${i.buyerUnitPriceUsd.toFixed(2)} · supplier {i.supplierUnitPriceCny == null ? "—" : cny2(i.supplierUnitPriceCny)}</span></div>
                      {r.kind === "refused" && !r.handledAt && (
                        <div data-testid={`refused-alternatives-${r.subOrderId}`} style={{ marginTop: 6 }}>
                          {((alts[r.subOrderId] || []).find((a) => a.productId === i.productId)?.alternatives || []).map((a) => (
                            <label key={a.productId} style={{ display: "flex", alignItems: "center", gap: 8, ...body, fontSize: 12.5, padding: "4px 8px", border: picks[i.productId] === a.productId ? `2px solid ${C.signal}` : `1px solid ${C.line}`, borderRadius: 8, marginBottom: 4, cursor: "pointer" }}>
                              <input type="radio" name={`alt-${r.subOrderId}-${i.productId}`} data-testid={`alt-${i.productId}-${a.productId}`} checked={picks[i.productId] === a.productId} onChange={() => setPicks((cur) => ({ ...cur, [i.productId]: a.productId }))} />
                              <span style={{ flex: 1 }}>{a.name} · {a.supplierName}</span><span style={{ color: C.muted }}>stock {a.stockQuantity} · {a.currencyCode && a.currencyCode !== "CNY" && a.supplierPrice != null ? `${CUR_SYM[a.currencyCode] || ""}${Number(a.supplierPrice).toFixed(2)}${a.supplierPriceCny != null ? ` (≈ ${cny2(a.supplierPriceCny)})` : ""}` : a.supplierPriceCny == null ? "—" : cny2(a.supplierPriceCny)}</span>
                            </label>
                          ))}
                          {alts[r.subOrderId] && ((alts[r.subOrderId].find((a) => a.productId === i.productId)?.alternatives || []).length === 0) && <div style={{ ...body, fontSize: 12, color: C.muted }}>No other supplier has this part (same OEM number) in stock.</div>}
                        </div>
                      )}
                    </div>
                  ))}
                  {r.kind === "no_answer" && !r.handledAt && (
                    <div data-testid={`no-answer-candidates-${r.subOrderId}`} style={{ marginTop: 8 }}>
                      <div style={{ ...body, fontSize: 12, fontWeight: 800, marginBottom: 4 }}>Move to another supplier with the same OEM number:</div>
                      {(cands[r.subOrderId] || []).map((c, idx) => (
                        <label key={c.supplierId} style={{ display: "flex", alignItems: "center", gap: 8, ...body, fontSize: 12.5, padding: "5px 9px", marginTop: 5, borderRadius: 8, cursor: "pointer", border: candPick[r.subOrderId] === c.supplierId ? `2px solid ${C.signal}` : `1px solid ${C.line}` }}>
                          <input type="radio" name={`cand-${r.subOrderId}`} checked={candPick[r.subOrderId] === c.supplierId} onChange={() => setCandPick((cur) => ({ ...cur, [r.subOrderId]: c.supplierId }))} />
                          <span style={{ flex: 1 }}><b>{c.supplierName}</b> · stock {c.minStock}{idx === 0 ? " · best by your rules" : ""}</span>
                          {c.increasePct != null && <span style={{ fontSize: 11, fontWeight: 800, borderRadius: 6, padding: "1px 6px", color: c.withinPrice ? C.gauge : C.red, background: c.withinPrice ? "#e3f6ea" : "#fde7e7" }}>{c.increasePct > 0 ? `+${c.increasePct}%` : `${c.increasePct}%`}</span>}
                          <span style={{ color: C.muted }}>{yuan(c.totalCny)}</span>
                        </label>
                      ))}
                      {cands[r.subOrderId] && cands[r.subOrderId].length === 0 && <div style={{ ...body, fontSize: 12, color: C.muted }}>No other supplier has every item with the same OEM number and enough stock.</div>}
                    </div>
                  )}
                  {r.kind === "refund" && !r.handledAt && (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
                      <span style={{ ...body, fontSize: 12.5 }}>Refund <b>${Number(r.refundAmountUsd).toFixed(2)}</b> in Stripe / PayPal, then:</span>
                      <input data-testid={`refund-ref-${r.subOrderId}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Payment reference" maxLength={120} style={{ ...body, minWidth: 200, padding: "7px 10px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 12.5 }} />
                      <button data-testid={`refunded-${r.subOrderId}`} disabled={busy || note.trim().length < 3} onClick={() => act(() => markResponseRefunded(getStoredToken(), r.subOrderId, note), "Marked as refunded: the buyer has been told.")} style={{ ...body, padding: "8px 14px", borderRadius: 8, border: "none", background: C.signal, color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Mark refunded</button>
                    </div>
                  )}
                  {(r.kind === "request" || (r.kind === "refused" && !r.handledAt)) && <RefusalDecision row={r} only={r.kind === "refused" ? ["staff", "cancel"] : null} onSessionExpired={onSessionExpired} onDone={(d) => { setMessage({ confirm: "Confirmed: the supplier has been told.", refuse: "Request refused: the supplier has been told.", move: "Given to the other supplier: they have been asked, and the buyer was told.", staff: "Given to the staff member: they have been told.", cancel: "Cancelled: the refund is in Financial › Refunds." }[d] || "Saved."); setOpenId(null); load(); if (onChanged) onChanged(); }} />}
                  {!r.handledAt && r.kind !== "refund" && r.kind !== "request" && (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
                      {r.kind === "no_answer" && (cands[r.subOrderId] || []).length > 0 && <button data-testid={`move-${r.subOrderId}`} disabled={busy || !candPick[r.subOrderId]} onClick={() => moveTo(r)} style={{ ...body, padding: "8px 14px", borderRadius: 8, border: "none", background: C.navy, color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Move to {(cands[r.subOrderId] || []).find((x) => x.supplierId === candPick[r.subOrderId])?.supplierName || "the chosen supplier"}</button>}
                      {r.kind === "no_answer" && <button data-testid={`resend-${r.subOrderId}`} disabled={busy} onClick={() => resend(r)} style={{ ...body, padding: "8px 14px", borderRadius: 8, border: "none", background: C.signal, color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>↻ Send again to {r.supplierName}</button>}
                      {r.kind === "refused" && <button data-testid={`reassign-${r.subOrderId}`} disabled={busy || !r.items.every((i) => picks[i.productId])} onClick={() => reassign(r)} style={{ ...body, padding: "8px 14px", borderRadius: 8, border: "none", background: C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 700, opacity: busy || !r.items.every((i) => picks[i.productId]) ? 0.5 : 1, cursor: "pointer" }}>Reassign to the chosen supplier</button>}
                      <input data-testid={`handled-note-${r.subOrderId}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" maxLength={300} style={{ ...body, flex: 1, minWidth: 160, padding: "7px 10px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 12.5 }} />
                      <button data-testid={`handled-${r.subOrderId}`} disabled={busy} onClick={() => handled(r)} style={{ ...body, padding: "8px 14px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Mark as handled</button>
                    </div>
                  )}
                  {r.handledNote && <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 8 }}>Note: {r.handledNote}</div>}
                  {(history[r.subOrderId] || []).length > 0 && (
                    <div data-testid={`history-${r.subOrderId}`} style={{ ...body, fontSize: 12, color: C.muted, marginTop: 10, borderLeft: `3px solid ${C.line}`, paddingLeft: 10 }}>
                      {history[r.subOrderId].map((h, i) => <div key={i} style={{ padding: "2px 0" }}>{when(h.at)} · <b style={{ color: C.ink }}>{HISTORY_TEXT[h.kind] || h.kind}</b>{h.detail ? ` · ${h.detail}` : ""}{h.byAdmin ? " (admin)" : ""}</div>)}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

// Orders > Export: EVERY field the server gives for each order of the tab (its list row and its full detail, one row per order),
// and a second sheet with one row per item (its sub-order's fields and the item's own). Nested details are flattened into
// "Part · Field" columns, so a field the server adds later shows up too.
const ORDER_FIRST_COLUMNS = ["id", "placedAt", "status", "displayStatus", "hubStatus", "userId", "guestEmail", "total", "currencyCode"];
const humanizeKey = (key) => key.split(".").map((k) => k.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())).join(" · ");
const isScalar = (v) => v === null || v === undefined || typeof v !== "object";
function flattenRecord(obj, prefix = "", out = {}, depth = 0) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (isScalar(v)) out[key] = v;
    else if (Array.isArray(v)) { if (v.every(isScalar)) out[key] = v.join("; "); }      // a list of objects goes to its own sheet (items) or is left out
    else if (depth < 2) flattenRecord(v, key, out, depth + 1);
  }
  return out;
}
async function exportOrdersWorkbook({ orders, tabName, onProgress }) {
  const details = new Array(orders.length);
  let done = 0;
  for (let i = 0; i < orders.length; i += 6) {      // 6 at a time
    await Promise.all(orders.slice(i, i + 6).map(async (o, k) => {
      try { details[i + k] = await fetchOrderById(getStoredToken(), o.id); } catch (err) { if (err instanceof SessionExpiredError) throw err; details[i + k] = null; }
      onProgress(++done, orders.length);
    }));
  }
  const workbook = new ExcelJS.Workbook();
  const addSheet = (name, records, first = []) => {
    const keys = [];
    for (const r of records) for (const k of Object.keys(r)) if (!keys.includes(k)) keys.push(k);
    const ordered = [...first.filter((k) => keys.includes(k)), ...keys.filter((k) => !first.includes(k))];
    const sheet = workbook.addWorksheet(name);
    sheet.columns = ordered.map((k) => ({ header: humanizeKey(k), key: k, width: Math.min(40, Math.max(12, humanizeKey(k).length + 2)) }));
    for (const r of records) sheet.addRow(Object.fromEntries(ordered.map((k) => [k, r[k] === undefined || r[k] === null ? "" : r[k]])));
    const head = sheet.getRow(1);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.eachCell((cell) => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D4E89" } }; });
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    if (ordered.length > 0) sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ordered.length } };
  };
  const orderRows = orders.map((o, i) => {
    const d = details[i] || {};
    const subOrders = Array.isArray(d.supplierSubOrders) ? d.supplierSubOrders : [];
    const items = subOrders.flatMap((so) => (Array.isArray(so.items) ? so.items : []));
    const { supplierSubOrders, ...rest } = d;
    return {
      ...flattenRecord({ ...o, ...rest }),
      statusLabel: getOrderStatusMeta(o.status === "cancelled" ? "cancelled" : (o.displayStatus || o.status)).label,
      hubStatusLabel: getHubStatusMeta(o.hubStatus).label,
      itemCount: items.length,
      units: items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0),
      suppliers: subOrders.map((so) => so.supplierName).filter(Boolean).join("; "),
      supplierTracking: subOrders.map((so) => so.trackingNumber).filter(Boolean).join("; "),
      hubTracking: subOrders.map((so) => so.hubTrackingNumber).filter(Boolean).join("; "),
      detailLoaded: details[i] ? "yes" : "no (could not load)",
    };
  });
  addSheet("Orders", orderRows, [...ORDER_FIRST_COLUMNS, "statusLabel", "hubStatusLabel", "itemCount", "units", "suppliers", "supplierTracking", "hubTracking"]);
  const itemRows = [];
  details.forEach((d, i) => {
    for (const so of (d && Array.isArray(d.supplierSubOrders) ? d.supplierSubOrders : [])) {
      const { items, ...subOrder } = so;
      for (const it of (Array.isArray(items) ? items : [])) itemRows.push({ orderId: orders[i].id, ...flattenRecord(subOrder, "subOrder"), ...flattenRecord(it, "item") });
    }
  });
  addSheet("Items", itemRows, ["orderId", "subOrder.supplierName", "item.name", "item.quantity", "item.unitPrice"]);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `orders-${tabName}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

// Orders > Cancelled (migration 145): every cancelled part, newest first: who cancelled it, when, why, and its refund.
// A refund that failed, or that waits because Orders > Rules says "refund by hand", has "Try again" and "Mark refunded" (with the provider's reference).
function CancelledOrdersSection({ rows, onOpenOrder, onSessionExpired, onChanged }) {
  const [who, setWho] = useState("all");
  const [busyId, setBusyId] = useState(null);
  const [refs, setRefs] = useState({});
  const [message, setMessage] = useState(null);
  const WHO = { buyer: ["The buyer", C.torque, C.torqueBg], admin: ["Leap", C.navy, "#E7EDF2"], supplier: ["Supplier refused", C.amber, C.amberBg], no_answer: ["No answer", C.amber, C.amberBg] };
  const REFUND = {
    auto_done: ["Refunded automatically", C.gauge, C.gaugeBg], manual_done: ["Refunded by hand", C.gauge, C.gaugeBg],
    failed: ["Refund failed", C.red, C.redBg], pending: ["Refund waiting", C.amber, C.amberBg],
    none: ["Nothing to refund", C.muted, "#EEEFF1"], unknown: ["No refund record", C.muted, "#EEEFF1"],
  };
  const waiting = rows.filter((r) => r.canMarkRefunded);
  const shown = rows.filter((r) => (who === "all" ? true : who === "waiting" ? r.canMarkRefunded : r.cancelledBy === who));
  const act = async (id, fn) => {
    setBusyId(id); setMessage(null);
    try { await fn(); await onChanged(); }
    catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setMessage(err.message); }
    finally { setBusyId(null); }
  };
  const count = (k) => (k === "all" ? rows.length : k === "waiting" ? waiting.length : rows.filter((r) => r.cancelledBy === k).length);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div data-leap-segments="" role="group" aria-label="Who cancelled" style={{ display: "flex", gap: 6 }}>
        {[["all", "All"], ["waiting", "Refund waiting"], ["buyer", "By the buyer"], ["admin", "By Leap"], ["supplier", "Supplier refused"], ["no_answer", "No answer"]].map(([k, label]) => (
          <button key={k} type="button" aria-pressed={who === k} onClick={() => setWho(k)}>{label} <span style={{ ...mono, fontSize: 11.5, color: k === "waiting" && waiting.length ? C.redInk : C.muted }}>{count(k)}</span></button>
        ))}
      </div>
      {message && <div role="alert" style={{ ...body, fontSize: 13, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "10px 14px" }}>{message}</div>}
      <Card style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 980 }}>
          <thead><tr><Th>Order</Th><Th>Part</Th><Th>Cancelled by</Th><Th>When</Th><Th>Why</Th><Th align="right">Refund</Th><Th>Refund status</Th></tr></thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={7} style={{ ...body, textAlign: "center", color: C.muted, fontSize: 13, padding: 32 }}>No cancelled orders here.</td></tr>}
            {shown.map((r) => {
              const [whoLabel, whoColor, whoBg] = WHO[r.cancelledBy] || [r.cancelledBy, C.muted, "#EEEFF1"];
              const [refLabel, refColor, refBg] = REFUND[r.refundStatus] || [r.refundStatus, C.muted, "#EEEFF1"];
              return (
                <tr key={r.subOrderId}>
                  <Td><button type="button" title="Open the order" onClick={() => onOpenOrder(r.orderId)} style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer", whiteSpace: "nowrap" }}><PlateChip small>{r.orderId}</PlateChip></button></Td>
                  <Td style={{ maxWidth: 260 }}>{r.items || "—"}<span style={{ display: "block", fontSize: 12, color: C.muted }}>{r.supplierName}{r.buyer ? ` · ${r.buyer}` : ""}</span></Td>
                  <Td><Badge label={whoLabel} color={whoColor} bg={whoBg} /></Td>
                  <Td style={{ color: C.muted, whiteSpace: "nowrap" }}>{r.cancelledAt ? new Date(r.cancelledAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}</Td>
                  <Td style={{ maxWidth: 240, fontSize: 12.5 }}>{r.reason || "—"}</Td>
                  <Td align="right" style={{ ...mono, fontWeight: 700 }}>{r.refundAmount != null ? `$${r.refundAmount.toFixed(2)}` : "—"}</Td>
                  <Td>
                    <Badge label={refLabel} color={refColor} bg={refBg} />
                    {r.refundReference && r.refundReference !== "no-payment-taken" && <span style={{ display: "block", ...mono, fontSize: 11.5, color: C.muted, marginTop: 4 }}>{r.refundReference}</span>}
                    {r.refundReference === "no-payment-taken" && <span style={{ display: "block", fontSize: 11.5, color: C.muted, marginTop: 4 }}>No payment had been taken</span>}
                    {r.refundError && !r.refundedAt && <span style={{ display: "block", fontSize: 11.5, color: C.redInk, marginTop: 4, maxWidth: 260 }}>{r.refundError}</span>}
                    {r.canMarkRefunded && (
                      <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                        {r.canRetry && <button type="button" disabled={busyId === r.subOrderId} onClick={() => act(r.subOrderId, () => retryCancellationRefund(getStoredToken(), r.subOrderId))} style={{ ...body, height: 30, padding: "0 12px", borderRadius: 8, border: "none", background: C.signal, color: C.onSignal, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>Try again</button>}
                        <input data-leap-plain="" aria-label={`Refund reference for ${r.orderId}`} placeholder="Stripe / PayPal reference" value={refs[r.subOrderId] || ""} onChange={(e) => setRefs({ ...refs, [r.subOrderId]: e.target.value })}
                          style={{ ...body, height: 30, width: 170, boxSizing: "border-box", padding: "0 10px", borderRadius: 8, border: `1px solid ${C.lineStrong}`, fontSize: 12 }} />
                        <button type="button" disabled={busyId === r.subOrderId || (refs[r.subOrderId] || "").trim().length < 3} onClick={() => act(r.subOrderId, () => markCancellationRefunded(getStoredToken(), r.subOrderId, refs[r.subOrderId]))}
                          style={{ ...body, height: 30, padding: "0 12px", borderRadius: 8, border: `1px solid ${C.lineStrong}`, background: "#fff", color: C.ink, fontSize: 12, fontWeight: 700, cursor: "pointer", opacity: (refs[r.subOrderId] || "").trim().length < 3 ? 0.5 : 1 }}>Mark refunded</button>
                      </div>
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function OrdersPage({ onOpenOrder, onSessionExpired }) {
  const [orders, setOrders] = useState([]);
  const [loadState, setLoadState] = useState("loading"); // loading | ready | error
  const [errorMessage, setErrorMessage] = useState(null);
  const [filter, setFilter] = useState("all");
  // Refused by a supplier or not answered in 24 hours: their own tab, with Needs attention / Handled (each counted).
  const [refused, setRefused] = useState({ open: [], handled: [] });
  const [exporting, setExporting] = useState(null);      // { done, total } while the export fetches each order's detail
  // The redesign (approved mockup): tick orders to act on several at once; click a row to see it in the side panel (the order number opens it).
  const [picked, setPicked] = useState(() => new Set());
  const [previewId, setPreviewId] = useState(null);
  // patch-orders-fit: on a narrower screen the side panel floats over the right of the list, so the list keeps room for its columns
  const [roomy, setRoomy] = useState(() => typeof window === "undefined" || window.innerWidth >= 1366);
  useEffect(() => { const on = () => setRoomy(window.innerWidth >= 1366); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  const togglePick = (id) => setPicked((cur) => { const next = new Set(cur); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const loadRefused = () => Promise.all([fetchSupplierResponses(getStoredToken(), "open"), fetchSupplierResponses(getStoredToken(), "handled")])
    .then(([open, handled]) => setRefused({ open: Array.isArray(open) ? open : [], handled: Array.isArray(handled) ? handled : [] }))
    .catch((err) => { if (err instanceof SessionExpiredError) onSessionExpired(); });
  useEffect(() => { loadRefused(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(loadRefused, { enabled: loadState === "ready" });
  // Orders > Cancelled (migration 145): every cancelled part, by whom, why, and its refund
  const [cancellations, setCancellations] = useState([]);
  const loadCancellations = () => fetchCancellations(getStoredToken())
    .then((list) => setCancellations(Array.isArray(list) ? list : []))
    .catch((err) => { if (err instanceof SessionExpiredError) onSessionExpired(); });
  useEffect(() => { loadCancellations(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(loadCancellations, { enabled: loadState === "ready" });
  const [photoCount, reloadPhotoCount] = usePhotoCheckCount(loadState === "ready", onSessionExpired);      // Orders > Photo check (patch-direct-inspection)

  useEffect(() => {
    let cancelled = false;
    fetchOrders(getStoredToken())
      .then((data) => {
        if (cancelled) return;
        setOrders(data);
        setLoadState("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof SessionExpiredError) {
          onSessionExpired();
          return;
        }
        setErrorMessage(err.message);
        setLoadState("error");
      });
    return () => { cancelled = true; };
  }, [onSessionExpired]);
  useAutoRefresh(() => fetchOrders(getStoredToken()).then(setIfChanged(setOrders)), { enabled: loadState === "ready" });

  // Confirmed with the person: the filter now follows the real,
  // live hubStatus instead of the disconnected raw orders.status
  // field. An order with no real hub shipment yet (too early) shows
  // only under "All" -- excluded from every specific real filter.
  const TO_SHIP_HUB_STATUSES = ["awaiting_receipt", "received", "opened", "inspected", "packed"];
  // Need assign: at least one (not cancelled, not refused) supplier part has no hub yet
  const needsAssign = (o) => Boolean(o.assigned) && o.assigned.of > 0 && o.assigned.done < o.assigned.of && o.status !== "cancelled";
  const matches = (o, f) => {
    if (f === "all") return true;
    if (f === "ended") return Boolean(o.progress && o.progress.ended);      // finished through a hub-found fault (patch-orders-fault-done)
    if (f === "assign") return needsAssign(o);
    if (f === "waiting") return Number(o.answerWaiting || 0) > 0;      // patch-orders-navy: the "Waiting for supplier" card
    if (o.hubStatus == null) return false;
    if (f === "to_ship") return TO_SHIP_HUB_STATUSES.includes(o.hubStatus);
    if (f === "shipped") return o.hubStatus === "shipped_to_buyer";
    if (f === "delivered") return o.hubStatus === "delivered";
    if (f === "dispute") return o.hubStatus === "flagged" || o.hubStatus === "returned_to_supplier" || o.hubStatus === "discarded_at_hub";      // open fault cases only: finished ones read "closed"
    return false;
  };
  const refusedOrderIds = new Set([...refused.open, ...refused.handled].map((r) => r.orderId));
  // each tab shows how many orders it holds (Refused: the orders with a refused or unanswered supplier part, open or handled)
  const refundWaiting = cancellations.filter((c) => c.canMarkRefunded).length;
  const countOf = (f) => (f === "rules" ? null : f === "photos" ? photoCount : f === "cancelled" ? cancellations.length : f === "refused" ? refusedOrderIds.size : orders.filter((o) => matches(o, f)).length);      // Rules: no count
  const filtered = filter === "refused" ? orders.filter((o) => refusedOrderIds.has(o.id)) : orders.filter((o) => matches(o, filter));
  const filters = [["all", "All"], ["assign", "Need assign"], ["photos", "📷 Photo check"], ["to_ship", "To ship"], ["shipped", "Shipped"], ["delivered", "Delivered"], ["ended", "Replaced / refunded"], ["dispute", "Disputes"], ["refused", "Refused"], ["cancelled", "Cancelled"], ["rules", "⚙ Rules"]];
  const redCount = (id) => (id === "refused" && refused.open.length > 0) || (id === "assign" && countOf("assign") > 0) || (id === "photos" && photoCount > 0) || (id === "cancelled" && refundWaiting > 0);      // red while something waits

  return (
    <div>
      <TopBar title="Orders" subtitle={loadState === "ready" ? `${orders.length} orders across all suppliers` : "Loading…"} />
      {/* patch-orders-navy (mockup A): navy number cards (each opens its list), then the filters on a navy bar with Export */}
      {(() => {
        const soon = Date.now() + 3600 * 1000;
        const dueSoon = orders.filter((x) => Number(x.answerWaiting || 0) > 0 && x.answerDueAt && new Date(x.answerDueAt).getTime() < soon).length;
        const kpis = [
          { id: "assign", label: "Need assign", value: countOf("assign"), note: countOf("assign") ? "choose a hub now" : "nothing to assign", hot: countOf("assign") > 0 },
          { id: "waiting", label: "Waiting for supplier", value: countOf("waiting"), note: dueSoon ? `${dueSoon} answer${dueSoon === 1 ? "" : "s"} due < 1 h` : "to accept or refuse", hot: dueSoon > 0 },
          { id: "to_ship", label: "At hubs", value: countOf("to_ship"), note: "in inspection or packed" },
          { id: "shipped", label: "On the way", value: countOf("shipped"), note: "shipped to buyers" },
          { id: "dispute", label: "Disputes", value: countOf("dispute"), note: "problem found at hub", hot: countOf("dispute") > 0 },
          { id: "cancelled", label: "Refunds to mark", value: refundWaiting, note: "cancelled, not refunded", hot: refundWaiting > 0 },
        ];
        return loadState === "ready" && (
          <div data-testid="orders-kpis" style={{ padding: "12px 20px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
            {kpis.map((k) => (
              <button key={k.id} type="button" aria-pressed={filter === k.id} onClick={() => setFilter(k.id)} data-testid={`orders-kpi-${k.id}`}
                style={{ ...body, textAlign: "left", minWidth: 0, cursor: "pointer", border: "none", borderRadius: 12, padding: "9px 12px", color: "#fff",
                  background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, boxShadow: filter === k.id ? `0 0 0 2px ${C.signal}, 0 6px 16px rgba(7,32,47,.25)` : "0 6px 16px rgba(7,32,47,.18)" }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{k.label}</div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 2, minWidth: 0 }}>
                  <span style={{ ...mono, fontSize: 20, fontWeight: 700, color: k.hot ? "#FF8A7A" : "#fff" }}>{Number(k.value || 0).toLocaleString()}</span>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: C.onNavyMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{k.note}</span>
                </div>
              </button>
            ))}
          </div>
        );
      })()}
      <div style={{ margin: "10px 20px 0", padding: "8px 10px", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <div role="group" aria-label="Filter orders" style={{ display: "flex", flexWrap: "wrap", gap: 4, minWidth: 0 }}>
          {filters.map(([id, label]) => {
            const active = filter === id; const n = countOf(id); const red = redCount(id);
            return (
              <button key={id} type="button" aria-pressed={active} title={n != null ? `${label}: ${n}` : undefined} onClick={() => setFilter(id)}
                style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 10px", borderRadius: 8, border: "none", cursor: "pointer", whiteSpace: "nowrap",
                  background: active ? C.signal : "transparent", color: active ? C.onSignal : "#C9D6E0", fontSize: 12.5, fontWeight: 700 }}>
                {label}
                {n != null && <span aria-hidden="true" data-testid={`orders-count-${id}`} style={{ ...mono, fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "1px 7px",
                  background: red ? C.red : active ? C.navy : "rgba(255,255,255,0.12)", color: red ? "#fff" : active ? C.signal : "#fff" }}>{n}</span>}
              </button>
            );
          })}
        </div>
        <button
          data-testid="orders-export"
          disabled={filtered.length === 0 || Boolean(exporting)}
          onClick={async () => {
            setExporting({ done: 0, total: filtered.length });
            try {
              await exportOrdersWorkbook({ orders: filtered, tabName: filter, onProgress: (done, total) => setExporting({ done, total }) });
            } catch (err) {
              if (err instanceof SessionExpiredError) return onSessionExpired();
              setErrorMessage(err.message);
            } finally {
              setExporting(null);
            }
          }}
          style={{ ...toolbarButtonStyle(filtered.length === 0 || Boolean(exporting)), height: 32, flexShrink: 0, background: "rgba(255,255,255,0.1)", color: "#fff", border: "1px solid rgba(255,255,255,0.25)", ...(filter === "rules" || filter === "cancelled" || filter === "photos" ? { display: "none" } : {}) }}
        >
          <Download size={13} /> {exporting ? `Exporting… ${exporting.done}/${exporting.total}` : "Export"}
        </button>
      </div>
      <div style={{ padding: "12px 20px 20px" }}>
        {loadState === "loading" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading orders…</div></Card>}
        {filter === "rules" && <NoAnswerRulesCard onSessionExpired={onSessionExpired} />}
        {filter === "photos" && <PhotoCheckSection onOpenOrder={onOpenOrder} onSessionExpired={onSessionExpired} onChanged={reloadPhotoCount} />}
        {filter === "refused" && <RefusedOrdersSection onSessionExpired={onSessionExpired} counts={{ open: refused.open.length, handled: refused.handled.length }} onChanged={loadRefused} />}
        {filter === "cancelled" && <CancelledOrdersSection rows={cancellations} onOpenOrder={onOpenOrder} onSessionExpired={onSessionExpired} onChanged={loadCancellations} />}
        {loadState === "error" && (
          <Card>
            <div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>
              Couldn't load orders: {errorMessage}
            </div>
          </Card>
        )}
        {loadState === "ready" && filter !== "refused" && filter !== "rules" && filter !== "cancelled" && filter !== "photos" && (() => {
          const shownIds = filtered.map((o) => o.id);
          const pickedShown = shownIds.filter((id) => picked.has(id));
          const allPicked = shownIds.length > 0 && pickedShown.length === shownIds.length;
          const preview = previewId ? orders.find((o) => o.id === previewId) : null;
          return (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {pickedShown.length > 0 && (
            <div data-testid="orders-bulk-bar" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "10px 14px", borderRadius: 10, background: C.navy, color: "#fff", boxShadow: SHADOW.navyRaised }}>
              <b style={{ ...body, fontSize: 13.5 }}>{pickedShown.length} selected</b>
              <span style={{ ...body, fontSize: 12.5, color: C.onNavyMuted }}>of {shownIds.length} in this list</span>
              <span style={{ marginLeft: "auto", display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" disabled={Boolean(exporting)} onClick={async () => {
                  const chosen = filtered.filter((o) => picked.has(o.id));
                  setExporting({ done: 0, total: chosen.length });
                  try { await exportOrdersWorkbook({ orders: chosen, tabName: `${filter}-selected`, onProgress: (done, total) => setExporting({ done, total }) }); }
                  catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setErrorMessage(err.message); }
                  finally { setExporting(null); }
                }} style={{ ...body, height: 32, padding: "0 14px", borderRadius: 8, border: "none", background: C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 800, cursor: "pointer", boxShadow: SHADOW.goldRaised }}>
                  {exporting ? `Exporting… ${exporting.done}/${exporting.total}` : "Export selected"}
                </button>
                <button type="button" onClick={() => setPicked(new Set())} style={{ ...body, height: 32, padding: "0 14px", borderRadius: 8, border: `1px solid ${C.onNavyMuted}`, background: "transparent", color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Clear</button>
              </span>
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: preview && roomy ? "minmax(0, 1fr) 300px" : "minmax(0, 1fr)", gap: 12, alignItems: "start" }}>
          <Card style={{ minWidth: 0, overflow: "hidden" }}>      {/* patch-orders-fit: every column shrinks with the screen, never a sideways slider */}
            <table data-testid="orders-table" style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
              <colgroup><col style={{ width: 40 }} /><col style={{ width: 104 }} /><col style={{ width: "24%" }} /><col style={{ width: "9%" }} /><col style={{ width: "15%" }} /><col style={{ width: "15%" }} /><col style={{ width: "12%" }} /><col /></colgroup>
              <thead>
                <tr><th style={{ ...body, background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", textAlign: "left", padding: "8px 10px", whiteSpace: "nowrap" }}><input type="checkbox" aria-label="Select all orders in this list" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(shownIds))} /></th><th style={{ ...body, background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", textAlign: "left", padding: "8px 10px", whiteSpace: "nowrap" }}>Order</th><th style={{ ...body, background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", textAlign: "left", padding: "8px 10px", whiteSpace: "nowrap" }}>Supplier → buyer</th><th style={{ ...body, background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", textAlign: "right", padding: "8px 10px", whiteSpace: "nowrap" }}>Total</th><th style={{ ...body, background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", textAlign: "left", padding: "8px 10px", whiteSpace: "nowrap" }}>Progress</th><th style={{ ...body, background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", textAlign: "left", padding: "8px 10px", whiteSpace: "nowrap" }}>Hub</th><th style={{ ...body, background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", textAlign: "left", padding: "8px 10px", whiteSpace: "nowrap" }}>Supplier status</th><th style={{ ...body, background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", textAlign: "left", padding: "8px 10px", whiteSpace: "nowrap" }}></th></tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr><td colSpan={8} style={{ ...body, textAlign: "center", color: C.muted, fontSize: 13, padding: 32 }}>No orders match this filter.</td></tr>
                )}
                {filtered.map(o => {
                  const hubMeta = getHubStatusMeta(o.hubStatus);
                  const pr = o.progress || { percent: 0, label: "—", cancelled: false, flagged: false };
                  const barColor = pr.flagged ? C.red : pr.percent === 100 ? C.gauge : C.torque;
                  const asg = o.assigned || { done: 0, of: 0 };
                  const placed = new Date(o.placedAt);
                  const ddmmyy = `${String(placed.getDate()).padStart(2, "0")}/${String(placed.getMonth() + 1).padStart(2, "0")}/${String(placed.getFullYear()).slice(2)}`;
                  return (
                    <tr key={o.id} onClick={() => setPreviewId((cur) => (cur === o.id ? null : o.id))} onDoubleClick={() => onOpenOrder(o.id)} aria-selected={previewId === o.id || picked.has(o.id)}
                      style={{ cursor: "pointer", background: previewId === o.id ? C.goldTint : picked.has(o.id) ? "#FEF8E7" : undefined }}>
                      <Td style={{ padding: "8px 4px 8px 12px", textOverflow: "clip" }}><input type="checkbox" aria-label={`Select ${o.id}`} checked={picked.has(o.id)} onClick={(e) => e.stopPropagation()} onChange={() => togglePick(o.id)} /></Td>
                      <Td><button type="button" title="Open the order" onClick={(e) => { e.stopPropagation(); onOpenOrder(o.id); }} style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer", whiteSpace: "nowrap" }}><PlateChip small>{o.id}</PlateChip></button>
                        <div style={{ ...body, fontSize: 11, color: C.muted, marginTop: 3 }}>{ddmmyy}</div></Td>
                      <Td style={{ minWidth: 0 }}>
                        <div style={{ ...body, fontSize: 12.5, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}><SupplierFlags list={o.supplierFlags} /></div>
                        <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>→ <BuyerWithFlag delivery={o.delivery}>{o.buyerName || (o.guestEmail ? `Guest · ${o.guestEmail}` : (o.userId || "—"))}{o.delivery?.city ? ` · ${o.delivery.city}` : ""}</BuyerWithFlag></div>
                      </Td>
                      <Td align="right" style={{ ...mono, fontWeight: 700, whiteSpace: "nowrap" }}>{Number(o.total).toFixed(2)}<div style={{ ...body, fontSize: 10.5, color: C.muted, fontWeight: 600 }}>{o.currencyCode}</div></Td>
                      <Td>
                        {pr.cancelled ? <Badge label="Cancelled" color={C.muted} bg="#EEEFF1" /> : (
                          <div data-testid={`delivery-bar-${o.id}`} title={pr.label} style={{ minWidth: 0 }}>
                            <div style={{ ...body, display: "flex", justifyContent: "space-between", gap: 6, fontSize: 11, color: C.muted, marginBottom: 3 }}><span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pr.label}</span><b style={{ color: barColor }}>{pr.percent}%</b></div>
                            <div style={{ height: 7, borderRadius: 4, background: "#EEF0F3", overflow: "hidden" }}><div style={{ height: "100%", width: `${pr.percent}%`, background: barColor, borderRadius: 4 }} /></div>
                          </div>
                        )}
                      </Td>
                      <Td style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {o.hubStatus ? <Badge label={hubMeta.label} color={hubMeta.color} bg={hubMeta.bg} /> : null}
                        {asg.of > 0 && (
                          <div style={{ ...body, display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 700, color: asg.done >= asg.of ? C.gauge : C.red, whiteSpace: "nowrap", overflow: "hidden", marginTop: o.hubStatus ? 3 : 0 }}>
                            <span style={{ width: 8, height: 8, borderRadius: "50%", background: asg.done >= asg.of ? C.gauge : C.red, flexShrink: 0 }} />
                            {asg.done >= asg.of ? "Assigned" : asg.of > 1 ? `Not assigned (${asg.done}/${asg.of})` : "Not assigned"}
                          </div>
                        )}
                        {!o.hubStatus && asg.of === 0 && <span style={{ color: C.muted }}>—</span>}
                      </Td>
                      <Td style={{ overflow: "visible", whiteSpace: "normal" }}><AdminSupplierStatus o={o} testId={`admin-answer-chip-${o.id}`} /></Td>
                      <Td align="right" style={{ padding: "8px 8px 8px 0", textOverflow: "clip" }}><button type="button" aria-label={`Open ${o.id}`} onClick={(e) => { e.stopPropagation(); onOpenOrder(o.id); }} style={{ border: "none", background: "transparent", cursor: "pointer", padding: 4, display: "inline-flex" }}><ChevronRight size={15} color={C.muted} /></button></Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          {preview && (roomy
            ? <OrderPreviewPanel order={preview} onOpen={() => onOpenOrder(preview.id)} onClose={() => setPreviewId(null)} />
            : <div style={{ position: "fixed", right: 20, top: 72, width: 300, maxHeight: "calc(100vh - 92px)", overflowY: "auto", zIndex: 50, borderRadius: 14, boxShadow: "0 18px 40px rgba(7,32,47,0.35)" }}><OrderPreviewPanel order={preview} onOpen={() => onOpenOrder(preview.id)} onClose={() => setPreviewId(null)} /></div>)}
          </div>
          </div>
          );
        })()}
      </div>
    </div>
  );
}

// The Orders page's side panel: the clicked order at a glance (progress, buyer, money, hub, supplier answer), and the way into it.
function OrderPreviewPanel({ order: o, onOpen, onClose }) {
  const hubMeta = getHubStatusMeta(o.hubStatus);
  const pr = o.progress || { percent: 0, label: "—", cancelled: false, flagged: false };
  const barColor = pr.flagged ? C.red : pr.percent === 100 ? C.gauge : C.torque;
  const asg = o.assigned || { done: 0, of: 0 };
  const lbl = { ...body, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted };
  const fact = (label, value) => <div><div style={lbl}>{label}</div><div style={{ ...body, fontSize: 13, color: C.ink, marginTop: 4 }}>{value}</div></div>;
  return (
    <aside aria-label={`Order ${o.id}`} data-testid="order-preview" style={{ position: "sticky", top: 16, background: C.card, border: `1px solid ${C.line}`, borderRadius: 12, boxShadow: SHADOW.card, padding: 16, display: "flex", flexDirection: "column", gap: 12, overflow: "hidden", minWidth: 0 }}>
      <div style={{ margin: "-16px -16px 0", padding: 16, background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, color: "#fff", display: "flex", flexDirection: "column", gap: 10 }}>      {/* patch-orders-navy: the panel's top is navy */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div><div style={{ ...lbl, color: C.signal }}>Order</div><div style={{ ...mono, fontSize: 19, fontWeight: 700, color: "#fff", marginTop: 2 }}>{o.id}</div></div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {pr.cancelled ? <Badge label="Cancelled" color={C.muted} bg="#EEEFF1" /> : o.hubStatus ? <Badge label={hubMeta.label} color={hubMeta.color} bg={hubMeta.bg} /> : null}
          <button type="button" aria-label="Close the preview" onClick={onClose} style={{ width: 30, height: 30, borderRadius: 8, border: `1px solid ${C.line}`, background: C.card, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><X size={14} /></button>
        </div>
      </div>
      {!pr.cancelled && (
        <div>
          <div style={{ ...body, display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "#fff", marginBottom: 6 }}><b>{pr.label}</b><span style={{ ...mono, fontWeight: 700, color: pr.flagged ? "#FF8A7A" : C.signal }}>{pr.percent}%</span></div>
          <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.15)", overflow: "hidden" }}><div style={{ height: "100%", width: `${pr.percent}%`, background: pr.flagged ? C.red : C.signal, borderRadius: 999 }} /></div>
        </div>
      )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 14 }}>
        {fact("Buyer", <BuyerWithFlag delivery={o.delivery}>{o.buyerName || (o.guestEmail ? `Guest · ${o.guestEmail}` : "—")}</BuyerWithFlag>)}
        {fact("Total", <span style={{ ...mono, fontWeight: 700 }}>{Number(o.total).toFixed(2)} {o.currencyCode}</span>)}
        {fact("Placed", o.placedAt ? new Date(o.placedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—")}
        {fact("Hub", asg.of === 0 ? "—" : asg.done >= asg.of ? "Assigned" : asg.of > 1 ? `Not assigned (${asg.done} of ${asg.of})` : "Not assigned")}
      </div>
      <OrderPlaces order={o} />
      <div><div style={lbl}>Supplier status</div><div style={{ marginTop: 6 }}><AdminSupplierStatus o={o} testId={`preview-answer-chip-${o.id}`} /></div></div>
      <button type="button" onClick={onOpen} style={{ ...body, height: 40, borderRadius: 10, border: "none", background: C.signal, color: C.onSignal, fontSize: 13.5, fontWeight: 800, cursor: "pointer", boxShadow: SHADOW.goldRaised, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}>Open order <ChevronRight size={15} /></button>
      <div style={{ ...body, fontSize: 11.5, color: C.muted, textAlign: "center" }}>Tip: double-click a row to open it straight away.</div>
    </aside>
  );
}

// Real hub assignment + evidence trail, shown inline on each supplier
// sub-order in the Order detail page. If no hub is assigned yet, shows a
// real picker (an admin must assign one before the supplier can mark
// their leg 'shipped' — see services/api/README.md's Inspection Hubs
// section). If a hub_shipment already exists, shows the real status and
// the full step-by-step evidence trail (photos, notes, who, when).
//
// Uses a key tied to hubId at the call site (see below) to force a
// clean remount when a sub-order transitions from unassigned to
// assigned — found via testing that without this, the panel could fail
// to reliably reflect the new state after the interactive assign action,
// a real bug not just a test artifact.
function HubAssignmentPanel({ subOrder, onAssigned, onSessionExpired }) {
  const [hubs, setHubs] = useState([]);
  const [selectedHubId, setSelectedHubId] = useState("");
  const [isAssigning, setIsAssigning] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    if (!subOrder.hubId) {
      fetchHubLocations().then((list) => { setHubs(list); if (!subOrder.awaitingHub && Array.isArray(list) && list.length === 1) setSelectedHubId(list[0].id); }).catch((e) => setErrorMessage(e.message));      // one hub: already picked
    }
  }, [subOrder.hubId]);

  const handleAssign = async () => {
    if (!selectedHubId) return;
    setIsAssigning(true);
    setErrorMessage(null);
    try {
      await (selectedHubId === "__direct__" ? assignDirectToSubOrder(getStoredToken(), subOrder.subOrderId) : assignHubToSubOrder(getStoredToken(), subOrder.subOrderId, selectedHubId));      // patch-route-choice
      onAssigned();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsAssigning(false);
    }
  };

  // patch-order-hub-passport (view B): the whole hub area is one navy box. Left: the route / what the hub did, newest first;
  // right: what to do now (choose the route) or the proof of delivery.
  const box = { marginTop: 10, borderRadius: 14, padding: 14, color: "#fff", position: "relative", overflow: "hidden", background: `linear-gradient(150deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 140%)`, boxShadow: "0 8px 22px rgba(7,32,47,0.22)",
    display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 14 };
  const gold = { ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: C.signal };
  const rowLine = "1px solid rgba(255,255,255,0.08)";
  const todo = (title, sub) => (
    <div key={title} style={{ display: "flex", gap: 10, padding: "7px 0", borderBottom: rowLine }}>
      <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: "50%", marginTop: 4, flexShrink: 0, border: "1.5px solid rgba(255,255,255,0.35)" }} />
      <div style={{ minWidth: 0 }}>
        <div style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.onNavyMuted }}>{title}</div>
        {sub && <div style={{ ...body, fontSize: 11.5, color: C.onNavyMuted, opacity: 0.8 }}>{sub}</div>}
      </div>
    </div>
  );

  if (!subOrder.hubId) {
    const choice = (id, icon, title, sub) => {
      const on = selectedHubId === id;
      return (
        <label key={id} style={{ ...body, display: "flex", alignItems: "center", gap: 10, padding: "9px 10px", borderRadius: 9, cursor: "pointer", fontSize: 12.5,
          background: on ? "#fff" : "rgba(255,255,255,0.08)", color: on ? C.ink : "#fff", boxShadow: on ? `0 0 0 2px ${C.signal}` : "none" }}>
          <input type="radio" name={`route-${subOrder.subOrderId}`} checked={on} onChange={() => setSelectedHubId(id)} style={{ margin: 0 }} />
          <span aria-hidden="true">{icon}</span><b style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</b>
          {sub && <span style={{ marginLeft: "auto", fontSize: 11, color: on ? C.muted : C.onNavyMuted, whiteSpace: "nowrap" }}>{sub}</span>}
        </label>
      );
    };
    return (
      <div data-testid="hub-passport" style={box}>
        <div style={{ minWidth: 0 }}>
          <div style={gold}>Route</div>
          <div style={{ ...body, fontSize: 14, fontWeight: 800 }}>{subOrder.awaitingHub ? "Not chosen yet" : "No inspection hub yet"}</div>
          <div style={{ marginTop: 8 }}>
            {todo("Supplier sends it", subOrder.awaitingHub ? "starts when you choose the route" : "needs a hub first")}
            {todo("Hub receives and checks it", "photos and notes appear here")}
            {todo("Packed and shipped to the buyer")}
            {todo("Delivered", "proof of delivery appears here")}
          </div>
        </div>
        <div style={{ minWidth: 0, borderRadius: 12, padding: 12, background: "rgba(249,179,23,0.10)", border: "1px solid rgba(249,179,23,0.45)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: "50%", background: C.signal, color: C.onSignal, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 900, flexShrink: 0 }}>!</span>
            <div><div style={gold}>Action needed</div><div style={{ ...body, fontSize: 13, fontWeight: 800 }}>{subOrder.awaitingHub ? "Choose the route for this part" : "Choose the inspection hub"}</div></div>
          </div>
          <div style={{ ...body, fontSize: 11.5, color: C.onNavyMuted, lineHeight: 1.45, marginTop: 8 }}>
            {subOrder.awaitingHub
              ? "The supplier has not got this order yet. It is sent to them, and their answer time starts, when you assign. Direct to buyer: the supplier sends 6 photos for your check, then ships to the buyer."
              : "Needed before the supplier can ship this part."}
          </div>
          <div role="radiogroup" aria-label="Route" style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 10 }}>
            {hubs.map((h) => choice(h.id, "🏭", h.name, h.region))}
            {subOrder.awaitingHub && choice("__direct__", "🚚", "Direct to buyer", "photo check first")}
            {hubs.length === 0 && !errorMessage && <div style={{ ...body, fontSize: 12, color: C.onNavyMuted }}>Loading the hubs…</div>}
          </div>
          <button type="button" disabled={isAssigning || !selectedHubId} onClick={handleAssign}
            style={{ ...body, width: "100%", height: 40, marginTop: 10, borderRadius: 10, border: "none", fontSize: 13, fontWeight: 800, cursor: isAssigning || !selectedHubId ? "default" : "pointer",
              background: isAssigning || !selectedHubId ? "rgba(255,255,255,0.18)" : C.signal, color: isAssigning || !selectedHubId ? C.onNavyMuted : C.onSignal, boxShadow: isAssigning || !selectedHubId ? "none" : SHADOW.goldRaised }}>
            {isAssigning ? "Assigning…" : subOrder.awaitingHub ? "Assign and send to the supplier" : "Assign hub"}
          </button>
          {errorMessage && <div role="alert" style={{ ...body, fontSize: 11.5, color: "#FF8A7A", marginTop: 6 }}>{errorMessage}</div>}
        </div>
      </div>
    );
  }

  const shipment = subOrder.hubShipment;
  const events = shipment && Array.isArray(shipment.events) ? [...shipment.events].reverse() : [];
  const st = shipment ? (shipment.status === "flagged" && shipment.resolvedAt ? "closed" : shipment.status) : null;
  const sm = st ? (HUB_STATUS_META[st] || { label: st.replace(/_/g, " "), color: C.muted, bg: "#EEEFF1" }) : null;
  const STEP = { ...Object.fromEntries(Object.entries(HUB_STATUS_META).map(([k, v]) => [k, v.label])), awaiting_receipt: "Supplier sent it to the hub" };
  const NEXT = { awaiting_receipt: ["Hub receives and checks it", "Packed and shipped to the buyer", "Delivered"], received: ["Checked and packed", "Shipped to the buyer", "Delivered"], opened: ["Checked and packed", "Shipped to the buyer", "Delivered"],
    inspected: ["Packed", "Shipped to the buyer", "Delivered"], packed: ["Shipped to the buyer", "Delivered"], shipped_to_buyer: ["Delivered"] };
  const hm = (t) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div data-testid="hub-passport" style={box}>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <div style={gold}>Inspection hub</div>
            <div style={{ ...body, fontSize: 14, fontWeight: 800, overflowWrap: "anywhere" }}>{subOrder.hubName}</div>
          </div>
          {sm && <span style={{ marginLeft: "auto" }}><Badge label={sm.label} color={sm.color} bg={sm.bg} /></span>}
        </div>
        <ol style={{ listStyle: "none", margin: "8px 0 0", padding: 0 }}>
          {!shipment && todo("Waiting for the supplier to ship it", "no steps yet")}
          {events.map((e, k) => (
            <li key={e.id || k} style={{ display: "flex", gap: 10, padding: "7px 0", borderBottom: rowLine }}>
              <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: "50%", marginTop: 4, flexShrink: 0, background: k === 0 ? (e.step === "flagged" ? C.red : C.signal) : "#5FA0C8", boxShadow: k === 0 ? "0 0 0 3px rgba(249,179,23,0.22)" : "none" }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                  <b style={{ ...body, fontSize: 12.5, color: e.step === "flagged" ? "#FF8A7A" : "#fff" }}>{STEP[e.step] || e.step.replace(/_/g, " ")}</b>
                  <span style={{ ...mono, fontSize: 11, color: C.onNavyMuted, marginLeft: "auto", whiteSpace: "nowrap" }}>{hm(e.createdAt)}</span>
                </div>
                <div style={{ ...body, fontSize: 11.5, color: C.onNavyMuted }}>
                  {e.performer && <StaffChip person={e.performer} size={22} dark style={{ margin: "3px 0" }} />}
                  <div>{[e.performer ? null : e.performedBy, e.trackingNumber ? `tracking ${e.trackingNumber}` : null, e.photos?.length ? `${e.photos.length} photo${e.photos.length === 1 ? "" : "s"}` : null].filter(Boolean).join(" · ")}</div>
                </div>
                {e.notes && <div style={{ ...body, fontSize: 12, color: "#fff", marginTop: 4, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, padding: "5px 9px" }}>{e.notes}</div>}
                {e.photos?.length > 0 && (
                  <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 5 }}>
                    {e.photos.map((url, i) => (
                      <EnlargeablePhoto key={i} src={`${API_BASE_URL}${url}`} style={{ width: 38, height: 38, objectFit: "cover", borderRadius: 7, border: "1px solid rgba(255,255,255,0.18)" }} />
                    ))}
                  </div>
                )}
              </div>
            </li>
          ))}
          {shipment && (NEXT[st] || []).map((t) => todo(t, null))}
        </ol>
      </div>
      <DeliveryProofPanel proof={shipment?.deliveryProof} attempts={shipment?.deliveryAttempts} apiBase={API_BASE_URL} delivered={st === "delivered"} />
    </div>
  );
}


// Real supplier detail view (new) -- closes a real gap: there was no
// way to view a single specific supplier's real profile + real
// product listings at all before this. Deliberately scoped to profile
// + real products for this pass -- see the backend route's own
// comment for why orders/payouts-by-supplier are a real, separate,
// larger addition, not built here.
// A supplier's return address (migration 092), on the supplier's page: where the inspection hub sends a faulty unit back to.
// The supplier normally enters it themselves in Settings; admin can add or correct it here (it is audit-logged).
function SupplierReturnAddressCard({ supplierId, onSessionExpired }) {
  const [address, setAddress] = useState(undefined); // undefined = loading, null = nothing entered yet
  const [loadError, setLoadError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetchSupplierReturnAddress(getStoredToken(), supplierId)
      .then((data) => setAddress(data || null))
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setLoadError(err.message);
        setAddress(null);
      });
  }, [supplierId]); // eslint-disable-line react-hooks/exhaustive-deps

  // EditDialog resets its form whenever `fields` changes identity, so this is memoised on what is being edited.
  const fields = React.useMemo(() => (editing ? [
    { key: "contactName", label: "Contact name", value: address?.contactName || "" },
    { key: "phone", label: "Phone number", value: address?.phone || "" },
    { key: "address", label: "Full address", value: address?.address || "" },
  ] : null), [editing, address]);

  const handleSave = async (values) => {
    setIsSaving(true);
    setSaveError(null);
    try {
      setAddress(await saveSupplierReturnAddress(getStoredToken(), supplierId, values));
      setEditing(false);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setSaveError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card
      title="Return address"
      action={
        address !== undefined && (
          <button onClick={() => { setSaveError(null); setEditing(true); }} style={{ ...body, padding: "6px 12px", borderRadius: 7, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
            {address ? "Edit" : "Add"}
          </button>
        )
      }
    >
      <div style={{ padding: 16, ...body, fontSize: 13, color: C.ink }}>
        {loadError && <div style={{ color: C.red }}>Couldn't load the return address: {loadError}</div>}
        {address === undefined && !loadError && <div style={{ color: C.muted }}>Loading…</div>}
        {address === null && !loadError && (
          <div style={{ color: C.amber, fontWeight: 700 }}>
            Not entered yet — the inspection hub will not know where to send a faulty unit back. The supplier can add it in their Settings, or you can add it here.
          </div>
        )}
        {address && (
          <div>
            <div style={{ fontWeight: 700 }}>{address.contactName}</div>
            <div style={{ color: C.muted }}>{address.phone}</div>
            <div style={{ marginTop: 6, whiteSpace: "pre-wrap" }}>{address.address}</div>
          </div>
        )}
      </div>
      <EditDialog
        isOpen={editing}
        title="Return address"
        fields={fields}
        onSave={handleSave}
        onCancel={() => setEditing(false)}
        errorMessage={saveError}
        isSaving={isSaving}
      />
    </Card>
  );
}

function SupplierDetailPage({ supplierId, onBack, onSessionExpired }) {
  const [supplier, setSupplier] = useState(null);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [countryDraft, setCountryDraft] = useState("");
  const [countryArDraft, setCountryArDraft] = useState("");
  const [isEditingCountry, setIsEditingCountry] = useState(false);
  const [isSavingCountry, setIsSavingCountry] = useState(false);
  const pageNav = useContext(NavigationContext);      // patch-supplier-page: an order row opens the order (Back comes back here)

  useEffect(() => {
    fetchSupplierById(getStoredToken(), supplierId)
      .then((data) => { setSupplier(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  }, [supplierId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUpdateCountry = async () => {
    if (!countryDraft.trim()) return;
    setIsSavingCountry(true);
    setErrorMessage(null);
    try {
      const updated = await updateSupplierCountry(getStoredToken(), supplierId, countryDraft.trim(), countryArDraft.trim());
      setSupplier({ ...supplier, country: updated.country, countryAr: updated.countryAr });
      setIsEditingCountry(false);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSavingCountry(false);
    }
  };

  if (loadState === "loading") {
    return (
      <div>
        <div data-leap-header="" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "24px 32px", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)` }}>
          <button onClick={onBack} aria-label="Back" title="Back" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color="#fff" /></button>
          <div style={{ ...disp, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: "#fff" }}>Supplier</div>
        </div>
        <div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading supplier…</div>
      </div>
    );
  }
  if (loadState === "error") {
    return (
      <div>
        <div data-leap-header="" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "24px 32px", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)` }}>
          <button onClick={onBack} aria-label="Back" title="Back" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color="#fff" /></button>
          <div style={{ ...disp, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: "#fff" }}>Supplier</div>
        </div>
        <div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>Couldn't load this supplier: {errorMessage}</div>
      </div>
    );
  }

  // patch-supplier-page: the page is SupplierDossier.jsx (header with the numbers, "Needs you", tabs). The ships-from country with its pencil,
  // the actions (freeze / delete) and the currency, and the return address card stay as they were, passed in.
  return (
    <SupplierDossier supplier={supplier} supplierId={supplierId} onBack={onBack} onSessionExpired={onSessionExpired} errorMessage={errorMessage}
      onOpenOrder={pageNav && pageNav.onOpenOrder ? (orderId) => pageNav.onOpenOrder(orderId) : null}
      actions={<>
        <SupplierDetailActions supplier={supplier} onChanged={(c) => setSupplier((cur) => ({ ...cur, ...c }))} onDeleted={onBack} onSessionExpired={onSessionExpired} />
        <SupplierCurrencyControl supplier={supplier} onChanged={(c) => setSupplier((cur) => ({ ...cur, ...c }))} onSessionExpired={onSessionExpired} />
      </>}
      countryPill={(
              <div style={{ ...body, fontSize: 12.5, color: "#fff", display: "flex", alignItems: "center", gap: 6, background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.18)", borderRadius: 999, padding: "4px 12px" }}>
                <Globe size={13} color={C.onNavyMuted} />
                {isEditingCountry ? (
                  <>
                    <input
                      autoFocus
                      value={countryDraft}
                      onChange={(e) => setCountryDraft(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleUpdateCountry()}
                      placeholder="English"
                      style={{ ...body, fontSize: 12, border: `1px solid ${C.line}`, borderRadius: 6, padding: "3px 8px", width: 110, minHeight: 0 }}
                    />
                    <input
                      value={countryArDraft}
                      onChange={(e) => setCountryArDraft(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleUpdateCountry()}
                      placeholder="العربية"
                      dir="rtl"
                      style={{ ...body, fontSize: 12, border: `1px solid ${C.line}`, borderRadius: 6, padding: "3px 8px", width: 110, minHeight: 0 }}
                    />
                    <button onClick={handleUpdateCountry} disabled={isSavingCountry} style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.signal, background: "none", border: "none", cursor: isSavingCountry ? "default" : "pointer" }}>
                      {isSavingCountry ? "Saving…" : "Save"}
                    </button>
                    <button onClick={() => setIsEditingCountry(false)} disabled={isSavingCountry} style={{ ...body, fontSize: 11.5, color: C.onNavyMuted, background: "none", border: "none", cursor: "pointer" }}>Cancel</button>
                  </>
                ) : (
                  <>
                    <span>Ships from {supplier.country && <><CountryFlag country={supplier.country} />{" "}</>}{supplier.country || "—"}{supplier.countryAr ? <> (<span dir="rtl" style={{ unicodeBidi: "isolate" }}>{supplier.countryAr}</span>)</> : ""}</span>
                    <button onClick={() => { setCountryDraft(supplier.country || ""); setCountryArDraft(supplier.countryAr || ""); setIsEditingCountry(true); }} style={{ background: "none", border: "none", cursor: "pointer", display: "flex", padding: 0 }} title="Edit ships-from country">
                      <Pencil size={12} color={C.signal} />
                    </button>
                  </>
                )}
              </div>
      )}
      returnAddressCard={<SupplierReturnAddressCard supplierId={supplierId} onSessionExpired={onSessionExpired} />}
    />
  );
}

// The order's DELIVERY ADDRESS (migration 094): the address exactly as the buyer typed it, and the ENGLISH version the inspection hub reads and prints.
// The English version is produced automatically when the buyer's address is in Arabic ("auto": a good guess, not a certainty), and can be corrected here.
const ENGLISH_SOURCE_NOTE = {
  same: { text: "Already in English", color: "gauge" },
  auto: { text: "Automatic translation, not yet confirmed by the buyer. Check it before the parcel ships.", color: "amber" },
  buyer: { text: "Confirmed by the buyer", color: "gauge" },
  admin: { text: "Corrected by an admin", color: "gauge" },
};

function OrderAddressCard({ order, onSessionExpired, navy = false }) {
  const [english, setEnglish] = useState(order.addressEnglish);
  const [editing, setEditing] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const original = order.address;

  // EditDialog resets its form whenever `fields` changes identity, so this is memoised on what is being edited.
  const fields = React.useMemo(() => (editing && english ? [
    { key: "recipientName", label: "Recipient name", value: english.recipientName || "" },
    { key: "streetAddress", label: "Street address", value: english.streetAddress || "" },
    { key: "city", label: "City", value: english.city || "" },
    { key: "state", label: "State / region (optional)", value: english.state || "" },
    { key: "country", label: "Country", value: english.country || "" },
  ] : null), [editing, english]);

  const handleSave = async (values) => {
    setIsSaving(true);
    setSaveError(null);
    try {
      setEnglish(await updateOrderAddressEnglish(getStoredToken(), order.id, values));
      setEditing(false);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setSaveError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const lines = (a) => [a.recipientName, a.streetAddress, [a.city, a.state].filter(Boolean).join(", "), a.country].filter(Boolean);
  const note = english ? ENGLISH_SOURCE_NOTE[english.source] : null;
  const label = { ...body, fontSize: 11, fontWeight: 700, letterSpacing: "0.04em", color: C.muted, marginBottom: 4 };

  const dialog = (
    <EditDialog
      isOpen={editing}
      title="English delivery address"
      fields={fields}
      onSave={handleSave}
      onCancel={() => setEditing(false)}
      errorMessage={saveError}
      isSaving={isSaving}
    />
  );
  // patch-order-detail-invoice: inside the order's navy panel, the same address in white on navy
  if (navy) {
    const gl = { ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: C.signal };
    return (
      <div data-testid="order-address" style={{ ...body, fontSize: 12.5, lineHeight: 1.5, color: "#fff" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={gl}>Ship to</span>
          {english && <button type="button" onClick={() => { setSaveError(null); setEditing(true); }} style={{ ...body, padding: 0, border: "none", background: "transparent", color: C.signal, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>Edit English</button>}
        </div>
        {!original && <div style={{ color: C.onNavyMuted, marginTop: 3 }}>No delivery address yet: the buyer has not added one.</div>}
        {original && (
          <div style={{ marginTop: 3 }}>
            {lines(original).map((l, i) => <div key={i} dir="auto" style={{ fontWeight: i === 0 ? 700 : 400 }}>{l}</div>)}
            {(original.phone || original.postalCode) && <div style={{ color: C.onNavyMuted }}>{original.phone}{original.postalCode ? ` · ${original.postalCode}` : ""}</div>}
            {english && (
              <div style={{ marginTop: 8, padding: "8px 10px", borderRadius: 8, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)" }}>
                <div style={{ ...gl, color: C.onNavyMuted, fontSize: 10 }}>English (what the hub sees)</div>
                {lines(english).map((l, i) => <div key={i} style={{ fontWeight: i === 0 ? 700 : 400 }}>{l}</div>)}
                {note && <div style={{ marginTop: 4, fontSize: 11.5, fontWeight: 700, color: note.color === "gauge" ? "#6FD39A" : C.signal }}>{note.text}</div>}
              </div>
            )}
          </div>
        )}
        {dialog}
      </div>
    );
  }
  return (
    <Card
      title="Delivery address"
      action={english && (
        <button onClick={() => { setSaveError(null); setEditing(true); }} style={{ ...body, padding: "6px 12px", borderRadius: 7, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
          Edit English
        </button>
      )}
    >
      <div style={{ padding: 16, ...body, fontSize: 13, color: C.ink }}>
        {!original && <div style={{ color: C.muted }}>No delivery address yet: the buyer has not added one.</div>}
        {original && (
          <>
            <div style={label}>AS ENTERED BY THE BUYER</div>
            {lines(original).map((l, i) => <div key={i} dir="auto">{l}</div>)}
            <div style={{ color: C.muted }}>{original.phone}{original.postalCode ? ` · ${original.postalCode}` : ""}</div>
            {english && (
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.line}` }}>
                <div style={label}>ENGLISH (WHAT THE INSPECTION HUB SEES)</div>
                {lines(english).map((l, i) => <div key={i} style={{ fontWeight: i === 0 ? 700 : 400 }}>{l}</div>)}
                {note && <div style={{ marginTop: 6, fontSize: 12, fontWeight: 700, color: C[note.color] }}>{note.text}</div>}
              </div>
            )}
          </>
        )}
      </div>
      <EditDialog
        isOpen={editing}
        title="English delivery address"
        fields={fields}
        onSave={handleSave}
        onCancel={() => setEditing(false)}
        errorMessage={saveError}
        isSaving={isSaving}
      />
    </Card>
  );
}

function OrderDetailPage({ orderId, onBack, onSessionExpired, onOpenTicket, onOpenSupplierMessages, onOpenShippingCosts }) {
  const [order, setOrder] = useState(null);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [isMessagingBuyer, setIsMessagingBuyer] = useState(false);
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  // Leap cancels the order or some of its parts (migration 145): which parts, why, and how it went
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelPick, setCancelPick] = useState(() => new Set());
  const [cancelReason, setCancelReason] = useState("buyer_request");
  const [cancelNote, setCancelNote] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState(null);
  const [cancelDone, setCancelDone] = useState(null);

  const load = () => {
    fetchOrderById(getStoredToken(), orderId)
      .then((data) => {
        setOrder(data);
        setLoadState("ready");
      })
      .catch((err) => {
        if (err instanceof SessionExpiredError) {
          onSessionExpired();
          return;
        }
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, [orderId]); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => fetchOrderById(getStoredToken(), orderId).then(setIfChanged(setOrder)), { enabled: loadState === "ready" });

  // Confirmed with the person: reuses an existing open ticket for
  // this real order if one exists, rather than always starting a
  // fresh one -- then navigates straight into that real thread.
  const handleMessageBuyer = async () => {
    setIsMessagingBuyer(true);
    try {
      const { id } = await createTicketForOrder(getStoredToken(), orderId);
      onOpenTicket(id);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsMessagingBuyer(false);
    }
  };

  // Confirmed with the person: a single-supplier order jumps
  // straight into that real supplier's existing thread; a
  // multi-supplier order shows a quick real picker first, since the
  // real supplier inbox is one-supplier-at-a-time by design.
  const handleMessageSupplier = () => {
    if (!order) return;
    const uniqueSuppliers = [];
    const seenIds = new Set();
    for (const so of order.supplierSubOrders) {
      if (!seenIds.has(so.supplierId)) {
        seenIds.add(so.supplierId);
        uniqueSuppliers.push({ id: so.supplierId, name: so.supplierName });
      }
    }
    if (uniqueSuppliers.length === 0) return;
    if (uniqueSuppliers.length === 1) {
      onOpenSupplierMessages(uniqueSuppliers[0].id, uniqueSuppliers[0].name);
    } else {
      setSupplierPickerOpen(true);
    }
  };

  if (loadState === "loading") {
    return (
      <div>
        <div data-leap-header="" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "24px 32px", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)` }}>
          <button onClick={onBack} aria-label="Back" title="Back" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color="#fff" /></button>
          <div style={{ ...disp, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: "#fff" }}>Order</div>
        </div>
        <div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading order details…</div>
      </div>
    );
  }
  if (loadState === "error") {
    return (
      <div>
        <div data-leap-header="" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "24px 32px", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)` }}>
          <button onClick={onBack} aria-label="Back" title="Back" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color="#fff" /></button>
          <div style={{ ...disp, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: "#fff" }}>Order</div>
        </div>
        <div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>Couldn't load this order: {errorMessage}</div>
      </div>
    );
  }

  const meta = getOrderStatusMeta(order.status === "cancelled" ? "cancelled" : (order.displayStatus || order.status));
  const buyerLabel = order.userId || order.guestEmail || "Unknown";
  // ---- the redesign (patch-admin-order-detail): a header with the order's money and journey, then one card per supplier's part
  const money = (n) => `${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${order.currencyCode || ""}`.trim();
  const usd = (n) => `$${Number(n || 0).toFixed(2)}`;
  const parts = order.supplierSubOrders || [];
  const itemCount = parts.reduce((s, so) => s + (so.items || []).reduce((t, it) => t + Number(it.quantity || 0), 0), 0);
  const itemsTotal = parts.reduce((s, so) => s + (so.items || []).reduce((t, it) => t + Number(it.unitPrice || 0) * Number(it.quantity || 0), 0), 0);
  // how far a part has got: 0 paid, 1 sent by the supplier, 2 at the hub, 3 checked and packed, 4 on its way to the buyer, 5 delivered
  const STAGES = ["Paid", "Supplier sent it", "At the hub", "Checked and packed", "On its way", "Delivered"];
  const stageOf = (so) => {
    const st = effectiveHubStatus(so.hubShipment);
    if (!st) return 0;
    return { awaiting_receipt: 1, received: 2, opened: 2, flagged: 2, closed: 2, returned_to_supplier: 2, discarded_at_hub: 2, inspected: 3, packed: 3, shipped_to_buyer: 4, delivered: 5 }[st] ?? 0;
  };
  const liveParts = parts.filter((so) => so.status !== "cancelled");
  const orderStage = order.status === "cancelled" || liveParts.length === 0 ? -1 : Math.min(...liveParts.map(stageOf));
  const problem = liveParts.some((so) => effectiveHubStatus(so.hubShipment) === "flagged");
  const EVENT_LABEL = { ...Object.fromEntries(Object.entries(HUB_STATUS_META).map(([k, v]) => [k, v.label])), awaiting_receipt: "Supplier sent it to the hub" };
  const lbl = { ...body, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted };

  // patch-order-detail-invoice (view B): the order reads like an invoice on the left (each supplier a numbered section);
  // money, the journey, buyer, address and every action sit in one navy panel on the right.
  const placedText = new Date(order.placedAt).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const supplierCount = new Set(parts.map((so) => so.supplierId)).size;
  const goldLbl = { ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: C.signal };
  const panelBtn = { ...body, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, height: 40, padding: "0 14px", borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: "pointer" };
  const canCancel = parts.some((so) => so.cancellable);
  return (
    <div>
      {onOpenShippingCosts && <OrderShippingCostAlert orderId={order.id} onOpen={onOpenShippingCosts} />}
      <OrderRefusalAlert orderId={order.id} onSessionExpired={onSessionExpired} />
      <div data-testid="order-detail" style={{ padding: "16px 20px 24px", display: "grid", gridTemplateColumns: "minmax(0, 1fr) 320px", gap: 14, alignItems: "start" }}>
        {/* the invoice */}
        <div style={{ background: C.card, borderRadius: 14, boxShadow: SHADOW.card, border: `1px solid ${C.line}`, overflow: "hidden", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 20px", borderBottom: `1px solid ${C.line}` }}>
            <button onClick={onBack} aria-label="Back" title="Back" style={{ width: 36, height: 36, borderRadius: 10, border: `1px solid ${C.line}`, background: C.surfaceHigh, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color={C.navy} /></button>
            <div style={{ minWidth: 0 }}>
              <div style={lbl}>Order</div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 2 }}>
                <span style={{ ...mono, fontSize: 24, fontWeight: 700, letterSpacing: "-0.01em", color: C.navy }}>{order.id}</span>
                <Badge label={meta.label} color={meta.color} bg={meta.bg} />
                {order.isReplacement && <Badge label={`Replacement for ${order.replacementOf}`} color={C.torque} bg={C.torqueBg} />}
              </div>
              <div style={{ ...body, fontSize: 12.5, color: C.muted, marginTop: 3 }}>Placed {placedText} · {itemCount} {itemCount === 1 ? "item" : "items"} from {supplierCount} {supplierCount === 1 ? "supplier" : "suppliers"}</div>
            </div>
          </div>

          {parts.map((so, i) => {
            const hm = getHubStatusMeta(effectiveHubStatus(so.hubShipment));
            const events = so.hubShipment?.events || [];
            return (
              <div key={i} data-testid={`order-part-${i + 1}`} style={{ padding: "14px 20px", borderBottom: `1px solid ${C.line}`, opacity: so.status === "cancelled" ? 0.78 : 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: 8, background: C.navy, color: C.signal, display: "inline-flex", alignItems: "center", justifyContent: "center", ...mono, fontSize: 13, fontWeight: 800, flexShrink: 0 }}>{i + 1}</span>
                  <span style={{ ...body, fontSize: 14.5, fontWeight: 800, color: C.ink }}>{so.supplierName || so.supplierId}</span>
                  <SupplierCountryTag country={so.supplierCountry} />{/* // patch-two-country-orders */}
                  {so.hubShipment ? <Badge label={hm.label} color={hm.color} bg={hm.bg} /> : <Badge label={so.status === "cancelled" ? "Cancelled" : so.awaitingHub ? "Waiting for you to assign" : "Waiting for the supplier"} color={so.status === "cancelled" ? C.red : C.amber} bg={so.status === "cancelled" ? C.redBg : C.amberBg} />}
                  <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    {so.trackingNumber && <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ ...body, fontSize: 11, fontWeight: 700, color: C.muted }}>Supplier → hub</span><PlateChip small>{so.trackingNumber}</PlateChip></span>}
                    {so.hubTrackingNumber && <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ ...body, fontSize: 11, fontWeight: 700, color: C.muted }}>Hub → buyer</span><PlateChip small>{so.hubTrackingNumber}</PlateChip></span>}
                  </span>
                </div>
                <div style={{ paddingLeft: 40 }}>
                  {so.status === "cancelled" && (
                    <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 4 }}>
                      Cancelled{so.cancelledBy ? ` by ${{ buyer: "the buyer", admin: "Leap", supplier: "the supplier (refused)", no_answer: "the rules (no answer)" }[so.cancelledBy] || so.cancelledBy}` : ""}{so.cancelledAt ? ` on ${new Date(so.cancelledAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
                      {so.cancelReason && <span style={{ color: C.ink }}> · {so.cancelReason}</span>}
                      {so.refundAmount != null && <span style={{ color: so.refundStatus === "failed" ? C.redInk : so.refundedAt ? C.gaugeInk : C.amberInk, fontWeight: 700 }}> · Refund ${Number(so.refundAmount).toFixed(2)}: {so.refundedAt ? "sent" : so.refundStatus === "failed" ? "failed (see Orders › Cancelled)" : "waiting"}</span>}
                    </div>
                  )}
                  {so.answerWaiting && <div style={{ paddingTop: 10 }}><AdminAnswerBig subOrder={so} /></div>}
                  <div>
                    {(so.items || []).map((item, j) => (
                      <div key={j} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: j < so.items.length - 1 ? `1px solid ${C.line}` : "none" }}>
                        {item.imageUrl
                          ? <img src={/^(https?:|data:|blob:)/.test(item.imageUrl) ? item.imageUrl : `${API_BASE_URL}${item.imageUrl.startsWith("/") ? "" : "/"}${item.imageUrl}`} alt="" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} style={{ width: 46, height: 46, borderRadius: 9, objectFit: "cover", border: `1px solid ${C.line}`, flexShrink: 0, background: C.surfaceHigh }} />
                          : <span aria-hidden="true" style={{ width: 46, height: 46, borderRadius: 9, border: `1px solid ${C.line}`, background: C.surfaceHigh, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Package size={18} color={C.muted} /></span>}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ ...body, fontSize: 13.5, fontWeight: 700, color: C.ink }}>{item.name} <span style={{ color: C.muted }}>× {item.quantity}</span></div>
                          <div style={{ ...mono, fontSize: 11.5, color: C.muted, marginTop: 2 }}>{usd(item.unitPrice)} each</div>
                        </div>
                        <div style={{ ...mono, fontSize: 14, fontWeight: 700, color: C.ink }}>{usd(Number(item.unitPrice) * Number(item.quantity))}</div>
                      </div>
                    ))}
                  </div>
                  <div>
                    {so.directShip ? <DirectPartPanel subOrder={so} onChanged={load} onSessionExpired={onSessionExpired} /> : <HubAssignmentPanel key={so.hubId || "unassigned"} subOrder={so} onAssigned={load} onSessionExpired={onSessionExpired} />}
                  </div>
                  {so.directShip && events.length > 0 && (      // a hub's steps show in its navy box (patch-order-hub-passport)
                    <details open={events.length <= 4} style={{ marginTop: 10, background: C.surfaceHigh, borderRadius: 10, border: `1px solid ${C.line}` }}>
                      <summary style={{ ...lbl, cursor: "pointer", padding: "9px 12px", listStyle: "revert" }}>What the hub did ({events.length})</summary>
                      <ol style={{ listStyle: "none", margin: 0, padding: "0 12px 10px" }}>
                        {[...events].reverse().map((ev, k) => (
                          <li key={k} style={{ display: "flex", gap: 10, padding: "5px 0" }}>
                            <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: "50%", marginTop: 4, flexShrink: 0, background: k === 0 ? C.signal : C.navySoft }} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.ink }}>{EVENT_LABEL[ev.step] || ev.step}</div>
                              <div style={{ ...body, fontSize: 11.5, color: C.muted }}>
                                {new Date(ev.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                                {ev.performedBy && !ev.performer ? ` · ${ev.performedBy}` : ""}{ev.photos?.length ? ` · ${ev.photos.length} photo${ev.photos.length === 1 ? "" : "s"}` : ""}
                              </div>
                              {ev.performer && <StaffChip person={ev.performer} size={22} style={{ marginTop: 4 }} />}
                              {ev.notes && <div style={{ ...body, fontSize: 12, color: C.ink, marginTop: 4, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 8, padding: "5px 9px" }}>{ev.notes}</div>}
                            </div>
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                </div>
              </div>
            );
          })}

          <div style={{ padding: "12px 20px", display: "flex", justifyContent: "flex-end", alignItems: "baseline", gap: 26, flexWrap: "wrap", ...body, fontSize: 13, color: C.muted }}>
            <span>Items <b style={{ ...mono, color: C.ink }}>{usd(itemsTotal)}</b></span>
            {order.shippingFee > 0 && <span>Shipping <b style={{ ...mono, color: C.ink }}>{usd(order.shippingFee)}</b></span>}
            {order.discountAmount > 0 && <span>Discount{order.promoCode ? ` (${order.promoCode})` : ""} <b style={{ ...mono, color: C.gaugeInk }}>−{usd(order.discountAmount)}</b></span>}
            <span>Paid <b style={{ ...mono, color: C.navy, fontSize: 17 }}>{money(order.total)}</b></span>
          </div>
        </div>

        {/* the navy panel */}
        <aside data-testid="order-panel" style={{ borderRadius: 14, overflow: "hidden", color: "#fff", background: `linear-gradient(160deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 140%)`, boxShadow: "0 10px 26px rgba(7,32,47,0.28)", padding: 16, display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
          <div>
            <div style={goldLbl}>Paid</div>
            <div style={{ ...mono, fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em", marginTop: 2 }}>{money(order.total)}</div>
            <div style={{ ...body, fontSize: 12, color: C.onNavyMuted, marginTop: 2 }}>
              Items {usd(itemsTotal)}{order.shippingFee > 0 ? ` · shipping ${usd(order.shippingFee)}` : ""}{order.discountAmount > 0 ? ` · ${order.promoCode || "discount"} −${usd(order.discountAmount)}` : ""}
            </div>
          </div>

          <div style={{ borderTop: "1px solid rgba(255,255,255,0.12)", paddingTop: 12 }}>
            <div style={{ ...goldLbl, marginBottom: 6 }}>Journey</div>
            {orderStage === -1 ? (
              <div style={{ ...body, fontSize: 13, fontWeight: 700 }}>This order was cancelled.</div>
            ) : STAGES.map((name, i) => {
              const done = i <= orderStage;
              const now = i === orderStage + 1;
              return (
                <div key={name} style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 0" }}>
                  <span style={{ width: 22, height: 22, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, ...mono, fontSize: 11, fontWeight: 800,
                    background: done ? C.gauge : now ? (problem ? C.red : C.signal) : "transparent", color: done ? "#fff" : now ? (problem ? "#fff" : C.onSignal) : C.onNavyMuted,
                    border: done || now ? "none" : "1px solid rgba(255,255,255,0.25)", boxShadow: now && !problem ? "0 0 0 4px rgba(249,179,23,0.22)" : "none" }}>{done ? <Check size={12} /> : i + 1}</span>
                  <span style={{ ...body, fontSize: 12.5, fontWeight: done || now ? 700 : 500, color: now ? (problem ? "#FF8A7A" : C.signal) : done ? "#fff" : C.onNavyMuted }}>{name}{now && problem ? " · a hub flagged a problem" : ""}</span>
                </div>
              );
            })}
          </div>

          <div style={{ borderTop: "1px solid rgba(255,255,255,0.12)", paddingTop: 12, display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <div style={goldLbl}>Buyer</div>
              <div style={{ ...body, fontSize: 13, fontWeight: 700, marginTop: 3, overflowWrap: "anywhere" }}>{buyerLabel}</div>
              <div style={{ ...body, fontSize: 11.5, color: C.onNavyMuted }}>{order.isGuestOrder ? "Guest checkout" : "Registered account"}</div>
            </div>
            <OrderAddressCard order={order} onSessionExpired={onSessionExpired} navy />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {cancelDone && <div role="status" style={{ ...body, fontSize: 12.5, fontWeight: 600, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 10, padding: "8px 12px" }}>{cancelDone}</div>}
            <button type="button" onClick={handleMessageSupplier} style={{ ...panelBtn, border: "none", background: C.signal, color: C.onSignal, boxShadow: SHADOW.goldRaised }}><Store size={15} />Message supplier{supplierCount > 1 ? "s" : ""}</button>
            <button type="button" onClick={handleMessageBuyer} disabled={isMessagingBuyer} style={{ ...panelBtn, border: "1px solid rgba(255,255,255,0.22)", background: "rgba(255,255,255,0.08)", color: "#fff", opacity: isMessagingBuyer ? 0.6 : 1 }}><MessageSquare size={15} />{isMessagingBuyer ? "Opening…" : "Message buyer"}</button>
            {canCancel ? (
              <button type="button" title="Cancel the whole order or some of its parts. The buyer is refunded as set in Orders › Rules (step 5), and the buyer and the supplier are told."
                onClick={() => { setCancelPick(new Set(parts.filter((so) => so.cancellable).map((so) => so.subOrderId))); setCancelReason("buyer_request"); setCancelNote(""); setCancelError(null); setCancelOpen(true); }}
                style={{ ...panelBtn, border: "1px solid rgba(255,138,122,0.55)", background: "transparent", color: "#FF8A7A" }}>
                <X size={15} />Cancel order…
              </button>
            ) : (
              <div style={{ ...body, fontSize: 11.5, color: C.onNavyMuted, lineHeight: 1.5, textAlign: "center" }}>{order.status === "cancelled" ? "This order is cancelled." : "Nothing can be cancelled any more: every part is on its way, delivered, cancelled, or handled as a fault."}</div>
            )}
          </div>
        </aside>
      </div>
      {cancelOpen && (() => {
        const REASONS = [["buyer_request", "The buyer asked to cancel"], ["out_of_stock", "The part is out of stock"], ["price_error", "The price was wrong"], ["cannot_deliver", "We cannot deliver to this address"], ["duplicate", "Duplicate order"], ["suspicious", "Suspicious order (not shown to the buyer)"], ["other", "Other (write why)"]];
        const open = parts.filter((so) => so.cancellable);
        const chosen = open.filter((so) => cancelPick.has(so.subOrderId));
        const refund = order.isReplacement ? 0 : chosen.reduce((s, so) => s + (so.items || []).reduce((t, it) => t + Number(it.unitPrice || 0) * Number(it.quantity || 0), 0), 0);
        const noteNeeded = cancelReason === "other" && cancelNote.trim().length < 3;
        const whole = chosen.length === open.length && open.length === parts.filter((so) => so.status !== "cancelled").length;
        const submit = async () => {
          setCancelBusy(true); setCancelError(null);
          try {
            const r = await adminCancelOrder(getStoredToken(), order.id, { subOrderIds: chosen.map((so) => so.subOrderId), reason: cancelReason, note: cancelNote });
            setCancelOpen(false);
            setCancelDone(r.orderCancelled ? "The order was cancelled. The buyer and the supplier were told." : `${chosen.length === 1 ? "The part was" : `${chosen.length} parts were`} cancelled. The buyer and the supplier were told.`);
            load();
          } catch (err) {
            if (err instanceof SessionExpiredError) return onSessionExpired();
            setCancelError(err.message);
          } finally { setCancelBusy(false); }
        };
        return (
          <div onClick={() => !cancelBusy && setCancelOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(7,32,47,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 20 }}>
            <div role="dialog" aria-modal="true" aria-label={`Cancel order ${order.id}`} onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 16, width: 520, maxWidth: "100%", maxHeight: "90vh", overflow: "auto", boxShadow: "0 20px 50px rgba(0,0,0,0.3)" }}>
              <div style={{ padding: "20px 24px 14px", borderBottom: `1px solid ${C.line}` }}>
                <div style={{ ...disp, fontSize: 19, fontWeight: 800, color: C.ink }}>Cancel order {order.id}</div>
                <div style={{ ...body, fontSize: 12.5, color: C.muted, marginTop: 4 }}>Choose what to cancel and why. This cannot be undone.</div>
              </div>
              <div style={{ padding: "16px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
                <div>
                  <div style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.ink, marginBottom: 8 }}>What to cancel</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {open.map((so) => (
                      <label key={so.subOrderId} style={{ ...body, display: "flex", alignItems: "flex-start", gap: 10, padding: "10px 12px", borderRadius: 10, border: `1px solid ${cancelPick.has(so.subOrderId) ? C.red : C.line}`, background: cancelPick.has(so.subOrderId) ? "#FFF7F6" : "#fff", cursor: "pointer" }}>
                        <input type="checkbox" checked={cancelPick.has(so.subOrderId)} onChange={() => setCancelPick((cur) => { const n = new Set(cur); if (n.has(so.subOrderId)) n.delete(so.subOrderId); else n.add(so.subOrderId); return n; })} style={{ marginTop: 2 }} />
                        <span style={{ minWidth: 0 }}>
                          <b style={{ display: "block", fontSize: 13 }}>{so.supplierName || so.supplierId}</b>
                          <span style={{ display: "block", fontSize: 12, color: C.muted }}>{(so.items || []).map((it) => `${it.name} × ${it.quantity}`).join(", ")}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  {parts.length > open.length && <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 8 }}>{parts.length - open.length} other {parts.length - open.length === 1 ? "part is" : "parts are"} not listed: already on its way to the buyer, delivered, cancelled, or handled as a fault.</div>}
                </div>
                <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.ink }}>Why</span>
                  <select value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} style={{ ...body, height: 40, padding: "0 10px", borderRadius: 10, border: `1px solid ${C.lineStrong}`, fontSize: 13 }}>
                    {REASONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.ink }}>Note {cancelReason === "other" ? "(needed)" : "(optional)"}</span>
                  <textarea value={cancelNote} onChange={(e) => setCancelNote(e.target.value)} rows={2} maxLength={300} placeholder={cancelReason === "suspicious" ? "For the admins only" : "Shown to the buyer with the reason"} style={{ ...body, padding: "8px 10px", borderRadius: 10, border: `1px solid ${C.lineStrong}`, fontSize: 13, resize: "vertical" }} />
                </label>
                <div style={{ ...body, fontSize: 13, background: C.surfaceHigh, border: `1px solid ${C.line}`, borderRadius: 10, padding: "10px 14px", display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span style={{ color: C.muted }}>{order.isReplacement ? "A free replacement: nothing to refund" : "Refund to the buyer (their share of what they paid)"}</span>
                  <b style={mono}>${refund.toFixed(2)}</b>
                </div>
                {cancelError && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "8px 12px" }}>{cancelError}</div>}
              </div>
              <div style={{ padding: "14px 24px 20px", display: "flex", justifyContent: "flex-end", gap: 10, borderTop: `1px solid ${C.line}` }}>
                <button type="button" disabled={cancelBusy} onClick={() => setCancelOpen(false)} style={{ ...body, height: 40, padding: "0 16px", borderRadius: 10, border: `1px solid ${C.lineStrong}`, background: "#fff", color: C.ink, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Keep the order</button>
                <button type="button" disabled={cancelBusy || chosen.length === 0 || noteNeeded} onClick={submit}
                  style={{ ...body, height: 40, padding: "0 18px", borderRadius: 10, border: "none", background: C.red, color: "#fff", fontSize: 13, fontWeight: 800, cursor: "pointer", opacity: cancelBusy || chosen.length === 0 || noteNeeded ? 0.5 : 1 }}>
                  {cancelBusy ? "Cancelling…" : whole ? "Cancel the whole order" : `Cancel ${chosen.length} ${chosen.length === 1 ? "part" : "parts"}`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {supplierPickerOpen && (
        <div onClick={() => setSupplierPickerOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 12, padding: 16, width: 280, boxShadow: "0 12px 32px rgba(0,0,0,0.18)" }}>
            <div style={{ ...body, fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Message which supplier?</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {Array.from(new Map(order.supplierSubOrders.map((so) => [so.supplierId, so.supplierName])).entries()).map(([id, name]) => (
                <button key={id} onClick={() => { setSupplierPickerOpen(false); onOpenSupplierMessages(id, name); }} style={{ ...body, padding: 10, borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12.5, fontWeight: 600, cursor: "pointer", textAlign: "left" }}>{name}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


// patch-supplier-countries: Suppliers > Sign-up countries. Only the ticked countries can sign up as a supplier; Leap opens them in stages.
// Saving a newly ticked country emails its waiting list (in each person's language) with the sign-up link. Unticking stops new sign-ups
// from there; suppliers already registered keep working. The currency still follows the country (Saudi Arabia SAR, Turkey TRY, others CNY).
function SignupCountriesPanel({ onBack, onSessionExpired }) {
  const [data, setData] = useState(null);
  const [ticked, setTicked] = useState(null);      // Set of names being edited
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [list, setList] = useState(null);      // { country, items }
  const fail = (e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setMsg({ bad: true, text: e.message }); };
  const load = () => adminApi("GET", "/supplier-signup/admin/countries").then((d) => { setData(d); setTicked(new Set(d.countries.filter((c) => c.open).map((c) => c.name))); }).catch(fail);
  useEffect(() => { load(); }, []);
  if (!data || !ticked) return <div style={{ padding: 24 }}><div style={{ ...body, fontSize: 12.5, color: msg?.bad ? C.red : C.muted }}>{msg ? msg.text : "Loading…"}</div></div>;
  const openNow = new Set(data.countries.filter((c) => c.open).map((c) => c.name));
  const toOpen = [...ticked].filter((n) => !openNow.has(n));
  const toClose = [...openNow].filter((n) => !ticked.has(n));
  const changes = toOpen.length + toClose.length;
  const waitingTotal = data.countries.reduce((n, c) => n + c.waiting, 0);
  const needle = q.trim().toLowerCase();
  const keep = (c) => (filter === "all" || (filter === "open" && ticked.has(c.name)) || (filter === "waiting" && c.waiting > 0)) && (!needle || c.name.toLowerCase().includes(needle) || c.code.toLowerCase() === needle);
  const toggle = (name) => setTicked((t) => { const n = new Set(t); if (n.has(name)) n.delete(name); else n.add(name); return n; });
  const setMany = (names, on) => setTicked((t) => { const n = new Set(t); names.forEach((x) => (on ? n.add(x) : n.delete(x))); return n; });
  const save = async () => {
    const waitingOpened = data.countries.filter((c) => toOpen.includes(c.name)).reduce((n, c) => n + c.waiting, 0);
    const lines = [toOpen.length ? `Open: ${toOpen.join(", ")}` : "", toClose.length ? `Close to new sign-ups: ${toClose.join(", ")}` : "", waitingOpened ? `${waitingOpened} people waiting will get an email with the sign-up link.` : ""].filter(Boolean);
    if (!window.confirm(`${lines.join("\n")}\n\nSave?`)) return;
    setSaving(true); setMsg(null);
    try { const r = await adminApi("PUT", "/supplier-signup/admin/countries", { countries: [...ticked] }); setMsg({ text: `Saved.${r.emailed ? ` ${r.emailed} waiting ${r.emailed === 1 ? "person was" : "people were"} emailed.` : ""}` }); await load(); }
    catch (e) { fail(e); } finally { setSaving(false); }
  };
  const showList = async (country) => {
    try { const d = await adminApi("GET", `/supplier-signup/admin/waitlist?country=${encodeURIComponent(country)}`); setList({ country, items: d.items }); } catch (e) { fail(e); }
  };
  const removeWaiting = async (it) => {
    if (!window.confirm(`Remove ${it.companyName} (${it.email}) from the waiting list?`)) return;
    try { await adminApi("DELETE", `/supplier-signup/admin/waitlist/${it.id}`); await showList(list.country); await load(); } catch (e) { fail(e); }
  };
  const chip = (id, label) => (
    <button key={id} type="button" onClick={() => setFilter(id)} style={{ ...body, border: "none", borderRadius: 999, padding: "5px 12px", fontSize: 12, fontWeight: 800, cursor: "pointer", background: filter === id ? "#fff" : "transparent", color: filter === id ? C.ink : C.muted, boxShadow: filter === id ? "0 1px 3px rgba(0,0,0,.12)" : "none" }}>{label}</button>
  );
  const pill = (text, bg, color) => <span style={{ ...body, fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "1px 7px", background: bg, color, whiteSpace: "nowrap" }}>{text}</span>;
  return (
    <div data-testid="signup-countries">
      <TopBar title="Suppliers › Sign-up countries" subtitle="Only the countries ticked here can sign up as a supplier. Open them in stages." />
      <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
        <button type="button" onClick={onBack} style={{ ...body, alignSelf: "flex-start", background: "none", border: "none", padding: 0, fontSize: 12.5, fontWeight: 700, color: C.ink, cursor: "pointer" }}>← All suppliers</button>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", position: "sticky", top: 0, zIndex: 2, background: C.canvas || "#F5F6F8", padding: "6px 0" }}>
          <div style={{ display: "flex", gap: 24, alignItems: "center", borderRadius: 14, padding: "10px 18px", background: `linear-gradient(135deg, ${C.navyDeep || "#07202F"}, ${C.navy || "#0B3146"} 55%, ${C.navySoft || "#1F5574"})`, color: "#fff" }}>
            <div><div style={{ ...body, fontSize: 11.5, color: "#9FB4C3" }}>Open now</div><div style={{ ...body, fontSize: 20, fontWeight: 900 }}>{openNow.size} {openNow.size === 1 ? "country" : "countries"}</div></div>
            <div><div style={{ ...body, fontSize: 11.5, color: "#9FB4C3" }}>Waiting to open</div><div style={{ ...body, fontSize: 20, fontWeight: 900 }}>{waitingTotal} {waitingTotal === 1 ? "person" : "people"}</div></div>
          </div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a country…" aria-label="Search a country" style={{ ...body, width: 220, border: `1px solid ${C.line}`, borderRadius: 10, padding: "9px 12px", fontSize: 12.5 }} />
          <span style={{ display: "inline-flex", background: C.surfaceHigh || "#EEF1F4", borderRadius: 999, padding: 3 }}>
            {chip("all", `All ${data.countries.length}`)}{chip("open", `Open ${ticked.size}`)}{chip("waiting", `With people waiting ${data.countries.filter((c) => c.waiting > 0).length}`)}
          </span>
          <span style={{ marginLeft: "auto", display: "flex", gap: 10, alignItems: "center" }}>
            {changes > 0 && <span style={{ ...body, fontSize: 12.5, color: C.muted }}><b style={{ color: C.ink }}>{changes} {changes === 1 ? "change" : "changes"}</b> not saved</span>}
            {changes > 0 && <button type="button" onClick={() => setTicked(new Set(openNow))} style={{ ...body, background: "none", border: "none", fontSize: 12.5, color: C.muted, cursor: "pointer", textDecoration: "underline" }}>Undo</button>}
            <button type="button" disabled={!changes || saving} onClick={save} style={{ ...body, height: 38, padding: "0 18px", borderRadius: 10, border: "none", background: changes ? C.signal : C.line, color: C.onSignal || C.ink, fontWeight: 800, fontSize: 13, cursor: changes && !saving ? "pointer" : "default" }}>{saving ? "Saving…" : "Save"}</button>
          </span>
        </div>
        {msg && <div style={{ ...body, fontSize: 12.5, fontWeight: 600, color: msg.bad ? C.red : C.gauge }}>{msg.text}</div>}
        {list && (
          <Card title={`Waiting list · ${list.country} (${list.items.length})`}>
            <div style={{ padding: "6px 0" }}>
              {list.items.length === 0 ? <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: "8px 16px" }}>Nobody is waiting.</div> : list.items.map((it) => (
                <div key={it.id} style={{ ...body, display: "grid", gridTemplateColumns: "2fr 2fr 1fr 1.4fr auto", gap: 10, alignItems: "center", padding: "8px 16px", borderBottom: `1px solid ${C.line}`, fontSize: 13 }}>
                  <b>{it.companyName}</b><span>{it.email}</span><span>{({ zh: "Chinese", en: "English", tr: "Turkish", ar: "Arabic" })[it.lang] || it.lang}</span>
                  <span style={{ color: C.muted }}>{new Date(it.createdAt).toLocaleDateString()}{it.notifiedAt ? ` · emailed ${new Date(it.notifiedAt).toLocaleDateString()}` : ""}</span>
                  <button type="button" onClick={() => removeWaiting(it)} style={{ ...body, background: "none", border: `1px solid ${C.line}`, borderRadius: 8, padding: "4px 10px", fontSize: 12, cursor: "pointer", color: C.red }}>Remove</button>
                </div>
              ))}
              <div style={{ padding: "8px 16px" }}><button type="button" onClick={() => setList(null)} style={{ ...body, background: "none", border: "none", padding: 0, fontSize: 12.5, cursor: "pointer", textDecoration: "underline", color: C.muted }}>Close the list</button></div>
            </div>
          </Card>
        )}
        {data.regions.map((region) => {
          const all = data.countries.filter((c) => c.region === region);
          const shown = all.filter(keep);
          if (!shown.length) return null;
          return (
            <div key={region} style={{ background: "#fff", borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,.06), 0 4px 12px rgba(11,49,70,.06)", padding: "14px 16px", overflow: "hidden" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "-14px -16px 10px", padding: "10px 16px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }}>      {/* patch-suppliers-navy: each region opens with a navy band */}
                <span style={{ ...body, fontWeight: 800, fontSize: 14, color: "#fff" }}>{region}</span>
                <span style={{ ...body, fontSize: 12, color: C.onNavyMuted }}>{all.filter((c) => ticked.has(c.name)).length} of {all.length} open</span>
                <span style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
                  <button type="button" onClick={() => setMany(shown.map((c) => c.name), true)} style={{ ...body, background: "none", border: "none", padding: 0, fontSize: 12, color: C.signal, textDecoration: "underline", cursor: "pointer" }}>tick all</button>
                  <button type="button" onClick={() => setMany(shown.map((c) => c.name), false)} style={{ ...body, background: "none", border: "none", padding: 0, fontSize: 12, color: C.onNavyMuted, textDecoration: "underline", cursor: "pointer" }}>untick all</button>
                </span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "4px 12px" }}>
                {shown.map((c) => {
                  const on = ticked.has(c.name); const changed = on !== c.open;
                  return (
                    <label key={c.code} style={{ ...body, display: "flex", alignItems: "center", gap: 8, fontSize: 13, padding: "6px 8px", borderRadius: 9, cursor: "pointer", background: on ? "#F3F8F4" : "transparent", outline: changed ? `2px dashed ${C.signal}` : "none", outlineOffset: -2 }}>
                      <input type="checkbox" checked={on} onChange={() => toggle(c.name)} aria-label={c.name} style={{ width: 16, height: 16, accentColor: "#1E7A43", margin: 0 }} />
                      <span style={{ fontWeight: on ? 700 : 500 }}>{c.name}</span>
                      {c.currency !== "CNY" && pill(c.currency, "#E6EEF5", "#1F5574")}
                      {c.suppliers > 0 && pill(`${c.suppliers} supplier${c.suppliers === 1 ? "" : "s"}`, "#EEF1F4", C.muted)}
                      {c.waiting > 0 && <button type="button" onClick={(e) => { e.preventDefault(); showList(c.name); }} title="See who is waiting" style={{ border: "none", background: "none", padding: 0, cursor: "pointer" }}>{pill(`${c.waiting} waiting`, C.amberBg || "#FDF3DC", C.amber || "#8A5A12")}</button>}
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
        <div style={{ ...body, fontSize: 12.5, color: C.muted, lineHeight: 1.7 }}>
          <b style={{ color: C.ink }}>Ticking a country and saving:</b> its people can sign up at once, and everyone on its waiting list gets an email (in their language) with the sign-up link.{" "}
          <b style={{ color: C.ink }}>Unticking:</b> nobody new from there can sign up; suppliers already registered keep working. The currency follows the country (Saudi Arabia SAR, Turkey TRY, others CNY).
        </div>
      </div>
    </div>
  );
}

function SuppliersPage({ onOpenSupplier, onSessionExpired }) {
  const [suppliers, setSuppliers] = useState([]);
  const [supplierFilter, setSupplierFilter] = useState("all");      // all | pending | verified | rejected (the redesign's pills)
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [actioningId, setActioningId] = useState(null);
  const [supplierQuery, setSupplierQuery] = useState("");      // patch-suppliers-redesign
  const [supSort, setSupSort] = useState("newest");      // patch-supplier-freeze: sort, country filter, the freeze / delete dialog
  const [supCountry, setSupCountry] = useState("");
  const [supAction, setSupAction] = useState(null);
  const [showCountries, setShowCountries] = useState(false);      // patch-supplier-countries
  const [decision, setDecision] = useState(null);      // patch-supplier-signup: { id, status: 'more_info' | 'rejected', text } while the message is written
  const [exportingSuppliers, setExportingSuppliers] = useState(false);      // patch-supplier-lock: the 3-sheet export
  const [showGaps, setShowGaps] = useState(false);      // patch-supplier-gaps: the Coverage gaps view
  const [gapsToLeads, setGapsToLeads] = useState(false);      // patch-admin-supply-offers: opened from "Offers to supply": go straight to the Leads
  const supNav = useContext(NavigationContext);
  const offerCount = (supNav && supNav.navCounts && supNav.navCounts.supplierLeads) || 0;
  const [showDevices, setShowDevices] = useState(false);      // patch-supplier-devices: the Devices view
  const [showHolidays, setShowHolidays] = useState(false);      // patch-supplier-holidays: the Holidays view
  const [exportError, setExportError] = useState(null);
  // patch-admin-changes-waiting: the document and bank account changes waiting for approval (yellow line, filters, card chips)
  const [waitingChanges, setWaitingChanges] = useState([]);
  const loadWaiting = () => fetchWaitingChanges().then(setIfChanged(setWaitingChanges)).catch(() => {});
  useEffect(() => { loadWaiting(); const f = takeSuppliersFocus(); if (f === "leads") { setGapsToLeads(true); setShowGaps(true); } else if (f) setSupplierFilter(f); }, []); // eslint-disable-line react-hooks/exhaustive-deps      // patch-admin-supply-offers: leads
  useAutoRefresh(loadWaiting);
  const changeOf = changesBySupplier(waitingChanges);
  const changeCount = Object.keys(changeOf).length;
  const bankCount = Object.values(changeOf).filter((x) => x.bank).length;

  const load = () => {
    setLoadState("loading");
    fetchSuppliers(getStoredToken())
      .then((data) => {
        setSuppliers(data);
        setLoadState("ready");
      })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };

  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => fetchSuppliers(getStoredToken()).then(setIfChanged(setSuppliers)), { enabled: loadState === "ready" });

  const handleVerify = async (supplierId, status, message) => {
    setActioningId(supplierId);
    try {
      await verifySupplier(getStoredToken(), supplierId, status, message);
      setDecision(null);
      // Re-fetch rather than optimistically patch local state — keeps
      // this in sync with whatever the server actually persisted.
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setActioningId(null);
    }
  };

  const verifiedCount = suppliers.filter(s => s.verificationStatus === "verified").length;
  // patch-supplier-signup: 'more_info' (Leap asked the supplier for more) is still waiting; the ones with every document sent come first
  const isWaiting = (s) => s.verificationStatus === "pending" || s.verificationStatus === "more_info";
  const docsComplete = (s) => Boolean(s.verification && s.verification.required && s.verification.sent >= s.verification.required);
  const pendingCount = suppliers.filter(isWaiting).length;
  const moreInfoCount = suppliers.filter((s) => s.verificationStatus === "more_info").length;
  const rejectedCount = suppliers.filter(s => s.verificationStatus === "rejected").length;
  const pending = suppliers.filter((s) => isWaiting(s) && (supplierFilter !== "more_info" || s.verificationStatus === "more_info"))
    .sort((a, b) => (a.verificationStatus === "more_info") - (b.verificationStatus === "more_info") || docsComplete(b) - docsComplete(a) || new Date(a.createdAt) - new Date(b.createdAt));
  // the table: everyone already decided (pending suppliers have their own cards above it), narrowed by the chosen pill
  const listed = sortSuppliers(suppliers.filter((s) => (supplierFilter === "all" ? !isWaiting(s) : supplierFilter === "frozen" ? Boolean(s.frozenAt) : supplierFilter === "changes" ? Boolean(changeOf[s.id]) : supplierFilter === "bank" ? Boolean(changeOf[s.id] && changeOf[s.id].bank) : s.verificationStatus === supplierFilter))
    .filter((s) => !supCountry || countryKey(s.country) === supCountry), supSort);      // patch-supplier-freeze
  const initialsOf = (name) => String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const check = (ok, yes, no) => <Badge label={ok ? yes : no} color={ok ? C.gauge : C.amber} bg={ok ? C.gaugeBg : C.amberBg} />;

  // patch-suppliers-redesign: number tiles on top, the filter pills with a search and Export, the suppliers waiting for verification as cards
  // (as before), and everyone else as cards too (initials, country, status, contact, products, payment terms, joined).
  const supQ = supplierQuery.trim().toLowerCase();
  const matches = (s) => !supQ || [s.name, s.country, s.contactEmail].some((v) => v && String(v).toLowerCase().includes(supQ));
  const listedShown = listed.filter(matches);
  const pendingShown = pending.filter(matches);
  const totalListings = suppliers.reduce((n, s) => n + (Number(s.listingCount) || 0), 0);
  // patch-suppliers-navy (mockup A): every number tile is navy (a red number when it needs you; the frozen tile is icy), and clicking one shows that list
  const statTile = (value, label, tone, filterId) => {
    const ice = tone === "ice";
    return (
      <button key={label} type="button" onClick={filterId ? () => setSupplierFilter(filterId) : undefined} aria-pressed={filterId ? supplierFilter === filterId : undefined}
        style={{ ...body, textAlign: "left", border: "none", cursor: filterId ? "pointer" : "default", borderRadius: 14, padding: "11px 14px", color: "#fff",
          background: ice ? "linear-gradient(135deg, #0B3146 0%, #1F5574 58%, #3B7CA3 100%)" : `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`,
          boxShadow: filterId && supplierFilter === filterId ? `0 0 0 2px ${C.signal}, 0 6px 16px rgba(7,32,47,.25)` : ice ? "0 0 0 1px #CFEAFB, 0 6px 16px rgba(59,124,163,.25)" : "0 6px 16px rgba(7,32,47,.18)" }}>
        <div style={{ ...mono, fontSize: 22, fontWeight: 800, color: tone === "red" && value > 0 ? "#FF8A7A" : "#fff" }}>{value.toLocaleString()}</div>
        <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: ice ? "#D6EEFB" : C.signal }}>{label}</div>
      </button>
    );
  };
  const frozenCount = suppliers.filter((s) => s.frozenAt).length;

  if (showCountries) return <SignupCountriesPanel onBack={() => setShowCountries(false)} onSessionExpired={onSessionExpired} />;
  return (
    <div>
      <TopBar title="Suppliers" subtitle={loadState === "ready" ? `${verifiedCount} verified · ${pendingCount} pending review` : "Loading…"} />
      {loadState === "ready" && (
        <div style={{ padding: "14px 20px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
          {statTile(suppliers.length, "suppliers", "navy", "all")}
          {statTile(verifiedCount, "verified", "navy", "verified")}
          {statTile(pendingCount, "waiting for verification", "red", "pending")}
          {statTile(rejectedCount, "rejected", "red", "rejected")}
          {statTile(frozenCount, "❄ frozen", "ice", "frozen")}
          {statTile(totalListings, "products listed", "navy")}
        </div>
      )}
      <div data-testid="suppliers-bar" style={{ margin: "10px 20px 0", padding: "8px 10px", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, boxShadow: "0 6px 16px rgba(7,32,47,.18)", display: "flex", flexDirection: "column", gap: 8 }}>
        <div role="group" aria-label="Filter suppliers" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {[
            ["all", "All", suppliers.length, false],
            ["pending", "Pending review", pendingCount, pendingCount > 0],
            ["more_info", "More info asked", moreInfoCount, false],
            ["verified", "Verified", verifiedCount, false],
            ["rejected", "Rejected", rejectedCount, false],
            ["frozen", "❄ Frozen", frozenCount, false],      // patch-supplier-freeze
            ["changes", "✎ Changes to approve", changeCount, changeCount > 0],      // patch-admin-changes-waiting
            ["bank", "🏦 Bank only", bankCount, bankCount > 0],
          ].map(([id, label, n, red]) => {
            const active = supplierFilter === id;
            return (
              <button key={id} type="button" aria-pressed={active} onClick={() => setSupplierFilter(id)}
                style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 10px", borderRadius: 8, border: "none", cursor: "pointer", whiteSpace: "nowrap", background: active ? C.signal : "transparent", color: active ? C.onSignal : "#C9D6E0", fontSize: 12.5, fontWeight: 700 }}>
                {label}
                <span aria-hidden="true" style={{ ...mono, fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "1px 7px", background: red ? C.red : active ? C.navy : "rgba(255,255,255,0.12)", color: red ? "#fff" : active ? C.signal : "#fff" }}>{n}</span>
              </button>
            );
          })}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button type="button" data-testid="open-supplier-devices" onClick={() => { setShowDevices((v) => !v); setShowGaps(false); setShowHolidays(false); }} style={{ ...body, height: 34, padding: "0 14px", borderRadius: 10, border: `1px solid ${showDevices ? C.signal : "rgba(255,255,255,0.25)"}`, background: showDevices ? C.signal : "rgba(255,255,255,0.1)", color: showDevices ? C.onSignal : "#fff", fontSize: 12.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" }}>📱 Devices</button>      {/* patch-supplier-devices */}
          <button type="button" data-testid="open-supplier-holidays" onClick={() => { setShowHolidays((v) => !v); setShowDevices(false); setShowGaps(false); }} style={{ ...body, height: 34, padding: "0 14px", borderRadius: 10, border: `1px solid ${showHolidays ? C.signal : "rgba(255,255,255,0.25)"}`, background: showHolidays ? C.signal : "rgba(255,255,255,0.1)", color: showHolidays ? C.onSignal : "#fff", fontSize: 12.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" }}>📅 Holidays</button>      {/* patch-supplier-holidays */}
          <button type="button" data-testid="open-coverage-gaps" onClick={() => { setShowGaps((v) => !v); setShowDevices(false); setShowHolidays(false); }} style={{ ...body, height: 34, padding: "0 14px", borderRadius: 10, border: `1px solid ${showGaps ? C.signal : "rgba(255,255,255,0.25)"}`, background: showGaps ? C.signal : "rgba(255,255,255,0.1)", color: showGaps ? C.onSignal : "#fff", fontSize: 12.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" }}>🔍 Coverage gaps{offerCount > 0 && <span data-testid="coverage-gaps-offers" title="Open “I can supply this” offers" style={{ marginLeft: 8, background: showGaps ? C.navy : C.signal, color: showGaps ? "#fff" : C.onSignal, borderRadius: 9, padding: "1px 7px", fontSize: 11 }}>{offerCount} {offerCount === 1 ? "offer" : "offers"}</span>}</button>      {/* patch-supplier-gaps · patch-admin-supply-offers */}
          <button type="button" data-testid="open-signup-countries" onClick={() => setShowCountries(true)} style={{ ...body, height: 34, padding: "0 14px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.1)", fontSize: 12.5, fontWeight: 800, color: "#fff", cursor: "pointer", whiteSpace: "nowrap" }}>🌍 Sign-up countries</button>
          <SupplierSortControls dark suppliers={suppliers} country={supCountry} onCountry={setSupCountry} sort={supSort} onSort={setSupSort} />
          <div style={{ display: "flex", alignItems: "center", gap: 8, height: 34, boxSizing: "border-box", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.22)", borderRadius: 10, padding: "0 12px", width: 250 }}>
            <Search size={14} color={C.onNavyMuted} />
            <input value={supplierQuery} onChange={(e) => setSupplierQuery(e.target.value)} placeholder="Search name, country, email…" aria-label="Search suppliers" data-leap-plain="" style={{ ...body, fontSize: 12.5, border: "none", outline: "none", background: "none", width: "100%", color: "#fff" }} />
          </div>
          {/* Real export (new) -- same reusable exportToExcel() util already
              used for Orders/Payouts/Audit Log, just never added here. */}
          {/* patch-supplier-lock: the server's 3-sheet file (Suppliers, Documents with every version, Bank changes with the last 4 digits only); written to the audit log */}
          <button
            disabled={suppliers.length === 0 || exportingSuppliers}
            data-testid="suppliers-export"
            title="Every supplier's data: Suppliers, Documents (every version), Bank changes (last 4 digits only)"
            onClick={async () => {
              setExportingSuppliers(true); setExportError(null);
              try {
                const r = await fetch(`${API_BASE_URL}/supplier-changes/export.xlsx`, { headers: { Authorization: `Bearer ${getStoredToken()}` } });
                if (r.status === 401) return onSessionExpired();
                if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || `Export failed (${r.status})`); }
                const blob = await r.blob();
                const name = ((r.headers.get("Content-Disposition") || "").match(/filename="([^"]+)"/) || [])[1] || `Leap_Suppliers_${new Date().toISOString().slice(0, 10)}.xlsx`;
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 2000);
              } catch (err) { setExportError(err.message); } finally { setExportingSuppliers(false); }
            }}
            style={{ ...toolbarButtonStyle(suppliers.length === 0 || exportingSuppliers), height: 34, marginLeft: "auto", background: "rgba(255,255,255,0.1)", color: "#fff", border: "1px solid rgba(255,255,255,0.25)" }}
          >
            <Download size={13} /> {exportingSuppliers ? "Exporting…" : "Export"}
          </button>
          {exportError && <span role="alert" style={{ ...body, fontSize: 12, fontWeight: 700, color: "#FFB4AC" }}>{exportError}</span>}
        </div>
      </div>
      <div data-sup-content="" style={{ padding: "14px 20px 24px", display: "flex", flexDirection: "column", gap: 18 }}>
        {loadState === "ready" && waitingChanges.length > 0 && supplierFilter !== "changes" && supplierFilter !== "bank" && <WaitingChangesBanner list={waitingChanges} onShow={() => setSupplierFilter("changes")} />}      {/* patch-admin-changes-waiting */}
        {/* patch-supplier-gaps: the Coverage gaps view replaces the supplier list while it is open */}
        {showGaps && <style>{"[data-sup-content] > :not([data-testid=coverage-gaps]) { display: none !important; }"}</style>}
        {showGaps && <CoverageGaps focusLeads={gapsToLeads} onClose={() => { setShowGaps(false); setGapsToLeads(false); }} onOpenSupplier={onOpenSupplier} onSessionExpired={onSessionExpired} onLeadsChanged={() => supNav && supNav.refreshCounts && supNav.refreshCounts()} />}
        {/* patch-supplier-devices: the Devices view replaces the supplier list while it is open */}
        {showDevices && <style>{"[data-sup-content] > :not([data-testid=supplier-devices]) { display: none !important; }"}</style>}
        {showDevices && <SupplierDevices onClose={() => setShowDevices(false)} onOpenSupplier={onOpenSupplier} onSessionExpired={onSessionExpired} />}
        {/* patch-supplier-holidays: the Holidays view replaces the supplier list while it is open */}
        {showHolidays && <style>{"[data-sup-content] > :not([data-testid=supplier-holidays-admin]) { display: none !important; }"}</style>}
        {showHolidays && <SupplierHolidaysAdmin suppliers={suppliers} onClose={() => setShowHolidays(false)} onOpenSupplier={onOpenSupplier} onSessionExpired={onSessionExpired} />}
        {loadState === "loading" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading suppliers…</div></Card>}
        {loadState === "error" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>Couldn't load suppliers: {errorMessage}</div></Card>}

        {/* patch-supplier-applications: the applications as a table with a side panel (was one card each) */}
        {loadState === "ready" && (supplierFilter === "pending" || supplierFilter === "more_info" || (supplierFilter === "all" && pendingShown.length > 0)) && (
          <SupplierApplications suppliers={suppliers.filter(matches)} startTab={supplierFilter === "more_info" ? "more_info" : "ready"}
            actioningId={actioningId} onDecide={handleVerify} onOpenSupplier={onOpenSupplier} />
        )}

        {supAction && <SupplierActionDialog action={supAction} onSessionExpired={onSessionExpired} onClose={() => setSupAction(null)}
          onDone={(r) => { if (r && r.switchTo) return setSupAction({ kind: r.switchTo, s: supAction.s }); setSupAction(null); load(); }} />}
        {loadState === "ready" && !(supplierFilter === "pending") && (
          <section aria-label="Suppliers" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {pendingShown.length > 0 && supplierFilter === "all" && <span style={{ ...disp, fontSize: 18, fontWeight: 800, color: C.ink }}>All other suppliers</span>}
            {listedShown.length === 0 && <div style={{ ...body, textAlign: "center", color: C.muted, fontSize: 13, padding: 32, border: `1px dashed ${C.lineStrong}`, borderRadius: 12, background: "#fff" }}>{supQ ? `No supplier matches “${supplierQuery}”.` : "No suppliers here."}</div>}
            <style>{SUPPLIER_GRID_CSS}</style>
            <div className="leap-sup-grid" data-testid="suppliers-grid">
              {listedShown.map((s) => <SupplierCard key={s.id} s={changeOf[s.id] ? { ...s, waitingChange: changeOf[s.id] } : s} onOpen={() => { if (changeOf[s.id]) revealWaitingChange(changeOf[s.id].bank ? "bank" : "verification"); onOpenSupplier(s.id); }} onAction={(kind) => setSupAction({ kind, s })} />)}      {/* patch-supplier-freeze */}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

// Catalog moderation: a reject says why. The admin ticks one or more reasons (and may write a note, required for "Other");
// the supplier gets them in a notification and sees them in My Drafts (Not published) (migration 118).
const REJECTION_REASONS = [
  ["wrong_category", "Wrong category"], ["wrong_photos", "Wrong photos"], ["wrong_part", "Wrong part classification"],
  ["wrong_fitment", "Wrong vehicle (fitment)"], ["wrong_oe", "Wrong OE number"], ["wrong_price", "Price looks wrong"],
  ["unclear_text", "Name or description not clear"], ["duplicate", "Duplicate product"], ["other", "Other (write a note)"],
];
function RejectReasonPanel({ count = 1, busy = false, onCancel, onConfirm }) {
  const [picked, setPicked] = useState([]);
  const [note, setNote] = useState("");
  const toggle = (key) => setPicked((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  const needsNote = picked.includes("other") && !note.trim();
  const canSend = picked.length > 0 && !needsNote && !busy;
  return (
    <div data-testid="reject-reasons" style={{ borderTop: `1px solid ${C.line}`, padding: 16 }}>
      <div style={{ ...body, fontSize: 13, fontWeight: 800, color: C.red }}>
        {count > 1 ? `Reject ${count} products – why?` : "Reject this product – why?"}{" "}
        <span style={{ fontWeight: 600, color: C.muted }}>(choose at least one; the supplier sees them in Chinese)</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 10 }}>
        {REJECTION_REASONS.map(([key, label]) => {
          const on = picked.includes(key);
          return (
            <label key={key} style={{ ...body, display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", border: `1px solid ${on ? C.red : C.line}`, background: on ? C.redBg : "#fff", borderRadius: 8, fontSize: 12.5, cursor: "pointer" }}>
              <input type="checkbox" checked={on} onChange={() => toggle(key)} />{label}
            </label>
          );
        })}
      </div>
      <div style={{ ...body, marginTop: 10, fontSize: 11.5, fontWeight: 700, color: C.muted }}>Note to the supplier (optional; required for “Other”)</div>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2}
        style={{ ...body, marginTop: 5, width: "100%", boxSizing: "border-box", border: `1px solid ${needsNote ? C.red : C.line}`, borderRadius: 8, padding: "9px 11px", fontSize: 12.5, resize: "vertical" }} />
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
        <button onClick={onCancel} disabled={busy} style={{ ...body, padding: "8px 14px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Cancel</button>
        <button data-testid="reject-confirm" disabled={!canSend} onClick={() => onConfirm(picked, note.trim())}
          style={{ ...body, padding: "8px 14px", borderRadius: 8, border: "none", background: C.red, color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: canSend ? "pointer" : "default", opacity: canSend ? 1 : 0.45 }}>
          {busy ? "Rejecting…" : `Reject and tell the supplier${picked.length > 0 ? ` (${picked.length} reason${picked.length === 1 ? "" : "s"})` : ""}`}
        </button>
      </div>
    </div>
  );
}

// patch-moderation-media-zoom: in Moderation, every photo and the video as 96 px tiles. Pointing at one opens a big square preview beside it
// (the video plays there, muted, looping); a click opens it full screen, with arrows (and the keys) through all of them. A line says whether
// the photos and the video are all there; a missing mandatory video is a red tile.
function ModerationMedia({ images = [], videoUrl = null, minPhotos = 4, videoRequired = true, maxSeconds = 8 }) {
  const full = (u) => (/^https?:/.test(u) ? u : `${API_BASE_URL}${u}`);
  const items = [...images.map((u, i) => ({ kind: "photo", src: full(u), label: `Photo ${i + 1}` })), ...(videoUrl ? [{ kind: "video", src: full(videoUrl), label: "Video" }] : [])];
  const [hover, setHover] = useState(null);      // { i, x, y }
  const [open, setOpen] = useState(null);      // index shown full screen
  const [dur, setDur] = useState(null);
  const ZW = 440;
  useEffect(() => {
    if (open === null) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((o) => (o + 1) % items.length);
      if (e.key === "ArrowLeft") setOpen((o) => (o - 1 + items.length) % items.length);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, items.length]);
  const enter = (i, e) => {
    const r = e.currentTarget.getBoundingClientRect();
    let x = r.right + 14; if (x + ZW > window.innerWidth - 8) x = Math.max(8, r.left - ZW - 14);
    const y = Math.min(Math.max(8, r.top - 160), window.innerHeight - ZW - 10);
    setHover({ i, x, y });
  };
  const okPhotos = images.length >= minPhotos;
  const longVideo = dur != null && dur > maxSeconds + 0.05;
  const chip = (ok, text) => <span style={{ ...body, fontSize: 11.5, fontWeight: 700, borderRadius: 999, padding: "2px 9px", border: `1px solid ${ok ? "#9BD8BE" : "#F0B8B2"}`, background: ok ? "#E3F4EC" : "#FAE6E4", color: ok ? "#13714B" : "#A82E25" }}>{ok ? "✓ " : "⚠ "}{text}</span>;
  const tile = { position: "relative", width: 96, height: 96, borderRadius: 10, overflow: "hidden", border: "2px solid #fff", boxShadow: "0 1px 3px rgba(0,0,0,0.15)", cursor: "zoom-in", flex: "none", padding: 0, background: "#DDE5EB" };
  const h = hover && items[hover.i];
  const o = open !== null && items[open];
  const navBtn = { width: 44, height: 44, borderRadius: "50%", border: "none", background: "#fff", fontSize: 18, fontWeight: 800, cursor: "pointer", flex: "none" };
  return (
    <div data-testid="moderation-media" style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {items.map((it, i) => (
          <button key={it.src} type="button" data-testid={it.kind === "video" ? "media-video" : "media-photo"} aria-label={`${it.label}: zoom`}
            onMouseEnter={(e) => enter(i, e)} onMouseLeave={() => setHover(null)} onClick={() => { setHover(null); setOpen(i); }}
            style={tile}>
            {it.kind === "photo"
              ? <img src={it.src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              : <video src={it.src} muted playsInline preload="metadata" onLoadedMetadata={(e) => setDur(e.currentTarget.duration)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", background: "#000" }} />}
            <span style={{ ...body, position: "absolute", left: 5, top: 5, fontSize: 10, fontWeight: 800, color: "#fff", background: "rgba(7,32,47,0.7)", borderRadius: 6, padding: "0 5px" }}>{it.kind === "video" ? "▶" : i + 1}</span>
            {it.kind === "video" && <span style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}><span style={{ width: 34, height: 34, borderRadius: "50%", background: "rgba(249,179,23,0.95)", display: "grid", placeItems: "center", fontSize: 13, color: "#1a1200" }}>▶</span></span>}
            {it.kind === "video" && dur != null && <span style={{ ...body, position: "absolute", right: 5, bottom: 5, fontSize: 10, fontWeight: 800, color: "#fff", background: "rgba(0,0,0,0.6)", borderRadius: 6, padding: "0 5px" }}>{dur.toFixed(1)} s</span>}
          </button>
        ))}
        {!videoUrl && videoRequired && <div data-testid="media-no-video" style={{ ...body, width: 96, height: 96, borderRadius: 10, border: `1.5px dashed ${C.red}`, background: "#FFF5F4", display: "grid", placeItems: "center", textAlign: "center", fontSize: 11, fontWeight: 700, color: "#A82E25" }}>No video<br />(mandatory)</div>}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 10 }}>
        {chip(okPhotos, `${images.length} photo${images.length === 1 ? "" : "s"} (${minPhotos} needed)`)}
        {videoUrl ? chip(!longVideo, dur != null ? `video ${dur.toFixed(1)} s (max ${maxSeconds} s)` : "video") : chip(!videoRequired, videoRequired ? "no video (mandatory)" : "no video")}
        <span style={{ ...body, fontSize: 11.5, color: C.muted, fontWeight: 600 }}>Point to zoom · click for full screen</span>
      </div>
      {h && createPortal(
        <div data-testid="media-zoom" style={{ position: "fixed", zIndex: 1000, left: hover.x, top: hover.y, width: ZW, height: ZW, borderRadius: 14, background: "#fff", boxShadow: "0 18px 50px rgba(7,32,47,0.35)", padding: 8, pointerEvents: "none", boxSizing: "border-box" }}>
          {h.kind === "photo"
            ? <img src={h.src} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", borderRadius: 10, background: C.canvas, display: "block" }} />
            : <video src={h.src} autoPlay muted loop playsInline style={{ width: "100%", height: "100%", objectFit: "contain", borderRadius: 10, background: "#000", display: "block" }} />}
          <span style={{ ...body, position: "absolute", left: 16, bottom: 16, fontSize: 11.5, fontWeight: 800, color: "#fff", background: "rgba(7,32,47,0.75)", borderRadius: 8, padding: "3px 9px" }}>{h.label}{h.kind === "video" ? " · 🔇" : ""}</span>
        </div>, document.body)}
      {o && createPortal(
        <div data-testid="media-full" role="dialog" aria-modal="true" onClick={() => setOpen(null)} style={{ position: "fixed", inset: 0, zIndex: 1001, background: "rgba(7,20,30,0.88)", display: "flex", alignItems: "center", justifyContent: "center", gap: 14, padding: 20 }}>
          {items.length > 1 && <button type="button" aria-label="Previous" onClick={(e) => { e.stopPropagation(); setOpen((x) => (x - 1 + items.length) % items.length); }} style={navBtn}>←</button>}
          <div onClick={(e) => e.stopPropagation()} style={{ width: "min(80vw, 80vh, 760px)", aspectRatio: "1 / 1", borderRadius: 14, overflow: "hidden", background: o.kind === "video" ? "#000" : "#fff" }}>
            {o.kind === "photo"
              ? <img src={o.src} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
              : <video key={o.src} src={o.src} autoPlay muted loop controls playsInline style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />}
          </div>
          {items.length > 1 && <button type="button" aria-label="Next" onClick={(e) => { e.stopPropagation(); setOpen((x) => (x + 1) % items.length); }} style={navBtn}>→</button>}
          <button type="button" aria-label="Close" onClick={() => setOpen(null)} style={{ ...navBtn, position: "absolute", top: 20, right: 20 }}>✕</button>
          <div style={{ ...body, position: "absolute", bottom: 22, left: "50%", transform: "translateX(-50%)", color: "#fff", fontSize: 13, fontWeight: 800 }}>{open + 1} of {items.length} · {o.label}</div>
        </div>, document.body)}
    </div>
  );
}

function ModerationPage({ onSessionExpired }) {
  const [mediaReq, setMediaReq] = useState({ minPhotos: 4, videoRequired: true, max: 8 });      // patch-moderation-media-zoom
  const [textVersion, setTextVersion] = useState(null);      // patch-moderation-text-sync: the copy of the names and descriptions being reviewed
  const [textNote, setTextNote] = useState(null);      // { conflict, text }
  const [mutedFor, setMutedFor] = useState({});      // patch-buyer-video-muted: the "Buyers see it muted" tick per product (until approved)
  const [queue, setQueue] = useState([]);
  const [modTab, setModTab] = useState("waiting");      // patch-products-go-live: waiting | rules
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [actioningId, setActioningId] = useState(null);
  const [reviewingId, setReviewingId] = useState(null); // which item has the translation panel open
  const [rejectingId, setRejectingId] = useState(null); // which item has the reject reasons open
  const [bulkRejecting, setBulkRejecting] = useState(false); // the reject reasons for the selected items are open
  const [nameEn, setNameEn] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  // Attributes: removed from the moderation review (not used any more).
  // The minimum name lengths set in All Products > Product requirements (English, Arabic): the reviewed names follow them.
  const [nameMins, setNameMins] = useState({ en: 15, ar: 15 });
  useEffect(() => {
    fetchProductRequirements().then((r) => { setNameMins({ en: r.nameMinEn ?? 15, ar: r.nameMinAr ?? 15 }); setMediaReq({ minPhotos: Number(r.minPhotos) || 4, videoRequired: r.videoRequired !== false, max: Number(r.maxVideoDurationSeconds) || 8 }); }).catch(() => {});      // patch-moderation-media-zoom
  }, []);

  // Real bulk actions (new). Bulk reject is simple (no review needed,
  // matching the single-item reject flow). Bulk approve deliberately
  // does NOT skip the real translation-review gate -- selecting "Review
  // & approve selected" opens a real batch table where each item still
  // needs its own real reviewed English/Arabic name, just filled in
  // together in one screen instead of one page navigation at a time.
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [bulkMode, setBulkMode] = useState("none"); // 'none' | 'reviewing_approve'
  const [bulkTranslations, setBulkTranslations] = useState({}); // { [productId]: { nameEn, descriptionEn, nameAr, descriptionAr } }
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);
  const [bulkResultMessage, setBulkResultMessage] = useState(null);

  const load = () => {
    setLoadState("loading");
    fetchModerationQueue(getStoredToken())
      .then((data) => { setQueue(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => fetchModerationQueue(getStoredToken()).then(setIfChanged(setQueue)), { enabled: loadState === "ready" });

  const openReview = (m) => {
    setReviewingId(m.id);
    // patch-moderation-text-sync: what is saved now (also on the product page); only an empty one starts from the supplier's original
    setNameEn(m.nameEn && m.nameEn !== m.nameZh ? m.nameEn : (m.nameZh || ""));
    setDescriptionEn(m.descriptionEn || m.descriptionZh || "");
    setNameAr(m.nameAr || "");
    setDescriptionAr(m.descriptionAr || "");
    setTextVersion(m.textVersion || null); setTextNote(null);
  };
  // patch-moderation-text-sync: "Save, approve later"
  const saveTextOnly = async (productId) => {
    setActioningId(productId); setErrorMessage(null); setTextNote(null);
    try {
      const res = await fetch(`${API_BASE_URL}/catalog/products/${productId}/moderation-text`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` },
        body: JSON.stringify({ nameEn, nameAr, descriptionEn, descriptionAr, textVersion }) });
      if (res.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
      const d = await res.json().catch(() => ({}));
      if (res.status === 409) { setTextNote({ conflict: true, text: d.error }); return; }
      if (!res.ok) throw new Error(d.error || `Request failed (${res.status})`);
      setTextVersion(d.textVersion || null);
      setQueue((q) => q.map((x) => (x.id === productId ? { ...x, nameEn: d.nameEn, nameAr: d.nameAr, descriptionEn: d.descriptionEn, descriptionAr: d.descriptionAr, textVersion: d.textVersion } : x)));
      setTextNote({ conflict: false, text: "✓ Saved: the product page shows it too. It still waits for approval." });
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setActioningId(null);
    }
  };
  // the copy changed elsewhere: load the saved one again (what was typed here is dropped)
  const reloadText = async (productId) => {
    try {
      const list = await fetchModerationQueue(getStoredToken());
      setQueue(list);
      const m = list.find((x) => x.id === productId);
      if (m) openReview(m);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };
  const cancelReview = () => {
    setReviewingId(null); setNameEn(""); setDescriptionEn(""); setNameAr(""); setDescriptionAr("");
  };

  const confirmApproval = async (productId) => {
    // Both required, not just English — the confirmed 40-country launch
    // list includes the entire GCC plus Jordan, real markets where
    // Arabic isn't optional.
    const missing = [];
    if (!nameEn.trim()) missing.push("English name");
    if (!nameAr.trim()) missing.push("Arabic name");
    if (missing.length > 0) {
      setErrorMessage(`Enter the reviewed ${missing.join(" and ")} before approving.`);
      return;
    }
    setActioningId(productId);
    try {
      // patch-buyer-video-muted: the approval also saves the "Buyers see it muted" tick
      const item = queue.find((q) => q.id === productId);
      const videoMuted = mutedFor[productId] ?? (item ? item.videoMuted !== false : true);
      const res = await fetch(`${API_BASE_URL}/catalog/products/${productId}/moderate`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` },
        body: JSON.stringify({ action: "approve", nameEn: nameEn.trim(), descriptionEn: descriptionEn.trim() || undefined, nameAr: nameAr.trim(), descriptionAr: descriptionAr.trim() || undefined, videoMuted, textVersion }) });      // patch-moderation-text-sync: + textVersion
      if (res.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
      if (res.status === 409) { const d = await res.json().catch(() => ({})); setTextNote({ conflict: true, text: d.error }); return; }      // patch-moderation-text-sync
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || `Request failed (${res.status})`); }
      cancelReview();
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setActioningId(null);
    }
  };

  const handleReject = async (productId, reasons, note) => {
    setActioningId(productId);
    try {
      await moderateProduct(getStoredToken(), productId, "reject", { rejectionReasons: reasons, rejectionNote: note || undefined });
      setRejectingId(null);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setActioningId(null);
    }
  };

  // patch-product-cards: the review (or the reject reasons) opens under the cards: bring it into view
  const reviewPanelRef = useRef(null);
  useEffect(() => {
    if ((reviewingId || rejectingId) && reviewPanelRef.current && reviewPanelRef.current.scrollIntoView) reviewPanelRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [reviewingId, rejectingId]);
  const toggleSelected = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const toggleSelectAll = () => {
    setSelectedIds((prev) => (prev.size === queue.length ? new Set() : new Set(queue.map((m) => m.id))));
  };
  const clearSelection = () => { setSelectedIds(new Set()); setBulkMode("none"); setBulkRejecting(false); };

  const handleBulkReject = async (reasons, note) => {
    setIsBulkSubmitting(true);
    setBulkResultMessage(null);
    try {
      const items = Array.from(selectedIds).map((productId) => ({ productId, action: "reject", rejectionReasons: reasons, rejectionNote: note || undefined }));
      const { results } = await bulkModerateProducts(getStoredToken(), items);
      const failCount = results.filter((r) => !r.success).length;
      setBulkResultMessage(failCount === 0 ? `${results.length} listing(s) rejected.` : `${results.length - failCount} rejected, ${failCount} failed.`);
      clearSelection();
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  const openBulkApprovalReview = () => {
    const initial = {};
    queue.filter((m) => selectedIds.has(m.id)).forEach((m) => {
      // patch-products-go-live: the texts already saved (filled in automatically, or by a person) first; the supplier's own only when there are none
      const zh = (t) => /[\u3400-\u9fff]/.test(t || "");
      initial[m.id] = { nameEn: m.nameEn && !zh(m.nameEn) ? m.nameEn : (m.nameZh || ""), descriptionEn: m.descriptionEn || m.descriptionZh || "", nameAr: m.nameAr || "", descriptionAr: m.descriptionAr || "" };
    });
    setBulkTranslations(initial);
    setBulkMode("reviewing_approve");
  };
  const updateBulkField = (productId, field, value) => {
    setBulkTranslations((prev) => ({ ...prev, [productId]: { ...prev[productId], [field]: value } }));
  };

  const handleBulkApprove = async () => {
    const missing = Array.from(selectedIds).filter((id) => !bulkTranslations[id]?.nameEn?.trim() || !bulkTranslations[id]?.nameAr?.trim());
    if (missing.length > 0) {
      setErrorMessage(`${missing.length} item(s) are still missing a required English or Arabic name.`);
      return;
    }
    setIsBulkSubmitting(true);
    setErrorMessage(null);
    setBulkResultMessage(null);
    try {
      const items = Array.from(selectedIds).map((productId) => ({
        productId, action: "approve",
        nameEn: bulkTranslations[productId].nameEn.trim(),
        descriptionEn: bulkTranslations[productId].descriptionEn?.trim() || undefined,
        nameAr: bulkTranslations[productId].nameAr.trim(),
        descriptionAr: bulkTranslations[productId].descriptionAr?.trim() || undefined,
      }));
      const { results } = await bulkModerateProducts(getStoredToken(), items);
      const failCount = results.filter((r) => !r.success).length;
      setBulkResultMessage(failCount === 0 ? `${results.length} listing(s) approved.` : `${results.length - failCount} approved, ${failCount} failed — check each item's translation.`);
      clearSelection();
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  return (
    <div>
      <TopBar title="Catalog moderation" subtitle={loadState === "ready" ? (queue.total > queue.length ? `${queue.total} listings awaiting review · the first ${queue.length} shown` : `${queue.length} listings awaiting review`) : "Loading…"} />
      {/* patch-products-go-live: Waiting | ⚙ Rules */}
      <div role="tablist" style={{ display: "flex", gap: 6, padding: "12px 24px 0" }}>
        {[["waiting", `Waiting${loadState === "ready" ? ` (${queue.total || queue.length})` : ""}`], ["rules", "⚙ Rules"]].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={modTab === id} onClick={() => setModTab(id)} data-testid={`moderation-tab-${id}`}
            style={{ ...body, minHeight: 36, padding: "0 14px", borderRadius: 999, border: `1px solid ${modTab === id ? C.navy : C.line}`, background: modTab === id ? C.navy : "#fff", color: modTab === id ? "#fff" : C.ink, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>{label}</button>
        ))}
      </div>
      {modTab === "rules" && <div style={{ padding: 24 }}><ProductRulesCard onSessionExpired={onSessionExpired} /></div>}
      <div style={{ padding: 24, display: modTab === "rules" ? "none" : "flex", flexDirection: "column", gap: 12 }}>
        {loadState === "loading" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading moderation queue…</div></Card>}
        {loadState === "error" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>Couldn't load the moderation queue: {errorMessage}</div></Card>}
        {loadState === "ready" && queue.length === 0 && (
          <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Nothing awaiting review right now.</div></Card>
        )}
        {errorMessage && loadState === "ready" && (
          <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10 }}>{errorMessage}</div>
        )}
        {bulkResultMessage && (
          <div style={{ ...body, fontSize: 12, color: C.gauge, background: C.gaugeBg, borderRadius: 8, padding: 10 }}>{bulkResultMessage}</div>
        )}

        {loadState === "ready" && queue.length > 0 && bulkMode === "none" && (
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "4px 4px" }}>
            <label style={{ ...body, display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>
              <input type="checkbox" checked={selectedIds.size === queue.length && queue.length > 0} onChange={toggleSelectAll} />
              Select all
            </label>
            {selectedIds.size > 0 && (
              <>
                <span style={{ ...body, fontSize: 12.5, color: C.muted }}>{selectedIds.size} selected</span>
                <button
                  disabled={isBulkSubmitting}
                  onClick={openBulkApprovalReview}
                  style={{ ...body, display: "flex", alignItems: "center", gap: 5, padding: "7px 13px", borderRadius: 8, border: "none", background: C.gaugeBg, color: C.gauge, fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                ><Check size={13} />Review &amp; approve selected</button>
                <button
                  disabled={isBulkSubmitting}
                  onClick={() => setBulkRejecting(true)}
                  style={{ ...body, display: "flex", alignItems: "center", gap: 5, padding: "7px 13px", borderRadius: 8, border: "none", background: C.redBg, color: C.red, fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                ><X size={13} />{isBulkSubmitting ? "Rejecting…" : "Reject selected"}</button>
                <button onClick={() => { clearSelection(); setBulkResultMessage(null); }} style={{ ...body, padding: "7px 13px", borderRadius: 8, border: `1px solid ${C.line}`, background: "none", color: C.muted, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                  Clear
                </button>
              </>
            )}
          </div>
        )}

        {bulkMode === "reviewing_approve" && (
          <Card>
            <div style={{ padding: 16 }}>
              <div style={{ ...body, fontWeight: 700, fontSize: 13.5, marginBottom: 4 }}>Batch review — {selectedIds.size} listing(s)</div>
              <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 14 }}>
                Every listing still needs its own reviewed English and Arabic name before it can be approved. Names and descriptions filled in automatically are already here: check them, then approve.
              </div>
              {queue.filter((m) => selectedIds.has(m.id)).map((m, i, arr) => (
                <div key={m.id} style={{ padding: "14px 0", borderBottom: i < arr.length - 1 ? `1px solid ${C.line}` : "none" }}>
                  <div style={{ ...body, fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>{m.nameZh || m.name} <span style={{ color: C.muted, fontWeight: 500 }}>· OEM {m.oemNumber}</span></div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <input
                      value={bulkTranslations[m.id]?.nameEn || ""}
                      onChange={(e) => updateBulkField(m.id, "nameEn", e.target.value)}
                      placeholder="English name (required)"
                      style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 12.5, boxSizing: "border-box" }}
                    />
                    <input
                      value={bulkTranslations[m.id]?.nameAr || ""}
                      onChange={(e) => updateBulkField(m.id, "nameAr", e.target.value)}
                      placeholder="Arabic name (required)"
                      dir="rtl"
                      style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 12.5, boxSizing: "border-box" }}
                    />
                  </div>
                </div>
              ))}
              <div style={{ display: "flex", gap: 8, marginTop: 14, justifyContent: "flex-end" }}>
                <button onClick={() => { clearSelection(); setBulkResultMessage(null); }} style={{ ...body, padding: "9px 16px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Cancel</button>
                <button
                  disabled={isBulkSubmitting}
                  onClick={handleBulkApprove}
                  style={{ ...body, padding: "9px 16px", borderRadius: 8, border: "none", background: isBulkSubmitting ? "#D1D5DB" : C.gauge, color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: isBulkSubmitting ? "default" : "pointer" }}
                >{isBulkSubmitting ? "Approving…" : `Approve all (${selectedIds.size})`}</button>
              </div>
            </div>
          </Card>
        )}

        {bulkMode === "none" && bulkRejecting && selectedIds.size > 0 && (
          <Card>
            <RejectReasonPanel count={selectedIds.size} busy={isBulkSubmitting} onCancel={() => setBulkRejecting(false)} onConfirm={handleBulkReject} />
          </Card>
        )}

        {bulkMode === "none" && loadState === "ready" && queue.length > 0 && (
          <div data-testid="moderation-grid" style={productGrid}>
            {queue.map((m) => (
              <div key={m.id} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <FlowBadges m={m} />      {/* patch-products-go-live */}
                <ModerationCard m={m} apiBase={API_BASE_URL} picked={selectedIds.has(m.id)} onToggle={() => toggleSelected(m.id)}
                  onReview={() => openReview(m)} onReject={() => { setReviewingId(null); setRejectingId(m.id); }}
                  busy={actioningId === m.id} active={reviewingId === m.id || rejectingId === m.id} />
              </div>
            ))}
          </div>
        )}
        {bulkMode === "none" && loadState === "ready" && queue.filter((m) => m.id === reviewingId || m.id === rejectingId).map(m => {
          const isReviewing = reviewingId === m.id;
          return (
            <Card key={m.id}>
              <div ref={reviewPanelRef} style={{ display: "flex", gap: 12, alignItems: "center", padding: "14px 16px 12px" }}>
                {m.images && m.images.length > 0 ? (
                  <img src={`${API_BASE_URL}${m.images[0]}`} alt="" style={{ width: 44, height: 44, borderRadius: 9, objectFit: "cover", border: `1px solid ${C.line}` }} />
                ) : (
                  <div style={{ width: 44, height: 44, borderRadius: 9, background: C.canvas, display: "flex", alignItems: "center", justifyContent: "center" }}><PackageSearch size={19} color={C.ink} /></div>
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...body, fontWeight: 800, fontSize: 14, color: C.ink }}>{isReviewing ? "Review" : "Reject"}: {m.nameZh || m.name}</div>
                  <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 2 }}>{m.supplierName} · {m.category} · {m.part} · OEM {m.oemNumber} · submitted {new Date(m.submittedAt).toLocaleDateString()}</div>
                </div>
              </div>

              {rejectingId === m.id && (
                <RejectReasonPanel busy={actioningId === m.id} onCancel={() => setRejectingId(null)} onConfirm={(reasons, note) => handleReject(m.id, reasons, note)} />
              )}

              {isReviewing && (
                <div style={{ padding: "0 16px 16px" }}>
                  <div style={{ background: C.canvas, borderRadius: 10, padding: 16 }}>
                    <ModerationMedia images={m.images || []} videoUrl={m.videoUrl || null} minPhotos={mediaReq.minPhotos} videoRequired={mediaReq.videoRequired} maxSeconds={mediaReq.max} />      {/* patch-moderation-media-zoom */}
                    {m.videoUrl && <div style={{ maxWidth: 460, marginBottom: 12, marginTop: -8 }}><VideoMutedTick on={mutedFor[m.id] ?? (m.videoMuted !== false)} onChange={(v) => setMutedFor((x) => ({ ...x, [m.id]: v }))} note="On by default. Saved with Approve. Untick only if the sound helps the buyer." /></div>}      {/* patch-buyer-video-muted */}
                    {m.descriptionZh && (
                      <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 12 }}>
                        <strong>Original (supplier's language):</strong> {m.descriptionZh}
                      </div>
                    )}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                      <div>
                        <div style={{ ...body, fontSize: 11.5, fontWeight: 700, color: C.muted, marginBottom: 5 }}>English name (required to approve)</div>
                        <input
                          value={nameEn}
                          onChange={(e) => setNameEn(e.target.value)}
                          maxLength={100}
                          style={{ ...body, width: "100%", border: `1px solid ${C.line}`, borderRadius: 8, padding: "9px 11px", fontSize: 13, boxSizing: "border-box" }}
                        />
                        <span style={{ ...body, fontSize: 10.5, color: nameEn.length > 0 && (nameEn.length < nameMins.en || nameEn.length > 100) ? C.red : C.muted }}>{nameEn.length}/100 (min {nameMins.en})</span>
                      </div>
                      <div>
                        <div style={{ ...body, fontSize: 11.5, fontWeight: 700, color: C.muted, marginBottom: 5 }}>English description (required to approve)</div>
                        <input
                          value={descriptionEn}
                          onChange={(e) => setDescriptionEn(e.target.value)}
                          maxLength={150}
                          style={{ ...body, width: "100%", border: `1px solid ${C.line}`, borderRadius: 8, padding: "9px 11px", fontSize: 13, boxSizing: "border-box" }}
                        />
                        <span style={{ ...body, fontSize: 10.5, color: descriptionEn.length > 0 && (descriptionEn.length < 100 || descriptionEn.length > 150) ? C.red : C.muted }}>{descriptionEn.length}/150 (min 100)</span>
                      </div>
                      <div>
                        <div style={{ ...body, fontSize: 11.5, fontWeight: 700, color: C.muted, marginBottom: 5 }}>Arabic name (required to approve)</div>
                        <input
                          value={nameAr}
                          onChange={(e) => setNameAr(e.target.value)}
                          dir="rtl"
                          maxLength={100}
                          style={{ ...body, width: "100%", border: `1px solid ${C.line}`, borderRadius: 8, padding: "9px 11px", fontSize: 13, boxSizing: "border-box" }}
                        />
                        <span style={{ ...body, fontSize: 10.5, color: nameAr.length > 0 && (nameAr.length < nameMins.ar || nameAr.length > 100) ? C.red : C.muted }}>{nameAr.length}/100 (min {nameMins.ar})</span>
                      </div>
                      <div>
                        <div style={{ ...body, fontSize: 11.5, fontWeight: 700, color: C.muted, marginBottom: 5 }}>Arabic description (required to approve)</div>
                        <input
                          value={descriptionAr}
                          onChange={(e) => setDescriptionAr(e.target.value)}
                          dir="rtl"
                          maxLength={150}
                          style={{ ...body, width: "100%", border: `1px solid ${C.line}`, borderRadius: 8, padding: "9px 11px", fontSize: 13, boxSizing: "border-box" }}
                        />
                        <span style={{ ...body, fontSize: 10.5, color: descriptionAr.length > 0 && (descriptionAr.length < 100 || descriptionAr.length > 150) ? C.red : C.muted }}>{descriptionAr.length}/150 (min 100)</span>
                      </div>
                    </div>
                    {textNote && (      /* patch-moderation-text-sync */
                      <div role={textNote.conflict ? "alert" : "status"} data-testid="moderation-text-note" style={{ ...body, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 12, padding: "8px 12px", borderRadius: 9, fontSize: 12.5, fontWeight: 700, background: textNote.conflict ? "#FBF0DC" : "#E3F4EC", color: textNote.conflict ? "#8A5A12" : "#13714B" }}>
                        <span>{textNote.text}</span>
                        {textNote.conflict && <button type="button" onClick={() => reloadText(m.id)} style={{ ...body, marginLeft: "auto", padding: "5px 12px", borderRadius: 7, border: "none", background: C.signal, color: C.onSignal, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>Reload them</button>}
                      </div>
                    )}
                    <div style={{ display: "flex", gap: 8, marginTop: 14, justifyContent: "flex-end" }}>
                      <button onClick={cancelReview} style={{ ...body, padding: "9px 16px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Cancel</button>
                      <button type="button" data-testid="moderation-save-text" disabled={actioningId === m.id} onClick={() => saveTextOnly(m.id)}      /* patch-moderation-text-sync */
                        style={{ ...body, padding: "9px 16px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12.5, fontWeight: 700, cursor: actioningId === m.id ? "default" : "pointer" }}>Save, approve later</button>
                      <button
                        disabled={actioningId === m.id}
                        onClick={() => confirmApproval(m.id)}
                        style={{ ...body, padding: "9px 16px", borderRadius: 8, border: "none", background: actioningId === m.id ? "#D1D5DB" : C.gauge, color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: actioningId === m.id ? "default" : "pointer" }}
                      >{actioningId === m.id ? "Approving…" : "Confirm Approval"}</button>
                    </div>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

// Real, admin-only management of the Brand->Model->Generation->Engine/
// Transmission cascade the structured supplier product-submission form
// depends on. Without this, that cascade could only ever contain
// whatever was hardcoded into db/seed.js — an admin can now add (or
// remove) a brand/model/generation/engine/transmission directly.
//
// Drill-down navigation (Brands -> Models -> Generations -> Engines &
// Transmissions) with breadcrumbs, rather than one giant flat page —
// matches how deep the real cascade actually is.
// Real admin page for the "request a part we don't carry" system's
// own delivery-day estimate engine -- confirmed via a rendered
// mockup with the person through several rounds of design discussion
// before building. Country groups (top) let one real rule cover many
// real destination countries at once; the rules table (bottom)
// matches a real product's own weight/volume/warehouse/destination
// against a real, admin-configured number of days. Reorder uses this
// app's own already-established up/down pattern (see moveCategory
// etc.), not a new drag-and-drop library.
// The page's header (the common page design) above the delivery rules screen.
const DELIVERY_TABS = [
  { id: "flow", label: "⚙ How it works", subtitle: "How the delivery date shown to buyers is worked out" },
  { id: "rules", label: "Delivery rules", subtitle: "How long a parcel takes from each warehouse country to each group of destination countries" },
  { id: "groups", label: "Destination country groups", subtitle: "The groups of destination countries the delivery rules are written for" },
];
// Delivery Rules > "⚙ How it works": how the delivery date a buyer sees is worked out, step by step, with the settings inside each step
// (confirmed with the person via mockup). Rules and country groups stay in their own tabs; step 3 shows the list and which rule wins.
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function DeliveryFlowCard({ rules, groups, countries, warehouseCountries, onSessionExpired, onGoTo }) {
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState(null);
  const [tryIt, setTryIt] = useState({ warehouseCountry: warehouseCountries[0] || "China", destinationIsoCode: "SA", weightKg: 2, lengthCm: "", widthCm: "", heightCm: "" });
  const [preview, setPreview] = useState(null);
  useEffect(() => { fetchDeliverySettings(getStoredToken()).then((s) => { setSaved(s); setDraft(s); }).catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setState(err.message); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!draft) return undefined;
    const id = setTimeout(() => {
      previewDelivery(getStoredToken(), { ...tryIt, weightKg: tryIt.weightKg === "" ? null : Number(tryIt.weightKg), lengthCm: tryIt.lengthCm === "" ? null : Number(tryIt.lengthCm), widthCm: tryIt.widthCm === "" ? null : Number(tryIt.widthCm), heightCm: tryIt.heightCm === "" ? null : Number(tryIt.heightCm), destinationIsoCode: tryIt.destinationIsoCode || null, settings: draft })
        .then(setPreview).catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setPreview({ error: err.message }); });
    }, 250);
    return () => clearTimeout(id);
  }, [draft, tryIt]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!draft) return state ? <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red }}>{state}</div> : <span style={{ ...body, color: C.muted }}>Loading…</span>;
  const keys = ["fallbackCountryIso", "noRuleAction", "fallbackDays", "prepDays", "inspectionDays", "offDays", "showMode", "rangeDays", "notifyMode", "summaryHour", "fallbackPriceCnyPerKg", "minShippingCny", "volumetricDivisor"];
  const changed = keys.some((k) => JSON.stringify(draft[k]) !== JSON.stringify(saved[k]));
  const set = (k, v) => { setDraft((d) => ({ ...d, [k]: v })); setState(null); };
  const chip = (k, v, label) => (      // patch-delivery-rules-redesign: larger chips
    <button key={String(v)} type="button" aria-pressed={draft[k] === v} onClick={() => set(k, v)} style={{ ...body, fontSize: 12.5, fontWeight: 700, borderRadius: 999, height: 32, padding: "0 13px", cursor: "pointer", color: draft[k] === v ? "#fff" : C.ink, background: draft[k] === v ? C.navy : "#fff", border: `1px solid ${draft[k] === v ? C.navy : C.lineStrong}`, boxShadow: draft[k] === v ? "0 1px 3px rgba(11,49,70,0.25)" : "none" }}>{label}</button>
  );
  const dayChip = (d) => { const on = draft.offDays.includes(d); return (
    <button key={d} type="button" onClick={() => set("offDays", on ? draft.offDays.filter((x) => x !== d) : [...draft.offDays, d].sort())} disabled={!on && draft.offDays.length >= 3} style={{ ...body, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "5px 11px", cursor: "pointer", color: on ? "#fff" : C.ink, background: on ? C.navy : "#fff", border: `1px solid ${on ? C.navy : C.line}` }}>{WEEKDAYS[d]}</button>
  ); };
  const num = (k, min, max) => <input type="number" min={min} max={max} value={draft[k]} onChange={(e) => set(k, e.target.value === "" ? "" : Number(e.target.value))} style={{ ...body, width: 56, fontSize: 12.5, fontWeight: 800, border: `1px solid ${C.line}`, borderRadius: 6, padding: "4px 6px", textAlign: "center" }} />;
  const hint = (t) => <span style={{ ...body, fontSize: 11.5, color: C.muted }}>{t}</span>;
  const ctl = (label, content) => (<div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "7px 0", borderTop: `1px dashed ${C.line}`, ...body, fontSize: 12.5 }}><b style={{ minWidth: 220 }}>{label}</b>{content}</div>);
  const branch = (tone, title, content) => { const t = { g: ["#9ed9b7", "#f3fbf6"], r: ["#f2b8b2", "#fff6f5"], y: ["#f6d58c", "#fffaf0"] }[tone]; return <div style={{ border: `1.5px solid ${t[0]}`, background: t[1], borderRadius: 10, padding: "8px 10px", ...body, fontSize: 12 }}><b style={{ display: "block", fontSize: 12.5, marginBottom: 4 }}>{title}</b>{content}</div>; };
  const tagGo = (t) => <span style={{ display: "inline-block", marginTop: 4, fontSize: 11, fontWeight: 800, color: C.ink, background: C.signal, borderRadius: 6, padding: "1px 7px" }}>{t}</span>;
  const link = (t, tab) => <button type="button" onClick={() => onGoTo && onGoTo(tab)} style={{ ...body, background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 11.5, fontWeight: 800, color: C.torque, marginRight: 14 }}>{t}</button>;
  const step = (n, title, desc, children, last) => (
    <div style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: 12 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ width: 36, height: 36, borderRadius: "50%", background: C.navy, color: C.signal, fontWeight: 900, fontSize: 15, display: "grid", placeItems: "center", boxShadow: `0 0 0 4px ${C.goldTint}`, ...body }}>{n}</div>
        {!last && <div style={{ width: 3, flex: 1, background: `linear-gradient(${C.lineStrong}, ${C.line})`, margin: "6px 0", borderRadius: 2 }} />}
      </div>
      <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "14px 16px", marginBottom: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.05), 0 4px 12px rgba(11,49,70,0.04)" }}>
        <div style={{ ...disp, fontSize: 15, fontWeight: 800, color: C.ink }}>{title}</div>
        <div style={{ ...body, fontSize: 12.5, color: C.muted, marginBottom: 10, lineHeight: 1.45 }}>{desc}</div>
        {children}
      </div>
    </div>
  );
  const countryName = (iso) => (countries.find((c) => c.isoCode === iso) || {}).name || iso;
  const sizeText = (r) => (r.minVolumeCm3 != null && r.maxVolumeCm3 != null ? `${r.minVolumeCm3}–${r.maxVolumeCm3} cm³` : r.maxVolumeCm3 != null ? `up to ${r.maxVolumeCm3} cm³` : r.minVolumeCm3 != null ? `over ${r.minVolumeCm3} cm³` : "any");
  const checkOf = (i) => (preview && !preview.error && Array.isArray(preview.checks) ? preview.checks[i] : null);
  const weightText = (r) => (r.minWeightKg != null && r.maxWeightKg != null ? `${r.minWeightKg}–${r.maxWeightKg} kg` : r.maxWeightKg != null ? `up to ${r.maxWeightKg} kg` : r.minWeightKg != null ? `over ${r.minWeightKg} kg` : "any");
  const fmt = (days) => { if (days == null) return null; const d = new Date(Date.now() + days * 86400000); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
  const plain = [
    <>The buyer's country comes from their address, else their internet address; if neither, <b>{countryName(draft.fallbackCountryIso)}</b>.</>,
    <>A part with no weight or size is <b>hidden</b> from buyers (its shipping cannot be priced).</>,
    <>Your <b>{rules.length} rule{rules.length === 1 ? "" : "s"}</b> are checked top to bottom; the first that fits gives the days.</>,
    draft.noRuleAction === "days" ? <>If none fits: <b>{draft.fallbackDays} days</b>.</> : <>If none fits: <b>no date is shown</b>.</>,
    <>Shipping in the price: the rule's price (or the buyer country's own) × the chargeable weight (÷ <b>{draft.volumetricDivisor}</b>), at least <b>¥{draft.minShippingCny}</b>; {draft.fallbackPriceCnyPerKg != null ? <>with no rule or no price: <b>¥{draft.fallbackPriceCnyPerKg}/kg</b>.</> : <>with no rule or no price: the product is <b>hidden</b>.</>}</>,
    <>Then <b>+{draft.prepDays}</b> day(s) to prepare and <b>+{draft.inspectionDays}</b> for inspection{draft.offDays.length ? <>, skipping <b>{draft.offDays.map((d) => WEEKDAYS[d]).join(", ")}</b></> : ""}.</>,
    draft.showMode === "date" ? <>The buyer sees <b>one date</b>.</> : <>The buyer sees a <b>range of ±{draft.rangeDays} day(s)</b>.</>,
    draft.notifyMode === "each" ? <>You are told as soon as more things are missing (at most once an hour).</> : draft.notifyMode === "daily" ? <>You get a summary every day at <b>{String(draft.summaryHour).padStart(2, "0")}:00</b>.</> : <>You are told at <b>{String(draft.summaryHour).padStart(2, "0")}:00</b> only when something is missing.</>,
  ];
  const save = async () => {
    setState("Saving…");
    try { const s = await saveDeliverySettings(getStoredToken(), { ...draft, summaryTz: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Riyadh" }); setSaved(s); setDraft(s); setState("Saved. Buyers see the new dates within a minute."); }
    catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setState(err.message); }
  };
  const sel = { ...body, fontSize: 12.5, fontWeight: 700, border: `1px solid ${C.line}`, borderRadius: 6, padding: "4px 6px", background: "#fff" };
  const winner = preview && !preview.error ? preview.ruleIndex : -1;
  return (
    <div data-testid="delivery-flow" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 310px", gap: 18, alignItems: "start" }}>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <span style={{ ...disp, fontSize: 17, fontWeight: 800 }}>How a delivery date is worked out</span>
          <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.gauge, background: "#e3f6ea", borderRadius: 999, padding: "3px 10px" }}>● Fully automatic</span>
        </div>
        {(() => {      // patch-delivery-rules-redesign: where things stand, each tile opens its tab
          const inGroup = new Set(groups.flatMap((g) => g.members.map((m) => m.isoCode)));
          const loose = countries.filter((c) => !inGroup.has(c.isoCode)).length;
          const tile = (value, text, tab, warn) => (
            <button key={text} type="button" onClick={() => tab && onGoTo && onGoTo(tab)} style={{ ...body, textAlign: "left", background: warn ? C.amberBg : "#fff", border: `1px solid ${warn ? "#F1D9A8" : C.line}`, borderRadius: 12, padding: "10px 14px", cursor: tab ? "pointer" : "default", boxShadow: "0 1px 2px rgba(11,49,70,0.05)" }}>
              <div style={{ ...mono, fontSize: 20, fontWeight: 800, color: warn ? C.amberInk : C.ink }}>{value}</div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: C.muted }}>{text}{tab ? " →" : ""}</div>
            </button>
          );
          return (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 10, marginBottom: 16 }}>
              {tile(rules.length, rules.length === 1 ? "delivery rule" : "delivery rules", "rules")}
              {tile(groups.length, groups.length === 1 ? "country group" : "country groups", "groups")}
              {tile(loose, "countries in no group", "groups", loose > 0)}
              {tile(warehouseCountries.length, warehouseCountries.length === 1 ? "warehouse country" : "warehouse countries", null)}
            </div>
          );
        })()}
        {step(1, "Where the part goes", "The buyer's country: from their default address; if they have none (or are not logged in), from their internet address.",
          ctl("If the country cannot be found, use", <select value={draft.fallbackCountryIso} onChange={(e) => set("fallbackCountryIso", e.target.value)} style={sel}>{countries.map((c) => <option key={c.isoCode} value={c.isoCode}>{c.name}</option>)}</select>))}
        {step(2, "Where it ships from, and its size", "The supplier's warehouse country; the part's weight and size (the product's own, else the part's usual ones, shown as \"approx.\").",
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {branch("g", "✓ Weight and size known", <>Go on to the rules.<br />{tagGo("Go to step 3 ↓")}</>)}
            {branch("r", "✕ No weight or size at all", <>The product is hidden from buyers: its shipping cannot be priced. It is listed in your summary (step 7) so it can be fixed.</>)}
          </div>)}
        {step(3, "Match your rules, top to bottom", "The first rule that fits (warehouse country, destination group, weight, size) gives the days and the shipping price; a country with its own price and days uses those.", <>
          <table style={{ width: "100%", borderCollapse: "collapse", ...body, fontSize: 12 }}>
            <thead><tr>{["#", "From", "To", "Weight", "Size", "Days", "¥/kg", "Try it"].map((h) => <th key={h} style={{ textAlign: "left", padding: "5px 8px", color: C.muted, fontWeight: 600, fontSize: 11 }}>{h}</th>)}</tr></thead>
            <tbody>
              {rules.length === 0 && <tr><td colSpan={8} style={{ padding: "8px", color: C.muted }}>No rules yet: every product gets the step 4 result.</td></tr>}
              {rules.map((r, i) => (
                <tr key={r.id} style={{ background: i === winner ? "#fff4e0" : "transparent", fontWeight: i === winner ? 700 : 400 }}>
                  <td style={{ padding: "5px 8px", borderTop: `1px solid ${C.line}` }}>{i + 1}</td>
                  <td style={{ padding: "5px 8px", borderTop: `1px solid ${C.line}` }}>{r.warehouseCountry || "Any"}</td>
                  <td style={{ padding: "5px 8px", borderTop: `1px solid ${C.line}` }}>{r.destinationGroupName || "Any"}</td>
                  <td style={{ padding: "5px 8px", borderTop: `1px solid ${C.line}` }}>{weightText(r)}</td>
                  <td style={{ padding: "5px 8px", borderTop: `1px solid ${C.line}` }}>{sizeText(r)}</td>
                  <td style={{ padding: "5px 8px", borderTop: `1px solid ${C.line}` }}>{r.deliveryDays}</td>
                  <td style={{ padding: "5px 8px", borderTop: `1px solid ${C.line}` }}>{r.priceCnyPerKg != null ? `¥${r.priceCnyPerKg}` : "general"}{(r.countryPrices || []).length ? <span style={{ color: C.muted }}> · {r.countryPrices.length} countr{r.countryPrices.length === 1 ? "y" : "ies"}</span> : null}</td>
                  <td style={{ padding: "5px 8px", borderTop: `1px solid ${C.line}`, fontWeight: 600, color: !checkOf(i) ? C.muted : checkOf(i).fits ? C.gauge : C.red }}>
                    {!checkOf(i) ? "…" : checkOf(i).wins ? "✓ fits · wins" : checkOf(i).fits ? "✓ fits (a rule above wins)" : `✗ ${checkOf(i).reasons.join("; ")}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 6 }}>{link("✎ Edit the rules →", "rules")}{link(`Country groups (${groups.length}) →`, "groups")}</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
            {branch("g", "✓ A rule fits", <>Its days are used.<br />{tagGo("Go to step 5 ↓")}</>)}
            {branch("y", "… No rule fits", tagGo("Go to step 4 ↓"))}
          </div>
        </>)}
        {step(4, "No rule fits", "Used only when none of your rules matches.",
          <>{ctl("Then", <>{chip("noRuleAction", "days", "Use a number of days")}{draft.noRuleAction === "days" && <>{num("fallbackDays", 1, 60)} days {hint("(1 to 60)")}</>}{chip("noRuleAction", "hide", "Hide the delivery date")}</>)}
          {ctl("General shipping price", <>¥ <input type="number" min={0} step="0.5" value={draft.fallbackPriceCnyPerKg ?? ""} placeholder="none" onChange={(e) => set("fallbackPriceCnyPerKg", e.target.value === "" ? null : Number(e.target.value))} style={{ ...body, width: 70, fontSize: 12.5, fontWeight: 800, border: `1px solid ${C.line}`, borderRadius: 6, padding: "4px 6px", textAlign: "center" }} /> per kg {hint("(RMB, 0.01 to 10000; also used by a rule with no price; empty = such a product is hidden)")}</>)}</>)}
        {step(5, "Work out the shipping price", "Added to the product's price for the buyer's country (Pricing > Fee components > Shipping from Delivery Rules).", <>
          {ctl("Price per kg", hint("the rule's price for the buyer's country if it has one, else the rule's default; if no rule fits or the rule has no price, the general price (step 4)"))}
          {ctl("Chargeable weight", <>the greater of the weight and L × W × H ÷ {num("volumetricDivisor", 4000, 6000)} {hint("(4000 to 6000; air freight is 5000)")}</>)}
          {ctl("Minimum per item", <>¥ {num("minShippingCny", 0, 300)} {hint("(RMB, 0 to 300, so a tiny part still pays something)")}</>)}
          <div style={{ marginTop: 6 }}>{link("✎ Set prices for each rule and country →", "rules")}</div>
        </>)}
        {step(6, "Turn the days into the date the buyer sees", "Counted from the day the buyer orders.", <>
          {ctl("Add for the supplier to prepare", <>{num("prepDays", 0, 10)} day(s) {hint("(0 to 10)")}</>)}
          {ctl("Add for the hub inspection", <>{num("inspectionDays", 0, 10)} day(s) {hint("(0 to 10)")}</>)}
          {ctl("Do not count", <>{[5, 6, 0].map(dayChip)} {hint("(no deliveries on these days; at most 3)")}</>)}
          {ctl("Show the buyer", <>{chip("showMode", "date", "One date (\"Arrives Nov 17\")")}{chip("showMode", "range", "A range (\"Nov 16–18\")")}{draft.showMode === "range" && <>± {num("rangeDays", 1, 5)} day(s)</>}</>)}
        </>)}
        {step(7, "What you are told", "So no product is left with a wrong or missing date: products with no weight or size, products with no rule for some country group, buyer countries in no group.", <>
          {ctl("Tell me", [chip("notifyMode", "each", "As soon as more is missing"), chip("notifyMode", "daily", "Once a day (summary)"), chip("notifyMode", "failures", "Only when something is missing")])}
          {draft.notifyMode !== "each" && ctl("At", <>{num("summaryHour", 0, 23)}:00 {hint("(your time)")}</>)}
        </>, true)}
      </div>
      <div style={{ position: "sticky", top: 12, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.05)" }}>
          <div style={{ margin: "-14px -14px 12px", padding: "11px 14px", borderRadius: "14px 14px 0 0", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, ...disp, fontSize: 14, fontWeight: 800, color: "#fff" }}>Try it <span style={{ ...body, fontSize: 11.5, fontWeight: 600, color: C.onNavyMuted }}>· a product, as a buyer would see it</span></div>
          <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: "6px 8px", alignItems: "center", ...body, fontSize: 12 }}>
            <span>Ships from</span><select value={tryIt.warehouseCountry} onChange={(e) => setTryIt((t) => ({ ...t, warehouseCountry: e.target.value }))} style={sel}>{(warehouseCountries.length ? warehouseCountries : ["China"]).map((w) => <option key={w}>{w}</option>)}</select>
            <span>Buyer in</span><select value={tryIt.destinationIsoCode} onChange={(e) => setTryIt((t) => ({ ...t, destinationIsoCode: e.target.value }))} style={sel}><option value="">(unknown)</option>{countries.map((c) => <option key={c.isoCode} value={c.isoCode}>{c.name}</option>)}</select>
            <span>Weight</span><span><input type="number" min={0} step={0.5} value={tryIt.weightKg} onChange={(e) => setTryIt((t) => ({ ...t, weightKg: e.target.value }))} style={{ ...sel, width: 70 }} /> kg</span>
            <span>Size (cm)</span><span style={{ display: "flex", gap: 4, alignItems: "center" }}>{["lengthCm", "widthCm", "heightCm"].map((k, i) => <React.Fragment key={k}>{i > 0 && "×"}<input type="number" min={0} placeholder={["L", "W", "H"][i]} value={tryIt[k]} onChange={(e) => setTryIt((t) => ({ ...t, [k]: e.target.value }))} style={{ ...sel, width: 52 }} /></React.Fragment>)}</span>
          </div>
          <div style={{ marginTop: 10, background: "#f4f6f9", borderRadius: 8, padding: 10, ...body, fontSize: 12.5 }}>
            {!preview ? hint("Working it out…") : preview.error ? <span style={{ color: C.red }}>{preview.error}</span> : <>
              {!tryIt.destinationIsoCode && <div>Country not found → <b>{countryName(preview.destinationIsoCode)}</b></div>}
              <div>{preview.matched ? <>Rule <b>#{preview.ruleIndex + 1}</b>: {preview.ruleDays} days</> : <>No rule fits → {preview.hidden ? <b>no date shown</b> : <b>{draft.fallbackDays} days</b>}</>}</div>
              {!preview.hidden && <div>+ {draft.prepDays} prepare + {draft.inspectionDays} inspection{draft.offDays.length ? `, not counting ${draft.offDays.map((d) => WEEKDAYS[d].slice(0, 3)).join("/")}` : ""} = <b>{preview.days} calendar days</b></div>}
              {preview.shipping && <div style={{ marginTop: 4 }}>Shipping in the price: {preview.shipping.ok ? <><b>¥{preview.shipping.amountCny.toFixed(2)}</b> {hint(`(¥${preview.shipping.rateCnyPerKg}/kg${preview.shipping.countryPrice ? " for this country" : preview.shipping.matched ? "" : ", general price"} × ${preview.shipping.chargeableKg.toFixed(2)} kg${preview.shipping.minimumApplied ? ", minimum" : ""})`)}</> : preview.shipping.reason === "missing_size" ? hint("enter the weight and size") : <b style={{ color: C.red }}>no price: the product is hidden</b>}</div>}
              <div style={{ marginTop: 8, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 10px", background: "#fff" }}>Buyer sees: <span style={{ display: "inline-block", background: "#e3f6ea", color: "#17663a", fontWeight: 800, borderRadius: 6, padding: "2px 8px" }}>{preview.hidden ? "In stock" : preview.range ? `In stock · Delivery ${fmt(preview.days - preview.range)} – ${fmt(preview.days + preview.range)}` : `In stock · Arrives ${fmt(preview.days)}`}</span></div>
            </>}
          </div>
          {hint("Size is optional; without it, rules with a size (volume) limit cannot fit. The rules table (step 3) says why each rule fits or not.")}
        </div>
        <div style={{ background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, color: "#fff", borderRadius: 14, padding: 14, boxShadow: "0 8px 24px rgba(7,32,47,0.25)" }}>      {/* patch-delivery-navy */}
          <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: C.signal, marginBottom: 8 }}>In plain words</div>
          <ol style={{ paddingLeft: 18, margin: 0, ...body, fontSize: 12.5, lineHeight: 1.6, color: "#DDE6EE" }}>{plain.map((p, i) => <li key={i}>{p}</li>)}</ol>
        </div>
        <div style={{ background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, borderRadius: 14, padding: 14, boxShadow: "0 8px 24px rgba(7,32,47,0.25)" }}>
          {changed && <div style={{ ...body, fontSize: 12, fontWeight: 700, color: C.signal, marginBottom: 8 }}>● You have unsaved changes</div>}
          <button type="button" data-testid="delivery-flow-save" disabled={!changed} onClick={save} style={{ display: "block", width: "100%", ...body, fontSize: 13.5, fontWeight: 800, color: C.onSignal, background: changed ? C.signal : "#5B7282", border: "none", borderRadius: 10, height: 42, cursor: changed ? "pointer" : "default" }}>Save rules</button>
          <div style={{ marginTop: 8, ...body, fontSize: 11.5, color: C.onNavyMuted }}>{state || (saved.updatedAt ? `Last saved ${new Date(saved.updatedAt).toLocaleString()}` : "")}</div>
        </div>
      </div>
    </div>
  );
}

function DeliveryRulesPage({ onSessionExpired }) {
  const [tab, setTab] = useState("flow");
  const current = DELIVERY_TABS.find((t) => t.id === tab);
  return (
    <div>
      <TopBar title={current.label} subtitle={current.subtitle} tabs={{ label: "Delivery Rules", tabs: DELIVERY_TABS.map(({ id, label }) => ({ id, label })), activeId: tab, onSelect: setTab }} />
      <DeliveryRulesBody section={tab} onSessionExpired={onSessionExpired} onGoTo={setTab} />
    </div>
  );
}

// Delivery rules: chosen countries with their own shipping price (RMB per kg) and their own delivery days (patch-delivery-prices, confirmed with the person via mockup)
function CountryPricesCell({ rule, countries, onSave }) {
  const list = rule.countryPrices || [];
  const nameOf = (iso) => (countries.find((c) => c.isoCode === iso) || {}).name || iso;
  const save = (next) => onSave(next.map(({ isoCode, priceCnyPerKg, deliveryDays }) => ({ isoCode, priceCnyPerKg, deliveryDays })));
  const edit = (iso, key, value) => {
    const n = Number(value);
    const row = list.find((x) => x.isoCode === iso);
    if (!(n > 0) || !row || row[key] === n) return;
    save(list.map((x) => (x.isoCode === iso ? { ...x, [key]: key === "deliveryDays" ? Math.round(n) : n } : x)));
  };
  const inp = { ...mono, width: 58, height: 26, boxSizing: "border-box", fontSize: 12, fontWeight: 700, border: `1px solid ${C.lineStrong}`, borderRadius: 7, padding: "0 6px", textAlign: "right", background: "#fff", color: C.ink };      // patch-delivery-rules-redesign
  return (
    <div data-testid="country-prices" style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
      {list.map((x) => (
        <span key={`${x.isoCode}-${x.priceCnyPerKg}-${x.deliveryDays}`} style={{ ...body, fontSize: 12, fontWeight: 700, color: C.ink, background: C.surfaceHigh, border: `1px solid ${C.line}`, borderRadius: 10, padding: "4px 6px 4px 10px", display: "inline-flex", alignItems: "center", gap: 5 }}>
          {nameOf(x.isoCode)} <span style={{ color: C.muted, fontWeight: 600 }}>¥</span><input type="number" data-leap-plain="" aria-label={`${nameOf(x.isoCode)} price per kg`} min={0} step="0.5" defaultValue={x.priceCnyPerKg} onBlur={(e) => edit(x.isoCode, "priceCnyPerKg", e.target.value)} style={inp} /><span style={{ color: C.muted, fontWeight: 600 }}>/kg</span>
          <input type="number" data-leap-plain="" aria-label={`${nameOf(x.isoCode)} delivery days`} min={1} max={120} defaultValue={x.deliveryDays} onBlur={(e) => edit(x.isoCode, "deliveryDays", e.target.value)} style={{ ...inp, width: 44 }} /><span style={{ color: C.muted, fontWeight: 600 }}>days</span>
          <button type="button" onClick={() => save(list.filter((y) => y.isoCode !== x.isoCode))} title="Remove this country" style={{ background: "none", border: "none", cursor: "pointer", display: "flex", padding: 0 }}><X size={10} color={C.muted} /></button>
        </span>
      ))}
      <select value="" aria-label="Add a country price" onChange={(e) => { if (e.target.value) save([...list, { isoCode: e.target.value, priceCnyPerKg: rule.priceCnyPerKg || 10, deliveryDays: rule.deliveryDays }]); }} style={{ ...body, fontSize: 12, fontWeight: 700, height: 34, minHeight: 0, border: `1px dashed ${C.lineStrong}`, borderRadius: 10, padding: "0 10px", background: "#fff", color: C.ink }}>
        <option value="">+ Country price</option>
        {countries.filter((c) => !list.some((x) => x.isoCode === c.isoCode)).map((c) => <option key={c.isoCode} value={c.isoCode}>{c.name}</option>)}
      </select>
    </div>
  );
}

function DeliveryRulesBody({ onSessionExpired, section = "rules", onGoTo }) {
  const [groups, setGroups] = useState([]);
  const [rules, setRules] = useState([]);
  const [countries, setCountries] = useState([]);
  const [warehouseCountries, setWarehouseCountries] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [newGroupName, setNewGroupName] = useState("");
  const [pendingRuleDelete, setPendingRuleDelete] = useState(null); const [pendingGroupDelete, setPendingGroupDelete] = useState(null);      // patch-delivery-rules-redesign

  const refresh = async () => {
    try {
      const [g, r, c, wc] = await Promise.all([
        fetchCountryGroups(getStoredToken()),
        fetchDeliveryRules(getStoredToken()),
        fetchCountriesList(getStoredToken()),
        fetchWarehouseCountries(getStoredToken()),
      ]);
      setGroups(g);
      setRules(r);
      setCountries(c);
      setWarehouseCountries(wc);
      setErrorMessage(null);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const load = async () => {
    setLoadState("loading");
    await refresh();
    setLoadState((prev) => (prev === "loading" ? "ready" : prev));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) return;
    try {
      await createCountryGroup(getStoredToken(), newGroupName.trim());
      setNewGroupName("");
      refresh();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleDeleteGroup = async (id) => {
    try {
      await deleteCountryGroup(getStoredToken(), id);
      refresh();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleAddMember = async (groupId, isoCode) => {
    try {
      await addCountryGroupMember(getStoredToken(), groupId, isoCode);
      refresh();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleRemoveMember = async (groupId, isoCode) => {
    try {
      await removeCountryGroupMember(getStoredToken(), groupId, isoCode);
      refresh();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleAddRule = async () => {
    try {
      await createDeliveryRule(getStoredToken(), { deliveryDays: 7 });
      refresh();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleUpdateRule = async (id, patch) => {
    try {
      const updated = await updateDeliveryRule(getStoredToken(), id, patch);
      setRules((prev) => prev.map((r) => (r.id === id ? updated : r)));
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleDeleteRule = async (id) => {
    try {
      await deleteDeliveryRule(getStoredToken(), id);
      refresh();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleMove = async (index, direction) => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= rules.length) return;
    const newOrder = [...rules];
    [newOrder[index], newOrder[targetIndex]] = [newOrder[targetIndex], newOrder[index]];
    setRules(newOrder);
    try {
      await reorderDeliveryRules(getStoredToken(), newOrder.map((r) => r.id));
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
      refresh();
    }
  };

  const numInputStyle = { width: 60, fontSize: 12.5, border: `1px solid ${C.line}`, borderRadius: 6, padding: "4px 6px" };

  if (loadState === "loading") return <div style={{ padding: 24 }}><span style={{ ...body, color: C.muted }}>Loading…</span></div>;

  return (
    <div style={{ padding: 24 }}>
      {errorMessage && (
        <div style={{ ...body, fontSize: 12.5, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 16 }}>{errorMessage}</div>
      )}

      {section === "flow" && <DeliveryFlowCard rules={rules} groups={groups} countries={countries} warehouseCountries={warehouseCountries} onSessionExpired={onSessionExpired} onGoTo={onGoTo} />}
      {section === "groups" && (
        <div data-testid="delivery-groups">
          {/* patch-delivery-rules-redesign: the add form in a gold card, a warning card for the countries in no group, then one card per group:
              its countries as chips (+ Add country), which rules use it, and Delete (asks first). */}
          <div style={{ border: `1px solid ${C.signal}`, background: C.goldTint, borderRadius: 14, padding: 14, marginBottom: 16, display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", boxShadow: `inset 4px 0 0 ${C.navy}` }}>      {/* patch-delivery-navy */}
            <label style={{ display: "block", flex: "1 1 260px", maxWidth: 420 }}>
              <span style={{ ...disp, display: "block", fontSize: 14.5, fontWeight: 800, color: C.ink, marginBottom: 2 }}>Add a group</span>
              <span style={{ ...body, display: "block", fontSize: 11.5, color: C.muted, marginBottom: 8 }}>e.g. “Gulf countries”: then add its countries, and write rules for it</span>
              <input value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleCreateGroup()} placeholder="New group name"
                style={{ ...body, width: "100%", boxSizing: "border-box", height: 40, fontSize: 13, border: `1px solid ${C.lineStrong}`, borderRadius: 10, padding: "0 12px", background: "#fff" }} />
            </label>
            <button onClick={handleCreateGroup} disabled={!newGroupName.trim()} style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 40, padding: "0 16px", borderRadius: 10, border: `1px solid ${newGroupName.trim() ? C.signalDark : "#D1D5DB"}`, background: newGroupName.trim() ? C.signal : "#D1D5DB", color: C.onSignal, fontSize: 13, fontWeight: 800, cursor: newGroupName.trim() ? "pointer" : "default" }}>
              <Plus size={15} /> Add group
            </button>
          </div>
          {(() => {
            const inGroup = new Set(groups.flatMap((g) => g.members.map((m) => m.isoCode)));
            const loose = countries.filter((c) => !inGroup.has(c.isoCode));
            if (loose.length === 0) return <div style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 12, padding: "10px 14px", marginBottom: 16 }}>✓ Every country is in a group.</div>;
            return (
              <div style={{ border: "1px solid #F1D9A8", background: C.amberBg, borderRadius: 12, padding: "10px 14px", marginBottom: 16 }}>
                <div style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.amberInk }}>{loose.length} {loose.length === 1 ? "country is" : "countries are"} in no group: only rules for “Any country” can fit buyers there.</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
                  {loose.slice(0, 40).map((c) => <span key={c.isoCode} style={{ ...body, fontSize: 11, color: C.amberInk, background: "#fff", border: "1px solid #F1D9A8", borderRadius: 999, padding: "1px 8px" }}>{c.name}</span>)}
                  {loose.length > 40 && <span style={{ ...body, fontSize: 11, color: C.amberInk }}>+{loose.length - 40} more</span>}
                </div>
              </div>
            );
          })()}
          {groups.length === 0 && <div style={{ ...body, fontSize: 13, color: C.muted, textAlign: "center", padding: 28, border: `1px dashed ${C.lineStrong}`, borderRadius: 12, background: "#fff" }}>No groups yet.</div>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 14 }}>
            {groups.map((g) => {
              const usedBy = rules.map((r, i) => (String(r.destinationGroupId) === String(g.id) ? i + 1 : null)).filter(Boolean);
              return (
                <div key={g.id} data-testid="country-group" style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: "0 2px 8px rgba(11,49,70,0.08)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }}>
                    <span style={{ width: 34, height: 34, borderRadius: 10, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Globe size={16} color={C.navy} /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ ...body, fontSize: 14.5, fontWeight: 800, color: "#fff" }}>{g.name}</div>
                      <div style={{ ...body, fontSize: 11.5, color: usedBy.length ? C.signal : C.onNavyMuted }}>{g.members.length} {g.members.length === 1 ? "country" : "countries"} · {usedBy.length ? `used by rule${usedBy.length === 1 ? "" : "s"} ${usedBy.map((n) => `#${n}`).join(", ")}` : "no rule uses it yet"}</div>
                    </div>
                    {pendingGroupDelete === g.id ? (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <button type="button" onClick={() => { setPendingGroupDelete(null); handleDeleteGroup(g.id); }} style={{ ...body, fontSize: 12, fontWeight: 800, color: "#fff", background: C.red, border: "none", borderRadius: 8, height: 28, padding: "0 10px", cursor: "pointer" }}>Delete</button>
                        <button type="button" onClick={() => setPendingGroupDelete(null)} style={{ ...body, fontSize: 12, fontWeight: 700, color: C.onNavyMuted, background: "none", border: "none", cursor: "pointer" }}>Keep</button>
                      </span>
                    ) : (
                      <button onClick={() => setPendingGroupDelete(g.id)} title="Delete group" aria-label={`Delete ${g.name}`} style={{ width: 28, height: 28, borderRadius: 8, border: "1px solid rgba(255,138,122,0.5)", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}><X size={14} color="#FF8A7A" /></button>
                    )}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "12px 14px", flex: 1, alignContent: "flex-start" }}>
                    {g.members.length === 0 && <span style={{ ...body, fontSize: 12, color: C.muted }}>No countries yet.</span>}
                    {g.members.map((m) => (
                      <span key={m.isoCode} style={{ ...body, fontSize: 12, fontWeight: 600, color: C.ink, background: C.surfaceHigh, border: `1px solid ${C.line}`, borderRadius: 999, padding: "3px 4px 3px 10px", display: "inline-flex", alignItems: "center", gap: 5 }}>
                        <span style={{ ...mono, fontSize: 10, fontWeight: 800, color: C.muted }}>{m.isoCode}</span>{m.name}
                        <button onClick={() => handleRemoveMember(g.id, m.isoCode)} aria-label={`Remove ${m.name}`} style={{ width: 18, height: 18, borderRadius: "50%", background: "#fff", border: `1px solid ${C.line}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}><X size={10} color={C.muted} /></button>
                      </span>
                    ))}
                  </div>
                  <div style={{ padding: "10px 14px", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh, borderRadius: "0 0 14px 14px" }}>
                    <select value="" onChange={(e) => { if (e.target.value) handleAddMember(g.id, e.target.value); }} aria-label={`Add a country to ${g.name}`}
                      style={{ ...body, width: "100%", height: 34, fontSize: 12.5, fontWeight: 700, border: `1px dashed ${C.lineStrong}`, borderRadius: 9, padding: "0 10px", background: "#fff", color: C.ink }}>
                      <option value="">+ Add a country</option>
                      {countries.filter((c) => !g.members.some((m) => m.isoCode === c.isoCode)).map((c) => <option key={c.isoCode} value={c.isoCode}>{c.name}</option>)}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {section === "rules" && (
        <div data-testid="delivery-rules">
          {/* patch-delivery-rules-redesign: each rule as a card (its number, a sentence that says what it does, the fields, the country prices),
              the order arrows and Delete (asks first) in its header; a big "+ Add rule" at the end. */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14, padding: "10px 14px", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, boxShadow: "0 6px 16px rgba(7,32,47,0.18)" }}>      {/* patch-delivery-navy */}
            <div>
              <div style={{ ...disp, fontSize: 16, fontWeight: 800, color: "#fff" }}>{rules.length} delivery {rules.length === 1 ? "rule" : "rules"}</div>
              <div style={{ ...body, fontSize: 12, color: C.onNavyMuted, marginTop: 1 }}>Checked from the top: the <b>first rule that fits</b> gives the days and the shipping price. Use the arrows to change the order.</div>
            </div>
            <button onClick={() => onGoTo && onGoTo("flow")} style={{ ...body, marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6, height: 34, padding: "0 14px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.1)", color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Try a product in “How it works” →</button>
          </div>
          {rules.length === 0 && <div style={{ ...body, fontSize: 13, color: C.muted, textAlign: "center", padding: 28, border: `1px dashed ${C.lineStrong}`, borderRadius: 12, background: "#fff", marginBottom: 14 }}>No rules yet: every product gets the “no rule fits” result (How it works, step 4).</div>}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {rules.map((rule, i) => {
              const range = (a, b, unit) => (a != null && b != null ? `${a}–${b} ${unit}` : b != null ? `up to ${b} ${unit}` : a != null ? `over ${a} ${unit}` : null);
              const groupName = (groups.find((g) => String(g.id) === String(rule.destinationGroupId)) || {}).name;
              const sentence = [
                <b key="f">{rule.warehouseCountry || "Any warehouse"}</b>, " → ", <b key="t">{groupName || "any country"}</b>,
                range(rule.minWeightKg, rule.maxWeightKg, "kg") ? ` · ${range(rule.minWeightKg, rule.maxWeightKg, "kg")}` : " · any weight",
                range(rule.minVolumeCm3, rule.maxVolumeCm3, "cm³") ? ` · ${range(rule.minVolumeCm3, rule.maxVolumeCm3, "cm³")}` : "",
              ];
              const label = (t) => <span style={{ ...body, display: "block", fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 5 }}>{t}</span>;
              const box = { ...body, height: 36, boxSizing: "border-box", fontSize: 13, border: `1px solid ${C.lineStrong}`, borderRadius: 9, padding: "0 10px", background: "#fff", color: C.ink };
              const numBox = { ...box, width: 80, minHeight: 0 };
              return (
                <div key={rule.id} data-testid="delivery-rule" style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: "0 2px 8px rgba(11,49,70,0.08)", overflow: "hidden" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }}>
                    <span style={{ width: 30, height: 30, borderRadius: "50%", background: C.signal, color: C.navy, ...body, fontWeight: 900, fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{i + 1}</span>
                    <span style={{ ...body, fontSize: 13.5, color: "#fff", minWidth: 0, flex: 1 }}>{sentence}</span>
                    <span style={{ ...body, fontSize: 13, fontWeight: 800, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 999, padding: "4px 12px", whiteSpace: "nowrap" }}>{rule.deliveryDays} days</span>
                    <span style={{ ...mono, fontSize: 12.5, fontWeight: 800, color: rule.priceCnyPerKg != null ? C.signal : C.onNavyMuted, whiteSpace: "nowrap" }}>{rule.priceCnyPerKg != null ? `¥${rule.priceCnyPerKg}/kg` : "general price"}</span>
                    <span style={{ display: "inline-flex", gap: 4 }}>
                      {[["up", ChevronUp, "Move up", i === 0], ["down", ChevronDown, "Move down", i === rules.length - 1]].map(([dir, Icon, title, off]) => (
                        <button key={dir} type="button" onClick={() => handleMove(i, dir)} disabled={off} title={title} aria-label={`${title} rule ${i + 1}`} style={{ width: 28, height: 28, borderRadius: 8, border: "1px solid rgba(255,255,255,0.22)", background: "rgba(255,255,255,0.1)", cursor: off ? "default" : "pointer", opacity: off ? 0.3 : 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}><Icon size={14} color="#fff" /></button>
                      ))}
                    </span>
                    {pendingRuleDelete === rule.id ? (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <button type="button" onClick={() => { setPendingRuleDelete(null); handleDeleteRule(rule.id); }} style={{ ...body, fontSize: 12, fontWeight: 800, color: "#fff", background: C.red, border: "none", borderRadius: 8, height: 28, padding: "0 10px", cursor: "pointer" }}>Delete rule {i + 1}</button>
                        <button type="button" onClick={() => setPendingRuleDelete(null)} style={{ ...body, fontSize: 12, fontWeight: 700, color: C.onNavyMuted, background: "none", border: "none", cursor: "pointer" }}>Keep</button>
                      </span>
                    ) : (
                      <button type="button" onClick={() => setPendingRuleDelete(rule.id)} title="Delete rule" aria-label={`Delete rule ${i + 1}`} style={{ width: 28, height: 28, borderRadius: 8, border: "1px solid rgba(255,138,122,0.5)", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}><X size={14} color="#FF8A7A" /></button>
                    )}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 14, padding: "14px 14px 6px" }}>
                    <label style={{ display: "block" }}>{label("Ships from")}
                      <select value={rule.warehouseCountry || ""} onChange={(e) => handleUpdateRule(rule.id, { warehouseCountry: e.target.value || null })} style={{ ...box, width: "100%" }}>
                        <option value="">Any warehouse</option>
                        {rule.warehouseCountry && !warehouseCountries.includes(rule.warehouseCountry) && <option value={rule.warehouseCountry}>{rule.warehouseCountry} (no longer in use)</option>}
                        {warehouseCountries.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </label>
                    <label style={{ display: "block" }}>{label("Goes to")}
                      <select value={rule.destinationGroupId || ""} onChange={(e) => handleUpdateRule(rule.id, { destinationGroupId: e.target.value || null })} style={{ ...box, width: "100%" }}>
                        <option value="">Any country</option>
                        {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                      </select>
                    </label>
                    <div>{label("Weight (kg)")}
                      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <input type="number" aria-label={`Rule ${i + 1} weight from`} defaultValue={rule.minWeightKg ?? ""} placeholder="any" style={numBox} onBlur={(e) => handleUpdateRule(rule.id, { minWeightKg: e.target.value === "" ? null : Number(e.target.value) })} />
                        <span style={{ color: C.muted }}>to</span>
                        <input type="number" aria-label={`Rule ${i + 1} weight to`} defaultValue={rule.maxWeightKg ?? ""} placeholder="any" style={numBox} onBlur={(e) => handleUpdateRule(rule.id, { maxWeightKg: e.target.value === "" ? null : Number(e.target.value) })} />
                      </span>
                    </div>
                    <div>{label("Size (cm³)")}
                      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <input type="number" aria-label={`Rule ${i + 1} size from`} defaultValue={rule.minVolumeCm3 ?? ""} placeholder="any" style={numBox} onBlur={(e) => handleUpdateRule(rule.id, { minVolumeCm3: e.target.value === "" ? null : Number(e.target.value) })} />
                        <span style={{ color: C.muted }}>to</span>
                        <input type="number" aria-label={`Rule ${i + 1} size to`} defaultValue={rule.maxVolumeCm3 ?? ""} placeholder="any" style={numBox} onBlur={(e) => handleUpdateRule(rule.id, { maxVolumeCm3: e.target.value === "" ? null : Number(e.target.value) })} />
                      </span>
                    </div>
                    <div>{label("Delivery days")}
                      <input type="number" aria-label={`Rule ${i + 1} days`} defaultValue={rule.deliveryDays} style={{ ...numBox, fontWeight: 800 }} onBlur={(e) => { const v = Number(e.target.value); if (v > 0) handleUpdateRule(rule.id, { deliveryDays: v }); }} />
                    </div>
                    <div>{label("Default price (¥ per kg)")}
                      <input type="number" min={0} step="0.5" aria-label={`Rule ${i + 1} price`} defaultValue={rule.priceCnyPerKg ?? ""} placeholder="general" title="RMB per chargeable kg for all countries; empty = the general price (How it works, step 4)" style={{ ...numBox, fontWeight: 800 }}
                        onBlur={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); if (v !== (rule.priceCnyPerKg ?? null) && (v === null || v > 0)) handleUpdateRule(rule.id, { priceCnyPerKg: v }); }} />
                    </div>
                  </div>
                  <div style={{ padding: "6px 14px 14px" }}>
                    {label(`Countries with their own price and days (${(rule.countryPrices || []).length})`)}
                    <CountryPricesCell rule={rule} countries={countries} onSave={(list) => handleUpdateRule(rule.id, { countryPrices: list })} />
                  </div>
                </div>
              );
            })}
          </div>
          <button onClick={handleAddRule} style={{ ...body, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", marginTop: 14, height: 52, borderRadius: 14, border: `2px dashed ${C.signal}`, background: C.goldTint, color: C.ink, fontSize: 14, fontWeight: 800, cursor: "pointer" }}>
            <Plus size={16} /> Add rule
          </button>
        </div>
      )}
    </div>
  );
}

const ALLOWED_POSITIONS = ['Front', 'Rear', 'Left', 'Right', 'Front-Left', 'Front-Right', 'Rear-Left', 'Rear-Right', 'Universal'];

// Real admin "All Products" feature -- confirmed with the person
// through direct design discussion before building: edit any real
// live product's data except price (that stays exclusively the real
// supplier's own to set, shown here read-only). A new, separate
// page, not folded into Moderation (which is specifically for
// pending products awaiting a first real review, not already-live
// ones).
// Products > All products | Live products | Hidden products | Product requirements: one page, the tab (from the shell) says which.
const PRODUCT_VIEWS = {
  all: ["All products", "Every product on the marketplace: live, hidden and waiting for review. Search it, open it to edit, hide or delete it"],
  live: ["Live products", "The products buyers can see and buy now"],
  hidden: ["Hidden products", "Products the admin hid or rejected: buyers cannot see them. Send them back to review, or delete them"],
  requirements: ["Product requirements", "What every product must have before a supplier can send it"],
};
function AllProductsPage({ onSessionExpired, view = "all" }) {
  const [selectedId, setSelectedId] = useState(null);
  const [title, subtitle] = PRODUCT_VIEWS[view] || PRODUCT_VIEWS.all;
  if (selectedId) return <ProductEditPage productId={selectedId} onBack={() => setSelectedId(null)} onSessionExpired={onSessionExpired} />;
  return (
    <div>
      <TopBar title={title} subtitle={subtitle} />
      {view === "requirements"
        ? <div style={{ padding: 24 }}><ProductRequirementsSettings onSessionExpired={onSessionExpired} /></div>
        : <ProductListPage view={view} onSelect={setSelectedId} onSessionExpired={onSessionExpired} />}
    </div>
  );
}

// Confirmed with the person: a new settings container at the top of
// this page, letting an admin configure how many photos a supplier
// must submit, whether photos/video are mandatory at all, and the
// max real video duration -- rather than these being fixed constants
// only a code change could adjust.
function ProductRequirementsSettings({ onSessionExpired }) {
  const [minPhotos, setMinPhotos] = useState("");
  const [photosRequired, setPhotosRequired] = useState(true);
  const [videoRequired, setVideoRequired] = useState(true);
  const [maxVideoDuration, setMaxVideoDuration] = useState("");
  // The minimum product name length by language (all characters count): English, Chinese, Arabic.
  const [nameMinEn, setNameMinEn] = useState("");
  const [nameMinZh, setNameMinZh] = useState("");
  const [nameMinAr, setNameMinAr] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchProductRequirements()
      .then((r) => {
        setMinPhotos(String(r.minPhotos));
        setPhotosRequired(r.photosRequired);
        setVideoRequired(r.videoRequired);
        setMaxVideoDuration(String(r.maxVideoDurationSeconds));
        setNameMinEn(String(r.nameMinEn ?? 15));
        setNameMinZh(String(r.nameMinZh ?? 5));
        setNameMinAr(String(r.nameMinAr ?? 15));
        setIsLoading(false);
      })
      .catch((e) => { setError(e.message); setIsLoading(false); });
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    setError(null);
    setSaveSuccess(false);
    try {
      const updated = await updateProductRequirements(getStoredToken(), {
        minPhotos: parseInt(minPhotos, 10),
        photosRequired,
        videoRequired,
        maxVideoDurationSeconds: parseInt(maxVideoDuration, 10),
        nameMinEn: parseInt(nameMinEn, 10),
        nameMinZh: parseInt(nameMinZh, 10),
        nameMinAr: parseInt(nameMinAr, 10),
      });
      setMinPhotos(String(updated.minPhotos));
      setPhotosRequired(updated.photosRequired);
      setVideoRequired(updated.videoRequired);
      setMaxVideoDuration(String(updated.maxVideoDurationSeconds));
      setNameMinEn(String(updated.nameMinEn ?? 15));
      setNameMinZh(String(updated.nameMinZh ?? 5));
      setNameMinAr(String(updated.nameMinAr ?? 15));
      setSaveSuccess(true);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const numberInputStyle = { ...body, fontSize: 13, border: `1px solid ${C.line}`, borderRadius: 6, padding: "6px 10px", width: 70 };

  // patch-product-cards: the same settings, one card per topic (Photos, Video, Name length), one Save for all
  const reqCard = (icon, title, sub, rows) => (
    <div style={{ ...cardStyle, overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 14px 10px" }}>
        <span style={{ width: 40, height: 40, borderRadius: 11, background: C.goldTint, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{icon}</span>
        <span><span style={{ ...disp, display: "block", fontSize: 15, fontWeight: 800, color: C.ink }}>{title}</span><span style={{ ...body, display: "block", fontSize: 11.5, color: C.muted }}>{sub}</span></span>
      </div>
      {rows.map(([label, control]) => (
        <label key={label} style={{ ...body, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 14px", borderTop: `1px dashed ${C.line}`, fontSize: 12.5, color: C.ink, cursor: "pointer" }}>{label}{control}</label>
      ))}
    </div>
  );
  const box = (checked, onChange, aria) => <input type="checkbox" aria-label={aria} checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width: 18, height: 18, accentColor: C.gauge, cursor: "pointer" }} />;
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <div>
          <div style={{ ...disp, fontSize: 18, fontWeight: 800, color: C.ink }}>Product requirements</div>
          <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 2 }}>What a supplier's product must have before it can be sent for review</div>
        </div>
        <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 10 }}>
          {saveSuccess && <span style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.gaugeInk }}>Saved.</span>}
          <button onClick={handleSave} disabled={isSaving || isLoading}
            style={{ ...body, height: 38, padding: "0 18px", fontSize: 13, fontWeight: 800, color: C.onSignal, background: isSaving || isLoading ? "#D1D5DB" : C.signal, border: `1px solid ${isSaving || isLoading ? "#D1D5DB" : C.signalDark}`, borderRadius: 10, cursor: isSaving || isLoading ? "default" : "pointer" }}>
            {isSaving ? "Saving…" : "Save"}
          </button>
        </span>
      </div>
      {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px", marginBottom: 12 }}>{error}</div>}
      {isLoading ? (
        <div style={{ ...body, fontSize: 13, color: C.muted }}>Loading…</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 14 }}>
          {reqCard(<ImagePlus size={19} color={C.amberInk} />, "Photos", "What the supplier must upload", [
            ["Photos mandatory", box(photosRequired, setPhotosRequired, "Photos mandatory")],
            ["Photos required (at least · suppliers can add up to 4)"      /* // patch-photos-up-to-4 */, <input type="number" min="1" aria-label="Photos required" style={numberInputStyle} value={minPhotos} onChange={(e) => setMinPhotos(e.target.value)} />],
          ])}
          {reqCard(<Send size={18} color={C.amberInk} />, "Video", "A short video of the real part", [
            ["Video mandatory", box(videoRequired, setVideoRequired, "Video mandatory")],
            ["Max video length (seconds)", <input type="number" min="1" aria-label="Max video length (seconds)" style={numberInputStyle} value={maxVideoDuration} onChange={(e) => setMaxVideoDuration(e.target.value)} />],
          ])}
          <div data-testid="name-minimums" style={{ display: "contents" }}>
            {reqCard(<Tag size={18} color={C.amberInk} />, "Name length", "The shortest product name allowed (characters)", [
              ["English", <input type="number" min="1" max="100" aria-label="Minimum name length in English" style={numberInputStyle} value={nameMinEn} onChange={(e) => setNameMinEn(e.target.value)} />],
              ["Chinese", <input type="number" min="1" max="100" aria-label="Minimum name length in Chinese" style={numberInputStyle} value={nameMinZh} onChange={(e) => setNameMinZh(e.target.value)} />],
              ["Arabic", <input type="number" min="1" max="100" aria-label="Minimum name length in Arabic" style={numberInputStyle} value={nameMinAr} onChange={(e) => setNameMinAr(e.target.value)} />],
            ])}
          </div>
        </div>
      )}
    </div>
  );
}

function ProductListPage({ onSelect, onSessionExpired, view = "live" }) {      // view: all | live | hidden (the Products tab)
  const [data, setData] = useState(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [errorMessage, setErrorMessage] = useState(null);

  const [suppliers, setSuppliers] = useState([]);
  const [brands, setBrands] = useState([]);
  const [supplierId, setSupplierId] = useState("");
  const [brand, setBrand] = useState("");
  const [year, setYear] = useState("");
  const [weightMin, setWeightMin] = useState("");
  const [weightMax, setWeightMax] = useState("");
  const [volumeMin, setVolumeMin] = useState("");
  const [volumeMax, setVolumeMax] = useState("");
  const [sortBy, setSortBy] = useState("name");
  const [sortDir, setSortDir] = useState("asc");
  const [groupBy, setGroupBy] = useState("");
  const selection = useProductSelection();
  const [reviewing, setReviewing] = useState(null);       // the ids being sent back to review (the window is open), or null
  const [deleting, setDeleting] = useState(null);          // the ids being deleted (the window is open), or null

  const [categoryNames, setCategoryNames] = useState({});      // patch-products-navy: the category's name on each card
  useEffect(() => {
    fetchSuppliers(getStoredToken()).then(setSuppliers).catch(() => {}); // non-critical -- filter just stays empty
    fetchBrands().then(setBrands).catch(() => {});
    fetchCategories().then((list) => setCategoryNames(Object.fromEntries((Array.isArray(list) ? list : []).map((c) => [c.id, c.nameEn || c.nameZh || c.id])))).catch(() => {});
  }, []);

  const load = async (overrides = {}) => {
    const params = { search, page, supplierId, brand, year, weightMin, weightMax, volumeMin, volumeMax, sortBy, sortDir, groupBy, status: view === "live" ? undefined : view, ...overrides };
    try {
      const result = await fetchAdminProducts(getStoredToken(), params);
      setData(result);
      setErrorMessage(null);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };
  useEffect(() => { load({ page }); }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  // another Products tab (all / live / hidden): from page 1, nothing chosen
  const firstView = React.useRef(true);
  useEffect(() => { if (firstView.current) { firstView.current = false; return; } selection.clear(); setPage(1); load({ page: 1 }); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real, deliberate: every filter/sort/group control re-runs the
  // real query from page 1 -- staying on page 4 of a real, now-
  // different result set would show a confusing, mismatched slice.
  const applyAndReload = (overrides) => {
    setPage(1);
    load({ page: 1, ...overrides });
  };

  const handleSearch = (e) => {
    e.preventDefault();
    applyAndReload({ search });
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const groupLabels = { supplier: "Supplier", brand: "Brand", year: "Year", weight: "Weight (kg)", volume: "Volume (cm³)" };
  const groupValueFor = (p) => {
    if (groupBy === "supplier") return p.supplierName || "—";
    if (groupBy === "brand") return p.brand || "—";
    if (groupBy === "year") return p.year ?? "—";
    if (groupBy === "weight") return p.weightKg ?? "—";
    if (groupBy === "volume") return p.volumeCm3 != null ? Math.round(p.volumeCm3) : "—";
    return null;
  };

  // patch-products-navy (mockup A): search, filters, sort and group in one navy bar
  const filterInputStyle = { ...body, fontSize: 12.5, height: 32, boxSizing: "border-box", border: "1px solid rgba(255,255,255,0.22)", borderRadius: 8, padding: "0 10px", width: "auto", minWidth: 110, background: "rgba(255,255,255,0.08)", color: "#fff", colorScheme: "dark" };
  const barLabel = { ...body, fontSize: 11.5, fontWeight: 600, color: C.onNavyMuted, whiteSpace: "nowrap" };

  let lastGroupValue = undefined;

  return (
    <div style={{ padding: "12px 20px 20px" }}>
      <div data-testid="products-filter-bar" style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 10, padding: "10px 12px", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, boxShadow: "0 6px 16px rgba(7,32,47,.18)" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <form onSubmit={handleSearch} style={{ display: "flex", gap: 8, flex: "1 1 360px", maxWidth: 520 }}>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="🔎 Search by name, OEM number, or supplier…"
              aria-label="Search products"
              style={{ ...filterInputStyle, flex: 1, width: "auto", minWidth: 0 }}
            />
            <button type="submit" style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.onSignal, background: C.signal, border: "none", borderRadius: 8, padding: "0 18px", height: 32, cursor: "pointer" }}>
              Search
            </button>
          </form>
          <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={barLabel}>Sort</span>
            <select value={sortBy} onChange={(e) => { setSortBy(e.target.value); applyAndReload({ sortBy: e.target.value }); }} style={filterInputStyle}>
            <option value="name">Name</option>
            <option value="supplier">Supplier</option>
            <option value="brand">Brand</option>
            <option value="year">Year</option>
            <option value="weight">Weight</option>
            <option value="volume">Volume</option>
            </select>
            <button onClick={() => { const next = sortDir === "asc" ? "desc" : "asc"; setSortDir(next); applyAndReload({ sortDir: next }); }} style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.22)", borderRadius: 8, padding: "0 9px", height: 32, cursor: "pointer" }} title="Toggle sort direction">
            {sortDir === "asc" ? <ChevronUp size={14} color="#fff" /> : <ChevronDown size={14} color="#fff" />}
            </button>
            <span style={barLabel}>Group</span>
            <select value={groupBy} onChange={(e) => { setGroupBy(e.target.value); applyAndReload({ groupBy: e.target.value }); }} style={filterInputStyle}>
            <option value="">None</option>
            <option value="supplier">Supplier</option>
            <option value="brand">Brand</option>
            <option value="year">Year</option>
            <option value="weight">Weight</option>
            <option value="volume">Volume</option>
            </select>
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <select value={supplierId} onChange={(e) => { setSupplierId(e.target.value); applyAndReload({ supplierId: e.target.value }); }} style={filterInputStyle}>
          <option value="">All suppliers</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={brand} onChange={(e) => { setBrand(e.target.value); applyAndReload({ brand: e.target.value }); }} style={filterInputStyle}>
          <option value="">All brands</option>
          {brands.map((b) => <option key={b.id} value={b.name}>{b.name}</option>)}
          </select>
          <input type="number" placeholder="Year" value={year} onChange={(e) => { setYear(e.target.value); applyAndReload({ year: e.target.value }); }} style={{ ...filterInputStyle, width: 74, minWidth: 0 }} />
          <span style={barLabel}>Weight</span>
          <input type="number" placeholder="min" value={weightMin} onChange={(e) => { setWeightMin(e.target.value); applyAndReload({ weightMin: e.target.value }); }} style={{ ...filterInputStyle, width: 66, minWidth: 0 }} />
          <input type="number" placeholder="max" value={weightMax} onChange={(e) => { setWeightMax(e.target.value); applyAndReload({ weightMax: e.target.value }); }} style={{ ...filterInputStyle, width: 66, minWidth: 0 }} />
          <span style={barLabel}>Volume</span>
          <input type="number" placeholder="min" value={volumeMin} onChange={(e) => { setVolumeMin(e.target.value); applyAndReload({ volumeMin: e.target.value }); }} style={{ ...filterInputStyle, width: 66, minWidth: 0 }} />
          <input type="number" placeholder="max" value={volumeMax} onChange={(e) => { setVolumeMax(e.target.value); applyAndReload({ volumeMax: e.target.value }); }} style={{ ...filterInputStyle, width: 66, minWidth: 0 }} />
        </div>
      </div>

      {errorMessage && (
        <div style={{ ...body, fontSize: 12.5, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 16 }}>{errorMessage}</div>
      )}

      <ProductSelectionBar count={selection.picked.size} onDelete={() => setDeleting([...selection.picked])} onClear={selection.clear} onReview={view === "hidden" ? () => setReviewing([...selection.picked]) : undefined} />
      {reviewing && <ProductReviewDialog ids={reviewing} onClose={() => setReviewing(null)} onChanged={() => { selection.clear(); load(); }} onSessionExpired={onSessionExpired} />}
      {deleting && <ProductDeleteDialog ids={deleting} onClose={() => setDeleting(null)} onChanged={() => { selection.clear(); load(); }} onSessionExpired={onSessionExpired} />}
      {/* patch-product-cards: the products as cards (photo, name, category / part, supplier; the buyer price, the stock, the supplier's price) */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "4px 0 12px" }}>
        <div>
          <div style={{ ...disp, fontSize: 18, fontWeight: 800, color: C.ink }}>{data ? `Products (${data.total})` : "Products"}</div>
          <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 2 }}>Click a card to open and edit it · tick cards to act on several{data && data.buyerCountry ? ` · buyer price: what a buyer in ${data.buyerCountry} pays now, before a discount` : ""} · ⋯ for review or delete</div>
        </div>
        <label style={{ ...body, marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, fontWeight: 700, color: C.ink, cursor: "pointer", whiteSpace: "nowrap" }}>
          <SelectAllBox ids={(data?.products || []).map((x) => x.id)} picked={selection.picked} onToggleAll={selection.toggleAll} /> Select all on this page
        </label>
      </div>
      <div data-testid="product-grid" style={navyProductGrid}>
        {(data?.products || []).map((p) => {
          const groupValue = groupBy ? groupValueFor(p) : null;
          const showGroupHeader = groupBy && groupValue !== lastGroupValue;
          if (showGroupHeader) lastGroupValue = groupValue;
          return (
            <React.Fragment key={p.id}>
              {showGroupHeader && (
                <div style={{ ...body, gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 10, fontSize: 11.5, fontWeight: 800, color: C.muted, textTransform: "uppercase", letterSpacing: "0.06em", marginTop: 4 }}>
                  {groupLabels[groupBy]}: {groupValue}<span style={{ flex: 1, height: 1, background: C.line }} />
                </div>
              )}
              <NavyProductCard p={p} apiBase={API_BASE_URL} showStatus={view === "all"} catName={categoryNames[p.category]} picked={selection.picked.has(p.id)}
                onToggle={() => selection.toggle(p.id)} onOpen={() => onSelect(p.id)}
                onReview={p.status === "inactive" ? () => setReviewing([p.id]) : undefined} onDelete={() => setDeleting([p.id])} />
            </React.Fragment>
          );
        })}
      </div>
      <div>
        {data && data.products.length === 0 && (
          <div style={{ padding: 24, textAlign: "center", border: `1px dashed ${C.lineStrong}`, borderRadius: 12 }}>
            <span style={{ ...body, fontSize: 13, color: C.muted }}>No products match this search.</span>
          </div>
        )}
        {data && totalPages > 1 && (
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 12, padding: 16 }}>
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} style={{ ...body, fontSize: 12.5, background: "none", border: `1px solid ${C.line}`, borderRadius: 6, padding: "4px 10px", cursor: page === 1 ? "default" : "pointer", opacity: page === 1 ? 0.4 : 1 }}>
              Previous
            </button>
            <span style={{ ...body, fontSize: 12.5, color: C.muted }}>Page {page} of {totalPages}</span>
            <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} style={{ ...body, fontSize: 12.5, background: "none", border: `1px solid ${C.line}`, borderRadius: 6, padding: "4px 10px", cursor: page === totalPages ? "default" : "pointer", opacity: page === totalPages ? 0.4 : 1 }}>
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// patch-admin-product-video: the supplier's video on the admin product page. Play it (slowly, in a loop, at 4 moments); its length against the
// maximum, its picture size and file size; Download, Replace (then Save), Remove; four ticks to remind whoever checks it (not saved).
// patch-buyer-video-muted: the tick that decides whether buyers see the video muted (on by default)
const VideoMutedTick = ({ on, onChange, note }) => (
  <label data-testid="video-muted-tick" style={{ ...body, display: "flex", alignItems: "flex-start", gap: 10, border: `1px solid ${on ? "#9BD8BE" : C.line}`, borderRadius: 12, padding: "9px 12px", background: on ? "#E3F4EC" : "#fff", cursor: "pointer", marginTop: 12 }}>
    <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} style={{ width: 18, height: 18, marginTop: 1, accentColor: "#1E9D6B", flex: "none" }} />
    <span><b style={{ display: "block", fontSize: 13.5, color: C.ink }}>🔇 Buyers see it muted</b><span style={{ fontSize: 12, color: C.muted }}>{note}</span></span>
  </label>
);

function AdminVideoBox({ url, onChange, required, maxSeconds, name, panel, sectionTitle, onSessionExpired, buyersMuted = true, onBuyersMuted = null }) {
  const ref = useRef(null);
  const [meta, setMeta] = useState(null);      // { duration, w, h }
  const [bytes, setBytes] = useState(null);
  const [rate, setRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const [ticks, setTicks] = useState({});
  const [up, setUp] = useState(null);      // the upload %, while uploading
  const [err, setErr] = useState(null);
  const [sure, setSure] = useState(false);
  const src = url ? (/^https?:/.test(url) ? url : `${API_BASE_URL}${url}`) : null;
  useEffect(() => {
    setMeta(null); setBytes(null); setSure(false); setTicks({});
    if (!src) return;
    fetch(src, { method: "HEAD" }).then((r) => { const n = Number(r.headers.get("content-length")); if (n > 0) setBytes(n); }).catch(() => {});
  }, [src]);
  useEffect(() => { if (ref.current) ref.current.playbackRate = rate; }, [rate, src]);
  const ext = url ? (url.split(".").pop().split("?")[0] || "mp4").toLowerCase() : "";
  const at = (t) => { const v = ref.current; if (!v) return; v.pause(); v.currentTime = t; };
  const download = async () => {
    setErr(null);
    // patch-video-download-now: a file of Leap's (/uploads/...): the server sends it as a download, so the browser starts saving it at once (its own progress bar)
    if (url && url.startsWith("/uploads/")) {
      const a = document.createElement("a");
      a.href = `${src}${src.includes("?") ? "&" : "?"}download=1&name=${encodeURIComponent(`${name || "product"}-video`)}`;
      a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
      return;
    }
    try {
      const r = await fetch(src);
      if (!r.ok) throw new Error(`Failed to download the video (${r.status})`);
      const o = URL.createObjectURL(await r.blob());
      const a = document.createElement("a"); a.href = o; a.download = `${name || "product"}-video.${ext || "mp4"}`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(o), 1000);
    } catch (e) { setErr(e.message); }
  };
  const upload = (e) => {
    const file = e.target.files && e.target.files[0]; e.target.value = "";
    if (!file) return;
    setErr(null); setUp(0);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE_URL}/uploads/product-video`);
    xhr.setRequestHeader("Authorization", `Bearer ${getStoredToken()}`);
    xhr.upload.onprogress = (ev) => { if (ev.lengthComputable) setUp(Math.min(99, Math.round((ev.loaded * 100) / ev.total))); };
    xhr.onload = () => {
      let d = null; try { d = JSON.parse(xhr.responseText); } catch (x) { d = null; }
      setUp(null);
      if (xhr.status === 401) { if (onSessionExpired) onSessionExpired(); return; }
      if (xhr.status >= 200 && xhr.status < 300 && d && d.url) onChange(d.url); else setErr((d && d.error) || `Upload failed (${xhr.status})`);
    };
    xhr.onerror = () => { setUp(null); setErr("The connection dropped: try again."); };
    const fd = new FormData(); fd.append("video", file); xhr.send(fd);
  };
  const btn = { ...body, height: 30, padding: "0 11px", borderRadius: 8, border: `1px solid ${C.lineStrong || C.line}`, background: "#fff", fontSize: 12, fontWeight: 700, color: C.ink, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5 };
  const pickBtn = (label) => (
    <label style={{ ...btn, background: up !== null ? "#fff" : C.signal, borderColor: up !== null ? (C.lineStrong || C.line) : (C.signalDark || C.signal), color: up !== null ? C.muted : C.onSignal, cursor: up !== null ? "default" : "pointer" }}>
      {up !== null ? `Uploading ${up}%` : label}
      <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={upload} disabled={up !== null} style={{ display: "none" }} />
    </label>
  );
  const fact = (label, value, tone) => (
    <div style={{ background: C.canvas, borderRadius: 10, padding: "8px 10px", minWidth: 0 }}>
      <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted }}>{label}</div>
      <div style={{ ...body, fontSize: 13.5, fontWeight: 800, color: tone || C.ink }}>{value}</div>
    </div>
  );
  const tooLong = meta && meta.duration > maxSeconds + 0.05;
  const CHECKS = ["Shows the real part", "Same part as the photos", "No phone, logo or watermark", "Sharp, not shaky"];
  return (
    <div style={panel} data-testid="admin-video-box">
      {sectionTitle(url ? "Video" : "Video (none)", url ? (
        <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
          <button type="button" onClick={download} style={btn}>⤓ Download</button>
          {pickBtn("↻ Replace")}
          {sure
            ? <><button type="button" data-testid="video-remove-yes" onClick={() => { setSure(false); onChange(null); }} style={{ ...btn, background: C.red, borderColor: C.red, color: "#fff" }}>Remove it</button><button type="button" onClick={() => setSure(false)} style={btn}>Keep</button></>
            : <button type="button" data-testid="video-remove" onClick={() => setSure(true)} style={{ ...btn, color: C.red }}>✕ Remove</button>}
        </span>
      ) : null)}
      {!url ? (
        <div style={{ ...body, fontSize: 13, color: C.muted, textAlign: "center", padding: "26px 12px", border: `1.5px dashed ${C.lineStrong || C.line}`, borderRadius: 12 }}>
          No video.{required && <span style={{ color: C.red, fontWeight: 700 }}> Video is mandatory: ask the supplier, or upload one.</span>}
          <div style={{ marginTop: 10 }}>{pickBtn("+ Upload video")}</div>
        </div>
      ) : (
        <>
          <video ref={ref} key={src} src={src} controls playsInline muted loop={loop} preload="metadata" data-testid="admin-video"      /* patch-admin-video-muted: no sound in the admin portal (the speaker button can turn it on) */
            onLoadedMetadata={(e) => { const v = e.currentTarget; v.muted = true; v.defaultMuted = true; v.playbackRate = rate; setMeta({ duration: v.duration, w: v.videoWidth, h: v.videoHeight }); }}
            style={{ width: "100%", aspectRatio: "16 / 9", background: "#000", borderRadius: 12, display: "block" }} />
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 10, ...body, fontSize: 12, fontWeight: 700, color: C.muted }}>
            Check it slowly:
            {[0.25, 0.5, 1].map((r) => <button key={r} type="button" onClick={() => setRate(r)} style={{ ...btn, height: 26, padding: "0 8px", fontSize: 11, background: rate === r ? C.navy : "#fff", color: rate === r ? "#fff" : C.ink, borderColor: rate === r ? C.navy : (C.lineStrong || C.line) }}>{r}×</button>)}
            <button type="button" onClick={() => setLoop((l) => !l)} style={{ ...btn, height: 26, padding: "0 8px", fontSize: 11, background: loop ? C.navy : "#fff", color: loop ? "#fff" : C.ink, borderColor: loop ? C.navy : (C.lineStrong || C.line) }}>🔁 Loop</button>
            {meta && meta.duration > 0 && <span style={{ marginLeft: "auto", display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
              {[0, 1 / 3, 2 / 3, 1].map((f) => { const t = Math.max(0, Math.min(meta.duration - 0.05, meta.duration * f)); return <button key={f} type="button" onClick={() => at(t)} title="Jump here" style={{ ...btn, height: 26, padding: "0 8px", fontSize: 11 }}>{t.toFixed(1)} s</button>; })}
            </span>}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8, marginTop: 12 }}>
            {fact("Length", meta ? `${meta.duration.toFixed(1)} s ${tooLong ? "⚠" : "✓"}` : "…", meta ? (tooLong ? (C.amberInk || C.amber) : (C.gaugeInk || C.gauge)) : null)}
            {fact("Max allowed", `${maxSeconds} s`)}
            {fact("Picture", meta && meta.w ? `${meta.w}×${meta.h}` : "…")}
            {fact("File", `${bytes ? `${(bytes / 1048576).toFixed(1)} MB · ` : ""}${ext}`)}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
            <span style={{ ...body, fontSize: 12, fontWeight: 700, color: C.muted }}>Leap's check:</span>
            {CHECKS.map((c) => <button key={c} type="button" onClick={() => setTicks((t) => ({ ...t, [c]: !t[c] }))} style={{ ...body, fontSize: 11.5, fontWeight: 700, borderRadius: 999, padding: "3px 10px", cursor: "pointer", border: `1px solid ${ticks[c] ? "#9BD8BE" : C.line}`, background: ticks[c] ? (C.gaugeBg || "#E3F4EC") : "#fff", color: ticks[c] ? (C.gaugeInk || C.gauge) : C.ink }}>{ticks[c] ? "✓ " : ""}{c}</button>)}
          </div>
          <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 8 }}>The ticks are a reminder for the person checking; they are not saved. After Replace or Remove, press Save.</div>
          {onBuyersMuted && <VideoMutedTick on={buyersMuted} onChange={onBuyersMuted} note="On: the buyer's video has no sound. Untick only if the sound helps the buyer. Then press Save." />}      {/* patch-buyer-video-muted */}
        </>
      )}
      {err && <div role="alert" style={{ ...body, fontSize: 12, fontWeight: 700, color: C.red, marginTop: 8 }}>{err}</div>}
    </div>
  );
}

function ProductEditPage({ productId, onBack, onSessionExpired }) {
  const [product, setProduct] = useState(null);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Editable field state
  const [nameEn, setNameEn] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [category, setCategory] = useState("");
  const [part, setPart] = useState("");
  const [oemNumber, setOemNumber] = useState("");
  // The minimum name lengths set in All Products > Product requirements (English, Arabic): the reviewed names follow them.
  const [nameMins, setNameMins] = useState({ en: 15, ar: 15 });
  useEffect(() => {
    fetchProductRequirements().then((r) => { setNameMins({ en: r.nameMinEn ?? 15, ar: r.nameMinAr ?? 15 }); setVideoReq({ required: r.videoRequired !== false, max: Number(r.maxVideoDurationSeconds) || 8 }); setPhotoMax(Math.max(4, Number(r.maxPhotos) || 0, Number(r.minPhotos) || 0)); }).catch(() => {});      // patch-admin-product-video: + the video rules      // '''+M+''': + the most photos
  }, []);
  const [stockQuantity, setStockQuantity] = useState("");
  const [lowStockThreshold, setLowStockThreshold] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [lengthCm, setLengthCm] = useState("");
  const [widthCm, setWidthCm] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [images, setImages] = useState([]);
  const [videoUrl, setVideoUrl] = useState(null);      // patch-admin-product-video
  const [videoMuted, setVideoMuted] = useState(true);      // patch-buyer-video-muted
  const [videoReq, setVideoReq] = useState({ required: true, max: 8 });
  const [photoMax, setPhotoMax] = useState(4);      // patch-admin-photo-limit: the same most a supplier may add
  const [fitment, setFitment] = useState([]);

  const [categories, setCategories] = useState([]);
  const [parts, setParts] = useState([]);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  // "Add fitment" cascade
  const [brands, setBrands] = useState([]);
  const [selectedBrandId, setSelectedBrandId] = useState("");
  const [models, setModels] = useState([]);
  const [selectedModelId, setSelectedModelId] = useState("");
  const [generations, setGenerations] = useState([]);
  const [selectedGenerationId, setSelectedGenerationId] = useState("");
  const [selectedYear, setSelectedYear] = useState("");
  // patch-admin-fitment-versions: Add a vehicle = Brand, Model, Year, Version (the website's order; no generation step). The year is "<generationId>:<year>".
  const [yearVersions, setYearVersions] = useState([]);
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [fitmentNote, setFitmentNote] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [detail, cats, brandList] = await Promise.all([
          fetchAdminProductDetail(getStoredToken(), productId),
          fetchCategories(),
          fetchBrands(),
        ]);
        setProduct(detail);
        setNameEn(detail.name || "");
        setNameAr(detail.nameAr || "");
        setDescriptionEn(detail.description || "");
        setDescriptionAr(detail.descriptionAr || "");
        setCategory(detail.category || "");
        setPart(detail.part || "");
        setOemNumber(detail.oemNumber || "");
        setStockQuantity(String(detail.stockQuantity ?? ""));
        setLowStockThreshold(String(detail.lowStockThreshold ?? ""));
        setWeightKg(detail.weightKg != null ? String(detail.weightKg) : "");
        setLengthCm(detail.lengthCm != null ? String(detail.lengthCm) : "");
        setWidthCm(detail.widthCm != null ? String(detail.widthCm) : "");
        setHeightCm(detail.heightCm != null ? String(detail.heightCm) : "");
        setImages(detail.images || []);
        setVideoUrl(detail.videoUrl || null);      // patch-admin-product-video
        setVideoMuted(detail.videoMuted !== false);      // patch-buyer-video-muted
        setFitment(detail.fitment || []);
        setCategories(cats);
        setBrands(brandList);
        if (detail.category) setParts(await fetchPartsForCategory(detail.category));
        setLoadState("ready");
      } catch (err) {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      }
    })();
  }, [productId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCategoryChange = async (newCategory) => {
    setCategory(newCategory);
    setPart("");
    setParts(newCategory ? await fetchPartsForCategory(newCategory) : []);
  };

  // patch-admin-fitment-versions: Brand, Model, Year, Version -- the same order as the website's car picker.
  const yearVersionTicket = useRef(0);
  const resetYearAndVersion = () => { yearVersionTicket.current += 1; setSelectedGenerationId(""); setSelectedYear(""); setYearVersions([]); setSelectedVersionId(""); };
  const handleBrandChange = async (brandId) => {
    setSelectedBrandId(brandId); setFitmentNote(null);
    setSelectedModelId(""); setModels([]); setGenerations([]); resetYearAndVersion();
    if (brandId) setModels(await fetchModelsForBrand(brandId));
  };
  const handleModelChange = async (modelId) => {
    setSelectedModelId(modelId); setFitmentNote(null);
    setGenerations([]); resetYearAndVersion();
    if (modelId) setGenerations(await fetchGenerationsForModel(modelId));
  };
  // One entry per year, newest first; a year two generations cover is offered once, for the first one that covers it (as on the website).
  const yearChoices = (() => {
    const seen = new Map();
    for (const g of generations) {
      const end = g.yearEnd ?? new Date().getFullYear();
      for (let y = end; y >= g.yearStart; y--) if (!seen.has(y)) seen.set(y, g.id);
    }
    return [...seen.entries()].sort((a, b) => b[0] - a[0]);
  })();
  const handleYearChange = async (value) => {
    resetYearAndVersion(); setFitmentNote(null);
    if (!value) return;
    const [generationId, year] = value.split(":");
    setSelectedGenerationId(generationId); setSelectedYear(year);
    const ticket = yearVersionTicket.current;
    try {
      const list = await fetchVersionsForGeneration(generationId);
      if (ticket === yearVersionTicket.current) setYearVersions(Array.isArray(list) ? list : []);
    } catch { /* no versions shown: the car is added for every version */ }
  };
  const versionText = (v) => [v.name, v.engine].filter(Boolean).join(" · ");

  // Adding the same car (brand, model, year) again does not make a second row: a version is added to its list, or "All versions" widens it.
  const handleAddFitment = () => {
    if (!selectedGenerationId || !selectedYear) return;
    const brand = brands.find((b) => b.id === selectedBrandId);
    const model = models.find((m) => m.id === selectedModelId);
    const year = Number(selectedYear);
    const version = yearVersions.find((v) => v.id === selectedVersionId) || null;
    const label = `${brand?.name} ${model?.name} · ${year}`;
    const at = fitment.findIndex((f) => f.generationId === selectedGenerationId && Number(f.year) === year && !f.engineId && !f.transmissionId);
    if (at >= 0) {
      const cur = fitment[at];
      const curIds = cur.versionIds || [];
      if (!version) {
        if (curIds.length === 0) { setFitmentNote(`${label} is already in the list for every version.`); return; }
        setFitment(fitment.map((f, i) => (i === at ? { ...f, versionIds: [], versions: [] } : f)));
      } else {
        if (curIds.length === 0) { setFitmentNote(`${label} is already in the list for every version, ${version.name} included.`); return; }
        if (curIds.includes(version.id)) { setFitmentNote(`${label} · ${version.name} is already in the list.`); return; }
        setFitment(fitment.map((f, i) => (i === at ? { ...f, versionIds: [...curIds, version.id], versions: [...(f.versions || []), { id: version.id, name: version.name, engine: version.engine }] } : f)));
      }
    } else {
      setFitment([...fitment, {
        generationId: selectedGenerationId, year, brandName: brand?.name, modelName: model?.name, label,
        versionIds: version ? [version.id] : [], versions: version ? [{ id: version.id, name: version.name, engine: version.engine }] : [],
      }]);
    }
    setFitmentNote(null);
    setSelectedVersionId("");      // brand, model and year stay chosen, so another version of the same car is one more click
  };

  // A car narrowed to some versions loses one version; the last one removed removes the car (no versions left would mean "every version").
  const handleRemoveFitmentVersion = (index, versionId) => {
    const f = fitment[index];
    const ids = (f.versionIds || []).filter((id) => id !== versionId);
    if (ids.length === 0) return setFitment(fitment.filter((_, i) => i !== index));
    setFitment(fitment.map((x, i) => (i === index ? { ...x, versionIds: ids, versions: (x.versions || []).filter((v) => v.id !== versionId) } : x)));
  };

  const handleRemoveFitment = (index) => setFitment(fitment.filter((_, i) => i !== index));

  const handleUploadPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = "";      // patch-admin-photo-limit: the same file can be picked again after removing it
    if (!file) return;
    if (images.length >= photoMax) { setErrorMessage(`At most ${photoMax} photos per product. Remove one first, or use Replace on a photo.`); return; }
    setIsUploadingPhoto(true);
    setErrorMessage(null);
    try {
      const result = await uploadImage(getStoredToken(), file);
      setImages([...images, result.url]);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsUploadingPhoto(false);
    }
  };
  const handleRemovePhoto = (index) => setImages(images.filter((_, i) => i !== index));

  // Real, confirmed with the person: replaces one specific existing
  // photo in place (same index, keeping its position in the real
  // order), rather than only supporting remove-then-add-at-the-end.
  const handleReplacePhoto = async (index, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingPhoto(true);
    setErrorMessage(null);
    try {
      const result = await uploadImage(getStoredToken(), file);
      setImages(images.map((url, i) => (i === index ? result.url : url)));
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // Real, confirmed with the person: uses fetch+blob rather than
  // relying on the HTML <a download> attribute alone -- that
  // attribute is often silently ignored by real browsers for cross-
  // origin resources (this admin portal and the backend run on
  // different real origins), so this works reliably regardless.
  const handleDownloadPhoto = async (url, index) => {
    setErrorMessage(null);
    try {
      const fullUrl = url.startsWith("http") ? url : `${API_BASE_URL}${url}`;
      const response = await fetch(fullUrl);
      if (!response.ok) throw new Error(`Failed to download photo (${response.status})`);
      const blob = await response.blob();
      const extension = url.split(".").pop().split("?")[0] || "jpg";
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `${nameEn || "product"}-photo-${index + 1}.${extension}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setErrorMessage(err.message);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setErrorMessage(null);
    setSaveSuccess(false);
    try {
      // Real, deliberate: only send these 4 real, length-validated
      // fields when they genuinely differ from the real original
      // loaded value. Description was previously optional -- many
      // real, already-live products likely have none at all -- so
      // always sending it unconditionally would have blocked saving
      // ANY unrelated change (e.g. just updating stock) on those real
      // products with a validation error on a field the admin never
      // touched. undefined here correctly means "not being changed,"
      // matching the backend's own already-established convention.
      const payload = {
        category, part, oemNumber: oemNumber || null,      // position: not edited any more (kept as it is)
        stockQuantity: stockQuantity === "" ? undefined : Number(stockQuantity),
        lowStockThreshold: lowStockThreshold === "" ? undefined : Number(lowStockThreshold),
        weightKg: weightKg === "" ? null : Number(weightKg),
        lengthCm: lengthCm === "" ? null : Number(lengthCm),
        widthCm: widthCm === "" ? null : Number(widthCm),
        heightCm: heightCm === "" ? null : Number(heightCm),
        images,
        videoUrl: videoUrl || "",      // patch-admin-product-video: "" = no video
        videoMuted,      // patch-buyer-video-muted
        fitment: fitment.map((f) => ({ generationId: f.generationId, year: f.year, engineId: f.engineId, transmissionId: f.transmissionId, versionIds: f.versionIds || [] })),      // [] = every version
      };
      if (nameEn !== (product.name || "")) payload.nameEn = nameEn;
      if (nameAr !== (product.nameAr || "")) payload.nameAr = nameAr;
      if (descriptionEn !== (product.description || "")) payload.descriptionEn = descriptionEn;
      if (descriptionAr !== (product.descriptionAr || "")) payload.descriptionAr = descriptionAr;
      await updateAdminProduct(getStoredToken(), productId, payload);
      setSaveSuccess(true);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const inputStyle = { ...body, fontSize: 13, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 12px", width: "100%", boxSizing: "border-box" };
  const labelStyle = { ...body, fontSize: 11.5, fontWeight: 700, color: C.muted, display: "block", marginBottom: 4 };

  // patch-admin-product-redesign: the save bar appears only when something changed since the product was loaded (or last saved);
  // the gallery shows one big photo and the others as thumbnails.
  const editSnapshot = JSON.stringify({ nameEn, nameAr, descriptionEn, descriptionAr, category, part, oemNumber, stockQuantity, lowStockThreshold, weightKg, lengthCm, widthCm, heightCm, images, videoUrl, videoMuted, fitment });
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  // patch-admin-photo-menu: the "..." menu of one photo (its index), or null
  const [photoMenu, setPhotoMenu] = useState(null);
  useEffect(() => {
    if (photoMenu === null) return undefined;
    const onDown = (e) => { if (!(e.target.closest && e.target.closest("[data-photo-menu]"))) setPhotoMenu(null); };
    const onKey = (e) => { if (e.key === "Escape") setPhotoMenu(null); };
    document.addEventListener("mousedown", onDown); document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [photoMenu]);
  useEffect(() => { if (loadState === "ready" && savedSnapshot === null) setSavedSnapshot(editSnapshot); }, [loadState]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (saveSuccess) setSavedSnapshot(editSnapshot); }, [saveSuccess]); // eslint-disable-line react-hooks/exhaustive-deps
  const isDirty = savedSnapshot !== null && editSnapshot !== savedSnapshot;
  const DESC_MIN = 100; const DESC_MAX = 150;      // patch-admin-description-bar: the same limits as the API (productValidation.js)

  if (loadState === "loading") return <div style={{ padding: 24 }}><span style={{ ...body, color: C.muted }}>Loading…</span></div>;
  if (loadState === "error" || !product) return (
    <div style={{ padding: 24 }}>
      <button onClick={onBack} style={{ ...body, fontSize: 12.5, color: C.muted, background: "none", border: "none", cursor: "pointer", marginBottom: 16 }}>← Back</button>
      <div style={{ ...body, color: C.red }}>{errorMessage || "Couldn't load this product."}</div>
    </div>
  );

  // patch-admin-product-redesign: a navy band (photo, name, OEM, supplier, status, price, stock), then two columns -- the photos, the names and
  // descriptions and the vehicle fitment; beside them the classification, the stock and the shipping size -- and a save bar that appears on change.
  const imgSrc = (url) => (url.startsWith("http") ? url : `${API_BASE_URL}${url}`);
  const shownPhoto = images.length ? Math.min(photoIndex, images.length - 1) : -1;
  const statusMeta = product.status === "active" ? { label: "Live", color: C.gauge, bg: C.gaugeBg }
    : product.status === "inactive" ? { label: "Hidden", color: C.muted, bg: "#EEEFF1" }
    : { label: "Waiting for review", color: C.amber, bg: C.amberBg };
  const categoryName = (categories.find((c) => c.id === category) || {}).nameEn || category || "—";
  const stockNum = stockQuantity === "" ? null : Number(stockQuantity);
  const lowAt = lowStockThreshold === "" ? null : Number(lowStockThreshold);
  const stockState = stockNum === null ? null : stockNum <= 0 ? "out" : lowAt !== null && stockNum <= lowAt ? "low" : "ok";
  const dims = [lengthCm, widthCm, heightCm].map((v) => (v === "" ? null : Number(v)));
  const volumeL = dims.every((v) => v !== null && Number.isFinite(v)) ? (dims[0] * dims[1] * dims[2]) / 1000 : null;
  const volWeight = volumeL !== null ? (volumeL * 1000) / 5000 : null;
  const eff = product.effectiveShipping || {};
  const usesPartSize = eff.source && eff.source !== "product";
  // patch-admin-product-weight: the fee weight = the greater of the actual weight and L x W x H / divisor (the divisor is the Delivery Rules setting).
  // While all four boxes are empty the product uses its part's numbers (as the API does); a half-filled set is shown as missing until it is complete.
  const divisor = Number(product.volumetricDivisor) || 5000;
  const numOrNull = (v) => (v === "" || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
  const ownVals = [weightKg, lengthCm, widthCm, heightCm].map(numOrNull);
  const hasOwnAny = [weightKg, lengthCm, widthCm, heightCm].some((v) => v !== "");
  const ownComplete = ownVals.every((v) => v !== null && v > 0);
  const ownPartial = hasOwnAny && !ownComplete;
  const partVals = eff.source === "part" ? [eff.weightKg, eff.lengthCm, eff.widthCm, eff.heightCm].map(numOrNull) : [null, null, null, null];
  const feeSource = ownComplete ? "product" : !hasOwnAny && partVals.every((v) => v !== null) ? "part" : "missing";
  const [feeActual, feeL, feeW, feeH] = feeSource === "product" ? ownVals : feeSource === "part" ? partVals : [null, null, null, null];
  const feeSize = feeL === null ? null : (feeL * feeW * feeH) / divisor;
  // patch-admin-volume-cm3: the package volume (L x W x H) in cm3 -- the number the Delivery rules "Size (cm3)" ranges are checked against
  const feeVolume = feeL === null ? null : Math.round(feeL * feeW * feeH);
  const fmtCm3 = (n) => `${Number(n).toLocaleString("en-US")} cm³`;
  const feeKg = feeActual === null || feeSize === null ? null : Math.max(feeActual, feeSize);
  const feeUsed = feeKg === null ? null : feeSize > feeActual ? "size" : "actual";
  const fmtKg = (n) => (Math.round(n * 100) / 100).toFixed(2);
  const fmtNum = (n) => String(Math.round(n * 10) / 10);
  const fitmentGroups = fitment.reduce((acc, f, i) => {
    const key = f.brandName && f.modelName ? `${f.brandName} ${f.modelName}` : f.label.replace(/ \(.*\)/, "").replace(/ · \d{4}$/, "");      // patch-admin-fitment-versions
    (acc[key] = acc[key] || []).push({ ...f, index: i });
    return acc;
  }, {});
  const pill = (label, color, bg) => (
    <span style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 800, color, background: bg, borderRadius: 999, padding: "3px 10px" }}>
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: color }} />{label}
    </span>
  );
  const field = (label, control, help = null) => (
    <div>
      <label style={labelStyle}>{label}</label>
      {control}
      {help}
    </div>
  );
  const sectionTitle = (text, extra = null) => (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
      <span style={{ width: 4, height: 18, borderRadius: 2, background: C.signal }} />
      <span style={{ ...disp, fontSize: 15.5, fontWeight: 800, color: C.ink, letterSpacing: "-0.01em" }}>{text}</span>
      {extra && <span style={{ marginLeft: "auto" }}>{extra}</span>}
    </div>
  );
  const panel = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: SHADOW.card, padding: 18 };
  const photoMenuItem = { ...body, display: "flex", alignItems: "center", gap: 9, width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 7, border: "none", background: "none", fontSize: 13, fontWeight: 700, color: C.ink, cursor: "pointer", textAlign: "left" };      // patch-admin-photo-menu
  const photoButton = (bg) => ({ position: "absolute", border: "none", borderRadius: "50%", width: 22, height: 22, cursor: "pointer", fontSize: 12, lineHeight: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", background: bg, boxShadow: "0 1px 3px rgba(0,0,0,0.25)" });

  return (
    <div style={{ minHeight: "100%", background: C.canvas }}>
      {/* ---------------- the band ---------------- */}
      <div data-leap-header="" style={{ background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)`, padding: "18px 28px 22px" }}>
        <button onClick={onBack} style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.onNavyMuted, background: "none", border: "none", cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <ChevronLeft size={15} /> Back to Products
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 14, flexWrap: "wrap" }}>
          <div style={{ width: 76, height: 76, borderRadius: 14, overflow: "hidden", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.18)", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
            {images[0] ? <img src={imgSrc(images[0])} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <Package size={26} color={C.onNavyMuted} />}
          </div>
          <div style={{ flex: "1 1 360px", minWidth: 0 }}>
            <div style={{ ...disp, fontSize: 22, fontWeight: 800, color: "#fff", letterSpacing: "-0.02em", lineHeight: 1.25 }}>{nameEn || product.name || "Untitled product"}</div>
            {nameAr && <div dir="rtl" style={{ ...body, fontSize: 13.5, color: C.onNavyMuted, marginTop: 3, textAlign: "left" }}>{nameAr}</div>}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              {pill(statusMeta.label, statusMeta.color, statusMeta.bg)}
              {oemNumber && <span style={{ ...mono, fontSize: 12, fontWeight: 700, color: "#fff", border: "1px solid rgba(255,255,255,0.35)", borderRadius: 6, padding: "2px 8px" }}>OEM {oemNumber}</span>}
              <span style={{ ...body, fontSize: 12.5, color: C.onNavyMuted }}>{categoryName}{part ? ` › ${part}` : ""}</span>
              {product.supplierName && <span style={{ ...body, fontSize: 12.5, color: C.onNavyMuted }}>· {product.supplierName}</span>}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "stretch", gap: 10, flexShrink: 0, flexWrap: "wrap" }}>
            <div style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 12, padding: "10px 16px", minWidth: 120 }}>
              <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.onNavyMuted }}>Price</div>
              <div style={{ ...mono, fontSize: 20, fontWeight: 800, color: "#fff", marginTop: 2 }}>{product.price.toFixed(2)} <span style={{ fontSize: 12, color: C.onNavyMuted }}>{product.currencyCode}</span></div>
              <div style={{ ...body, fontSize: 10.5, color: C.onNavyMuted }}>set by the supplier</div>
            </div>
            <div style={{ background: "rgba(255,255,255,0.08)", border: `1px solid ${stockState === "out" || stockState === "low" ? C.red : "rgba(255,255,255,0.16)"}`, borderRadius: 12, padding: "10px 16px", minWidth: 100 }}>
              <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.onNavyMuted }}>Stock</div>
              <div style={{ ...mono, fontSize: 20, fontWeight: 800, color: stockState === "out" || stockState === "low" ? "#FFB4AC" : "#fff", marginTop: 2 }}>{stockQuantity === "" ? "—" : stockQuantity}</div>
              <div style={{ ...body, fontSize: 10.5, color: C.onNavyMuted }}>{stockState === "out" ? "out of stock" : stockState === "low" ? "low stock" : "in stock"}</div>
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              <ProductPageDelete productId={productId} onBack={onBack} onSessionExpired={onSessionExpired} />
            </div>
          </div>
        </div>
      </div>

      {(errorMessage || saveSuccess) && (
        <div style={{ padding: "18px 28px 0" }}>
          {errorMessage && <div role="alert" style={{ ...body, fontSize: 13, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "10px 14px" }}>{errorMessage}</div>}
          {saveSuccess && !errorMessage && <div role="status" style={{ ...body, fontSize: 13, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 10, padding: "10px 14px" }}>Saved.</div>}
        </div>
      )}

      <div style={{ padding: "18px 28px 28px", display: "grid", gridTemplateColumns: "minmax(0, 1.55fr) minmax(300px, 1fr)", gap: 18, alignItems: "start" }}>
        {/* ---------------- left: photos, names, fitment ---------------- */}
        <div style={{ display: "flex", flexDirection: "column", gap: 18, minWidth: 0 }}>
          <div style={panel}>
            {sectionTitle(`Photos (${images.length} of ${photoMax})`,      // patch-admin-photo-limit
              images.length >= photoMax ? (
                <span style={{ ...body, fontSize: 12, fontWeight: 700, color: images.length > photoMax ? C.red : C.muted }}>
                  {images.length > photoMax ? `${images.length - photoMax} over the limit · remove ${images.length - photoMax === 1 ? "one" : "some"}` : "Full · replace or remove a photo"}
                </span>
              ) : (
              <label style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.onSignal, background: C.signal, border: `1px solid ${C.signalDark}`, borderRadius: 8, padding: "6px 12px", cursor: isUploadingPhoto ? "default" : "pointer" }}>
                {isUploadingPhoto ? "Uploading…" : "+ Add photo"}
                <input type="file" accept="image/*" onChange={handleUploadPhoto} disabled={isUploadingPhoto} style={{ display: "none" }} />
              </label>))}
            {images.length === 0 ? (
              <div style={{ ...body, fontSize: 13, color: C.muted, textAlign: "center", padding: "36px 12px", border: `1px dashed ${C.lineStrong}`, borderRadius: 12 }}>No photos yet. Add the first one.</div>
            ) : (
              <>
                <div style={{ position: "relative", borderRadius: 12, overflow: "hidden", background: C.canvas, border: `1px solid ${C.line}`, aspectRatio: "16 / 10" }}>
                  <img src={imgSrc(images[shownPhoto])} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
                  <span style={{ ...body, position: "absolute", left: 10, top: 10, fontSize: 11, fontWeight: 800, color: "#fff", background: "rgba(7,32,47,0.7)", borderRadius: 999, padding: "3px 9px" }}>{shownPhoto + 1} / {images.length}{shownPhoto === 0 ? " · main photo" : ""}</span>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 14 }}>
                  {images.map((url, i) => (
                    <div key={i} style={{ position: "relative", width: 84, height: 84 }}>
                      <button type="button" onClick={() => setPhotoIndex(i)} aria-label={`Show photo ${i + 1}`} style={{ padding: 0, width: "100%", height: "100%", borderRadius: 10, overflow: "hidden", border: `2px solid ${i === shownPhoto ? C.signal : C.line}`, cursor: "pointer", background: C.canvas }}>
                        <img src={imgSrc(url)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                      </button>
                      {/* patch-admin-photo-menu: one "..." button per photo; its menu has Replace, Download and Delete */}
                      <button type="button" data-photo-menu="" onClick={() => setPhotoMenu(photoMenu === i ? null : i)} aria-label={`Photo ${i + 1} options`} aria-haspopup="menu" aria-expanded={photoMenu === i} title="Options"
                        style={{ position: "absolute", right: 5, bottom: 5, width: 24, height: 24, borderRadius: 7, border: `1px solid ${C.line}`, background: photoMenu === i ? C.navy : "rgba(255,255,255,0.95)", color: photoMenu === i ? "#fff" : C.ink, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, boxShadow: "0 1px 3px rgba(0,0,0,0.18)" }}>
                        <MoreHorizontal size={15} />
                      </button>
                      {photoMenu === i && (
                        <div role="menu" data-photo-menu="" style={{ position: "absolute", top: "calc(100% + 6px)", left: 0, zIndex: 30, minWidth: 168, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, boxShadow: "0 10px 28px rgba(7,32,47,0.18)", padding: 5 }}>
                          <label role="menuitem" style={{ ...photoMenuItem, cursor: isUploadingPhoto ? "default" : "pointer", opacity: isUploadingPhoto ? 0.5 : 1 }}>
                            <RotateCcw size={14} color={C.torque} /> Replace
                            <input type="file" accept="image/*" onChange={(e) => { setPhotoMenu(null); handleReplacePhoto(i, e); }} disabled={isUploadingPhoto} style={{ display: "none" }} />
                          </label>
                          <button type="button" role="menuitem" onClick={() => { setPhotoMenu(null); handleDownloadPhoto(url, i); }} style={photoMenuItem}>
                            <Download size={14} color={C.navy} /> Download
                          </button>
                          <div style={{ height: 1, background: C.line, margin: "4px 2px" }} />
                          <button type="button" role="menuitem" onClick={() => { setPhotoMenu(null); handleRemovePhoto(i); if (photoIndex >= i && photoIndex > 0) setPhotoIndex(photoIndex - 1); }} style={{ ...photoMenuItem, color: C.red }}>
                            <X size={14} color={C.red} /> Delete
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 10 }}>The first photo is the one buyers see first. Click ⋯ on a photo to replace, download or delete it.</div>
              </>
            )}
          </div>

          <AdminVideoBox url={videoUrl} onChange={setVideoUrl} required={videoReq.required} maxSeconds={videoReq.max} name={nameEn} panel={panel} sectionTitle={sectionTitle} onSessionExpired={onSessionExpired} buyersMuted={videoMuted} onBuyersMuted={setVideoMuted} />      {/* patch-admin-product-video; patch-buyer-video-muted */}

          <div style={panel} data-testid="names-card">
            {/* patch-admin-product-names: one card per language (English, Arabic) with its own status, a length bar for the name (the minimum marked),
                a counter for the description; and, when the supplier wrote one, its original Chinese text to check the translation against. */}
            {sectionTitle("Names & descriptions", (() => {
              const namesOk = [nameEn, nameAr].every((n, i) => n.trim().length >= (i ? nameMins.ar : nameMins.en));
              const descsOk = [descriptionEn, descriptionAr].every((d) => { const n = d.trim().length; return n === 0 || (n >= DESC_MIN && n <= DESC_MAX); });      // patch-admin-description-bar
              const ready = namesOk && descsOk;
              return pill(ready ? "All ready" : !namesOk ? "A name is too short" : "A description needs fixing", ready ? C.gauge : C.red, ready ? C.gaugeBg : C.redBg);
            })())}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              {[
                { code: "EN", title: "English", name: nameEn, setName: setNameEn, desc: descriptionEn, setDesc: setDescriptionEn, min: nameMins.en, rtl: false },
                { code: "AR", title: "العربية", name: nameAr, setName: setNameAr, desc: descriptionAr, setDesc: setDescriptionAr, min: nameMins.ar, rtl: true },
              ].map((l) => {
                const len = l.name.trim().length;
                const short = len < l.min;
                const descLen = l.desc.trim().length;
                const words = descLen ? l.desc.trim().split(/\s+/).length : 0;
                // patch-admin-description-bar: a description must be 100 to 150 characters (the API refuses a changed one outside that)
                const descShort = descLen > 0 && descLen < DESC_MIN; const descLong = descLen > DESC_MAX;
                const status = short ? { t: len === 0 ? "No name" : "Name too short", c: C.red, bg: C.redBg }
                  : descLen === 0 ? { t: "No description", c: C.amber, bg: C.amberBg }
                  : descShort ? { t: "Description too short", c: C.red, bg: C.redBg }
                  : descLong ? { t: "Description too long", c: C.red, bg: C.redBg }
                  : { t: "Ready", c: C.gauge, bg: C.gaugeBg };
                // the bar: fills up to the limit, a mark at the minimum; red until the minimum, green after it, amber in the last 10%
                const lengthBar = (n, min, max, extra = null) => {
                  const under = n < min; const over = n > max;
                  const left = max - n;
                  return (
                    <>
                      <div style={{ position: "relative", height: 5, borderRadius: 3, background: "#E8EBEF", marginTop: 7 }}>
                        <div style={{ position: "absolute", [l.rtl ? "right" : "left"]: 0, top: 0, bottom: 0, width: `${Math.min(100, (n / max) * 100)}%`, borderRadius: 3, background: under || over ? C.red : left <= max * 0.1 ? C.amber : C.gauge, transition: "width 0.15s" }} />
                        <div title={`Minimum ${min}`} style={{ position: "absolute", [l.rtl ? "right" : "left"]: `${(min / max) * 100}%`, top: -3, width: 2, height: 11, background: C.ink, opacity: 0.45, borderRadius: 1 }} />
                      </div>
                      <div style={{ ...body, display: "flex", justifyContent: "space-between", gap: 8, fontSize: 10.5, marginTop: 4, color: under || over ? C.red : C.muted }}>
                        <span style={{ fontWeight: 700, color: under || over ? C.red : left <= max * 0.1 ? C.amberInk : C.gaugeInk }}>
                          {under ? `${min - n} more ${min - n === 1 ? "character" : "characters"} needed` : over ? `${n - max} too many` : `${left} ${left === 1 ? "character" : "characters"} left`}
                        </span>
                        <span style={mono}>{n}/{max} · min {min}{extra}</span>
                      </div>
                    </>
                  );
                };
                return (
                  <div key={l.code} data-testid={`names-${l.code.toLowerCase()}`} style={{ border: `1px solid ${short ? "#EBC2BD" : C.line}`, borderRadius: 12, overflow: "hidden", background: "#fff", minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 12px", background: C.surfaceHigh, borderBottom: `1px solid ${C.line}` }}>
                      <span style={{ ...mono, fontSize: 10.5, fontWeight: 800, color: "#fff", background: C.navy, borderRadius: 5, padding: "2px 6px" }}>{l.code}</span>
                      <span style={{ ...body, fontSize: 13, fontWeight: 800, color: C.ink }}>{l.title}</span>
                      <span style={{ marginLeft: "auto" }}>{pill(status.t, status.c, status.bg)}</span>
                    </div>
                    <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 12 }}>
                      <div>
                        <label style={labelStyle}>Product name</label>
                        <input aria-label={`Name (${l.code === "EN" ? "English" : "Arabic"})`} dir={l.rtl ? "rtl" : "ltr"} style={{ ...inputStyle, fontSize: 14, fontWeight: 700 }} value={l.name} onChange={(e) => l.setName(e.target.value)} maxLength={100} />
                        {lengthBar(len, l.min, 100)}
                      </div>
                      <div>
                        <label style={labelStyle}>Description</label>
                        <textarea aria-label={`Description (${l.code === "EN" ? "English" : "Arabic"})`} dir={l.rtl ? "rtl" : "ltr"} style={{ ...inputStyle, minHeight: 130, resize: "vertical", lineHeight: 1.5, borderColor: descShort || descLong ? C.red : undefined }} value={l.desc} onChange={(e) => l.setDesc(e.target.value)} maxLength={DESC_MAX + 50} placeholder={l.rtl ? "وصف القطعة للمشتري…" : "What the buyer should know about this part…"} />
                        {lengthBar(descLen, DESC_MIN, DESC_MAX, ` · ${words} ${words === 1 ? "word" : "words"}`)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {(product.nameZh || product.descriptionZh) && (
              <details style={{ marginTop: 12, border: `1px dashed ${C.lineStrong}`, borderRadius: 10, padding: "8px 12px", background: C.surfaceHigh }}>
                <summary style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.ink, cursor: "pointer" }}>
                  <span style={{ ...mono, fontSize: 10.5, fontWeight: 800, color: C.navy, border: `1px solid ${C.navy}`, borderRadius: 5, padding: "1px 5px", marginRight: 6 }}>ZH</span>
                  The supplier's original (in their language) — to check the translation
                </summary>
                {product.nameZh && <div style={{ ...body, fontSize: 13.5, fontWeight: 700, color: C.ink, marginTop: 8 }}>{product.nameZh}</div>}
                {product.descriptionZh && <div style={{ ...body, fontSize: 12.5, color: C.muted, marginTop: 4, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{product.descriptionZh}</div>}
              </details>
            )}
          </div>
          <div style={panel}>
            {sectionTitle(`Vehicle fitment (${fitment.length})`)}
            <FitmentSummary fitment={fitment} />
            {fitment.length === 0 && <div style={{ ...body, fontSize: 13, color: C.muted, marginBottom: 12 }}>No vehicles yet. Add the cars this part fits below.</div>}
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
              {Object.entries(fitmentGroups).map(([car, rows]) => (
                <div key={car} style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: "10px 12px", background: C.surfaceHigh }}>
                  <div style={{ ...body, fontSize: 13, fontWeight: 800, color: C.ink, marginBottom: 8 }}>{car}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {rows.map((f) => (
                      <div key={f.index} style={{ display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 6, background: "#fff", border: `1px solid ${C.lineStrong}`, borderRadius: 10, padding: "4px 4px 4px 10px" }}>
                        <span style={{ ...mono, fontSize: 12, fontWeight: 800, color: C.ink }}>{f.year}</span>
                        {(f.versions || []).length === 0 ? (
                          <span style={{ ...body, fontSize: 11.5, color: C.muted }}>All versions</span>
                        ) : f.versions.map((v) => (
                          <span key={v.id} style={{ ...body, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 700, color: C.torqueInk, background: C.torqueBg, borderRadius: 999, padding: "2px 3px 2px 8px" }}>
                            {versionText(v)}
                            <button onClick={() => handleRemoveFitmentVersion(f.index, v.id)} aria-label={`Remove ${f.label} · ${v.name}`} title="Remove this version" style={{ width: 16, height: 16, borderRadius: "50%", border: "none", background: "rgba(255,255,255,0.8)", color: C.red, cursor: "pointer", fontSize: 11, lineHeight: 1 }}>×</button>
                          </span>
                        ))}
                        <button onClick={() => handleRemoveFitment(f.index)} aria-label={`Remove ${f.label}`} title="Remove this year" style={{ width: 18, height: 18, borderRadius: "50%", border: "none", background: C.redBg, color: C.red, cursor: "pointer", fontSize: 12, lineHeight: 1 }}>×</button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.muted, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 8 }}>Add a vehicle</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 0.8fr 1.4fr auto", gap: 8, alignItems: "end" }}>
              {field("Brand", <select style={inputStyle} value={selectedBrandId} onChange={(e) => handleBrandChange(e.target.value)}>
                <option value="">Select…</option>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>)}
              {field("Model", <select style={inputStyle} value={selectedModelId} onChange={(e) => handleModelChange(e.target.value)} disabled={!selectedBrandId}>
                <option value="">Select…</option>
                {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>)}
              {field("Year", <select style={inputStyle} value={selectedYear ? `${selectedGenerationId}:${selectedYear}` : ""} onChange={(e) => handleYearChange(e.target.value)} disabled={!selectedModelId}>
                <option value="">Select…</option>
                {yearChoices.map(([y, gid]) => <option key={y} value={`${gid}:${y}`}>{y}</option>)}
              </select>)}
              {field("Version", <select style={inputStyle} value={selectedVersionId} onChange={(e) => setSelectedVersionId(e.target.value)} disabled={!selectedYear || yearVersions.length === 0}>
                <option value="">{selectedYear && yearVersions.length === 0 ? "No versions (every car of this year)" : "All versions"}</option>
                {yearVersions.map((v) => <option key={v.id} value={v.id}>{versionText(v)}</option>)}
              </select>)}
              <button onClick={handleAddFitment} disabled={!selectedYear} style={{ ...body, fontSize: 12.5, fontWeight: 800, color: selectedYear ? C.onSignal : "#fff", background: selectedYear ? C.signal : "#D1D5DB", border: "none", borderRadius: 8, padding: "9px 16px", cursor: selectedYear ? "pointer" : "default" }}>
                Add
              </button>
            </div>
            {fitmentNote && <div role="status" style={{ ...body, fontSize: 12, color: C.amberInk, background: C.amberBg, borderRadius: 8, padding: "7px 12px", marginTop: 8 }}>{fitmentNote}</div>}
            <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 8 }}>Same order as the website: brand, model, year, then the version. Leave the version on "All versions" when the part fits every version of that year.</div>
          </div>
        </div>

        {/* ---------------- right: classification, stock, shipping ---------------- */}
        <div style={{ display: "flex", flexDirection: "column", gap: 18, minWidth: 0 }}>
          <div style={panel}>
            {sectionTitle("Classification")}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {field("Category", <select style={inputStyle} value={category} onChange={(e) => handleCategoryChange(e.target.value)}>
                <option value="">Select…</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.nameEn}</option>)}
              </select>)}
              {field("Part Class.", <select style={inputStyle} value={part} onChange={(e) => setPart(e.target.value)} disabled={!category}>
                <option value="">Select…</option>
                {part && !parts.some((p) => p.nameEn === part) && (
                  <option value={part}>{part} (no longer in this category)</option>
                )}
                {parts.map((p) => <option key={p.id} value={p.nameEn}>{p.nameEn}</option>)}
              </select>)}
              {field("OEM number", <input style={{ ...inputStyle, ...mono }} value={oemNumber} onChange={(e) => setOemNumber(e.target.value)} />)}
            </div>
          </div>

          <div style={panel}>
            {sectionTitle("Stock", stockState && pill(stockState === "out" ? "Out of stock" : stockState === "low" ? "Low stock" : "In stock", stockState === "ok" ? C.gauge : C.red, stockState === "ok" ? C.gaugeBg : C.redBg))}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {field("Stock quantity", <input type="number" style={{ ...inputStyle, ...mono, fontSize: 15, fontWeight: 700 }} value={stockQuantity} onChange={(e) => setStockQuantity(e.target.value)} />)}
              {field("Low-stock threshold", <input type="number" style={{ ...inputStyle, ...mono, fontSize: 15, fontWeight: 700 }} value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} />)}
            </div>
            <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 8 }}>The supplier is warned when the stock goes down to the threshold.</div>
          </div>

          <div style={panel} data-testid="weight-card">
            {/* patch-admin-product-weight: the four numbers are edited here, and the card shows the weight the shipping fee is charged on:
                the actual weight or the size weight (L x W x H / divisor), whichever is greater. */}
            {sectionTitle("Weight & dimensions", pill(
              feeSource === "product" ? "This product's size" : feeSource === "part" ? "Using the part's size" : "Size missing",
              feeSource === "product" ? C.gauge : feeSource === "part" ? C.amber : C.red,
              feeSource === "product" ? C.gaugeBg : feeSource === "part" ? C.amberBg : C.redBg))}
            {field("Actual weight", (
              <div style={{ position: "relative" }}>
                <input type="number" min="0" step="0.01" aria-label="Weight (kg)" style={{ ...inputStyle, ...mono, fontSize: 15, fontWeight: 700, paddingRight: 40 }} value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder={eff.source === "part" ? String(eff.weightKg ?? "") : ""} />
                <span style={{ ...body, position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", fontSize: 12, fontWeight: 700, color: C.muted, pointerEvents: "none" }}>kg</span>
              </div>
            ))}
            <div style={{ marginTop: 12 }}>
              <label style={labelStyle}>Package size (length × width × height)</label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr auto 1fr", gap: 6, alignItems: "center" }}>
                {[["Length (cm)", "L", lengthCm, setLengthCm, eff.lengthCm], ["Width (cm)", "W", widthCm, setWidthCm, eff.widthCm], ["Height (cm)", "H", heightCm, setHeightCm, eff.heightCm]].map(([aria, short, value, set, partValue], i) => (
                  <React.Fragment key={short}>
                    {i > 0 && <span style={{ ...body, fontSize: 14, fontWeight: 800, color: C.muted }}>×</span>}
                    <div style={{ position: "relative" }}>
                      <span style={{ ...body, position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", fontSize: 11, fontWeight: 800, color: C.muted, pointerEvents: "none" }}>{short}</span>
                      <input type="number" min="0" step="0.1" aria-label={aria} style={{ ...inputStyle, ...mono, fontSize: 14, fontWeight: 700, paddingLeft: 26, paddingRight: 30 }} value={value} onChange={(e) => set(e.target.value)} placeholder={eff.source === "part" ? String(partValue ?? "") : ""} />
                      <span style={{ ...body, position: "absolute", right: 9, top: "50%", transform: "translateY(-50%)", fontSize: 11, fontWeight: 700, color: C.muted, pointerEvents: "none" }}>cm</span>
                    </div>
                  </React.Fragment>
                ))}
              </div>
            </div>
            {/* patch-admin-volume-cm3: the package volume, updated as the sizes are typed */}
            <div data-testid="package-volume" style={{ marginTop: 10, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, background: feeVolume === null ? C.surfaceHigh : C.goldTint, border: `1px solid ${feeVolume === null ? C.line : C.signal}`, borderRadius: 10, padding: "9px 12px" }}>
              <div>
                <div style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.muted, letterSpacing: "0.06em", textTransform: "uppercase" }}>Package volume</div>
                <div style={{ ...body, fontSize: 11, color: C.muted }}>{feeSource === "part" ? "L × W × H · from the part's size" : "L × W × H · updates as you type"}</div>
              </div>
              <div style={{ ...mono, fontSize: 18, fontWeight: 800, color: feeVolume === null ? C.muted : C.ink }}>{feeVolume === null ? "—" : fmtCm3(feeVolume)}</div>
            </div>
            {ownPartial && (
              <div role="alert" style={{ ...body, fontSize: 12, color: C.redInk, background: C.redBg, borderRadius: 8, padding: "7px 12px", marginTop: 10 }}>
                Fill in all four (weight, length, width and height), or empty all four to use the part's size.
              </div>
            )}

            {/* the weight the fee is charged on */}
            <div style={{ marginTop: 14, borderRadius: 12, overflow: "hidden", border: `1px solid ${C.line}` }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
                {[["actual", "Actual weight", feeActual, feeActual === null ? "—" : "on the scale"],
                  ["size", "Size weight", feeSize, feeVolume === null ? "—" : `${fmtCm3(feeVolume)} ÷ ${divisor}`]].map(([key, title, value, sub], i) => {
                  const used = feeUsed === key;
                  return (
                    <div key={key} style={{ padding: "10px 12px", background: used ? C.goldTint : C.surfaceHigh, borderLeft: i ? `1px solid ${C.line}` : "none", boxShadow: used ? `inset 0 -3px 0 ${C.signal}` : "none" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.muted, letterSpacing: "0.06em", textTransform: "uppercase" }}>{title}</span>
                        {used && <span style={{ ...body, fontSize: 9.5, fontWeight: 800, color: C.onSignal, background: C.signal, borderRadius: 999, padding: "1px 6px" }}>USED</span>}
                      </div>
                      <div style={{ ...mono, fontSize: 16, fontWeight: 800, color: C.ink, marginTop: 2 }}>{value === null ? "—" : `${fmtKg(value)} kg`}</div>
                      <div style={{ ...mono, fontSize: 10.5, color: C.muted, marginTop: 1 }}>{sub}</div>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "12px 14px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }}>
                <div>
                  <div style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.onNavyMuted, letterSpacing: "0.08em", textTransform: "uppercase" }}>Fee weight</div>
                  <div style={{ ...body, fontSize: 11, color: C.onNavyMuted, marginTop: 2 }}>
                    {feeUsed === "size" ? "The size weight is greater, so the fee uses it." : feeUsed === "actual" ? "The actual weight is greater, so the fee uses it." : "Enter the weight and size to see it."}
                  </div>
                </div>
                <div style={{ ...mono, fontSize: 22, fontWeight: 800, color: C.signal, whiteSpace: "nowrap" }}>{feeKg === null ? "—" : `${fmtKg(feeKg)} kg`}</div>
              </div>
            </div>
            <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 8, lineHeight: 1.45 }}>
              {feeSource === "part"
                ? <>These are the part's numbers ({part || "its part"}): leave the boxes empty to keep using them, or fill in all four for this product's own.</>
                : feeSource === "product"
                  ? <>Volume {volumeL === null ? "—" : `${volumeL.toFixed(2)} L`}. Size weight = L × W × H ÷ {divisor} (set in Delivery Rules).</>
                  : ownPartial ? <>The fee weight shows once all four are filled in.</> : <>This product and its part have no size yet, so the shipping fee can't be worked out.</>}
              {feeSource === "product" && hasOwnAny && (
                <button type="button" onClick={() => { setWeightKg(""); setLengthCm(""); setWidthCm(""); setHeightCm(""); }} style={{ ...body, fontSize: 11.5, fontWeight: 700, color: C.torque, background: "none", border: "none", padding: 0, marginLeft: 6, cursor: "pointer", textDecoration: "underline" }}>Empty all four</button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ---------------- the save bar ---------------- */}
      {(isDirty || isSaving) && (
        <div style={{ position: "sticky", bottom: 0, zIndex: 20, padding: "0 28px 18px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, background: C.navy, borderRadius: 14, padding: "12px 14px 12px 20px", boxShadow: "0 10px 30px rgba(7,32,47,0.35)" }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: C.signal, flexShrink: 0 }} />
            <span style={{ ...body, fontSize: 13.5, fontWeight: 700, color: "#fff", flex: 1 }}>{errorMessage ? errorMessage : "You have unsaved changes."}</span>
            <button
              onClick={handleSave}
              disabled={isSaving}
              style={{ ...body, fontSize: 14, fontWeight: 800, color: C.onSignal, background: isSaving ? "#D1D5DB" : C.signal, border: `1px solid ${C.signalDark}`, borderRadius: 10, padding: "10px 26px", cursor: isSaving ? "default" : "pointer", boxShadow: SHADOW.goldRaised }}
            >
              {isSaving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Confirmed with the person: admin CRUD for the real vin_wmi_codes
// table -- lets the WMI codes powering the basic VIN decoder be
// corrected and expanded over time as real VINs are actually
// checked, since the seeded starting set is a best-effort list, not
// a claim of completeness.
// Confirmed with the person: admin CRUD for the real vin_model_patterns
// table -- the combined Brand/Model/Year/Type data built from the
// person's own real, provided vehicle dataset. Only ever shows/adds
// unambiguous (single, confident model) rows -- the ambiguous ones
// stay backend-only, used purely for the decoder's own honest
// fallback, never surfaced here for editing.
// patch-vehicle-data-navy: the VIN tables' header row in navy
const vinTh = { textAlign: "left", background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", borderBottom: "none" };
function VinModelPatternsSettings({ onSessionExpired }) {
  const [patterns, setPatterns] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [newPrefix, setNewPrefix] = useState("");
  const [newBrand, setNewBrand] = useState("");
  const [newModel, setNewModel] = useState("");
  const [newType, setNewType] = useState("");
  const [newYearMin, setNewYearMin] = useState("");
  const [newYearMax, setNewYearMax] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingPrefix, setDeletingPrefix] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSummary, setUploadSummary] = useState(null);
  const [resolvingKey, setResolvingKey] = useState(null);

  const load = () => {
    setIsLoading(true);
    fetchVinModelPatterns(getStoredToken())
      .then((p) => { setPatterns(p); setIsLoading(false); })
      .catch((e) => {
        if (e instanceof SessionExpiredError) return onSessionExpired();
        setError(e.message); setIsLoading(false);
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAdd = async () => {
    if (newPrefix.trim().length !== 8 || !newBrand.trim() || !newModel.trim()) {
      setError("An 8-character VIN prefix, brand, and model are all required.");
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await saveVinModelPattern(
        getStoredToken(), newPrefix.trim(), newBrand.trim(), newModel.trim(),
        newType || undefined,
        newYearMin ? Number(newYearMin) : undefined,
        newYearMax ? Number(newYearMax) : undefined
      );
      setNewPrefix(""); setNewBrand(""); setNewModel(""); setNewType(""); setNewYearMin(""); setNewYearMax("");
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (prefix) => {
    setDeletingPrefix(prefix);
    setError(null);
    try {
      await deleteVinModelPattern(getStoredToken(), prefix);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setDeletingPrefix(null);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploading(true);
    setError(null);
    setUploadSummary(null);
    try {
      const workbook = new ExcelJS.Workbook();
      const buffer = await file.arrayBuffer();
      await workbook.xlsx.load(buffer);
      const sheet = workbook.worksheets[0];
      if (!sheet) throw new Error("This file has no worksheet to read.");

      const columnIndex = {};
      sheet.getRow(1).eachCell((cell, colNumber) => {
        const h = String(cell.value || "").trim().toLowerCase();
        if (h.includes("vin") || h.includes("prefix")) columnIndex.prefix = colNumber;
        else if (h.includes("brand")) columnIndex.brand = colNumber;
        else if (h.includes("model")) columnIndex.model = colNumber;
        else if (h.includes("year")) columnIndex.year = colNumber;
        else if (h.includes("type")) columnIndex.type = colNumber;
      });

      const rows = [];
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const get = (key) => (columnIndex[key] ? row.getCell(columnIndex[key]).value : undefined);
        const prefix = get("prefix");
        if (!prefix) return; // a genuinely blank row
        rows.push({
          prefix: String(prefix).trim(),
          brand: String(get("brand") || "").trim(),
          model: String(get("model") || "").trim(),
          year: get("year") || null,
          type: String(get("type") || "").trim(),
        });
      });

      if (rows.length === 0) {
        setError("Couldn't recognize any rows in this file — check the column headers match VIN Prefix / Brand / Model / Year / Type.");
        return;
      }

      const summary = await bulkUploadVinModelPatterns(getStoredToken(), rows);
      setUploadSummary(summary);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message || "Couldn't read this file — make sure it's a valid .xlsx file.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleResolveConflict = async (conflict, chosenBrand) => {
    const key = conflict.prefix;
    setResolvingKey(key);
    setError(null);
    try {
      await resolveVinModelPatternConflict(
        getStoredToken(), conflict.wmi, chosenBrand, conflict.prefix, conflict.model, conflict.year, conflict.type
      );
      setUploadSummary((prev) => prev && ({ ...prev, needsReview: prev.needsReview.filter((r) => r.prefix !== key) }));
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setResolvingKey(null);
    }
  };

  const cellStyle = { ...body, fontSize: 12.5, padding: "8px 10px", borderBottom: `1px solid ${C.line}` };
  const inputStyle = { ...body, fontSize: 12.5, border: `1px solid ${C.line}`, borderRadius: 6, padding: "6px 10px" };

  return (
    <Card title="VIN model patterns (brand + model + year)" style={{ marginBottom: 20 }}>
      <div style={{ padding: 16 }}>
        <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 14 }}>
          Matches the full 8-character VIN prefix to an exact model and year range, resolving a VIN all the way to a specific vehicle. Only confirmed, unambiguous matches are listed here — correct or add rows as more real VINs are checked.
        </div>
        <div style={{ marginBottom: 14 }}>
          <label style={{ ...body, fontSize: 12.5, fontWeight: 700, color: "#fff", background: isUploading ? "#D1D5DB" : C.signal, borderRadius: 6, padding: "8px 16px", cursor: isUploading ? "default" : "pointer", display: "inline-block" }}>
            {isUploading ? "Uploading…" : "Upload Excel (.xlsx)"}
            <input type="file" accept=".xlsx" style={{ display: "none" }} onChange={handleFileUpload} disabled={isUploading} />
          </label>
          <span style={{ ...body, fontSize: 11.5, color: C.muted, marginLeft: 10 }}>
            Columns: VIN Prefix (8 chars), Brand, Model, Year, Type
          </span>
        </div>
        {uploadSummary && (
          <div style={{ ...body, fontSize: 12.5, background: "#F0F9F4", border: `1px solid ${C.line}`, borderRadius: 8, padding: 12, marginBottom: 14 }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Upload complete</div>
            <div>{uploadSummary.newWmiCount} new brand code(s) added, {uploadSummary.patternCount} model pattern(s) added or updated.</div>
            {uploadSummary.skipped.length > 0 && (
              <div style={{ marginTop: 6, color: C.muted }}>
                {uploadSummary.skipped.length} row(s) skipped (missing required data): {uploadSummary.skipped.map((s) => s.prefix || "(blank)").join(", ")}
              </div>
            )}
            {uploadSummary.needsReview.length > 0 && (
              <div style={{ marginTop: 6, color: C.red }}>
                {uploadSummary.needsReview.length} row(s) need your review — the brand disagrees with what's already saved for that code:
                <div style={{ marginTop: 6 }}>
                  {uploadSummary.needsReview.map((r) => (
                    <div key={r.prefix} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 0", borderBottom: `1px solid ${C.line}` }}>
                      <span>{r.wmi}: already "{r.existingBrand}", this file says "{r.uploadedBrand}" ({r.prefix})</span>
                      <span style={{ display: "flex", gap: 6, flexShrink: 0, marginLeft: 12 }}>
                        <button
                          onClick={() => handleResolveConflict(r, r.existingBrand)}
                          disabled={resolvingKey === r.prefix}
                          style={{ ...body, fontSize: 11.5, border: `1px solid ${C.line}`, background: "#fff", borderRadius: 6, padding: "4px 10px", cursor: resolvingKey === r.prefix ? "default" : "pointer" }}
                        >
                          Keep old ("{r.existingBrand}")
                        </button>
                        <button
                          onClick={() => handleResolveConflict(r, r.uploadedBrand)}
                          disabled={resolvingKey === r.prefix}
                          style={{ ...body, fontSize: 11.5, fontWeight: 700, color: "#fff", background: resolvingKey === r.prefix ? "#D1D5DB" : C.signal, border: "none", borderRadius: 6, padding: "4px 10px", cursor: resolvingKey === r.prefix ? "default" : "pointer" }}
                        >
                          Use new ("{r.uploadedBrand}")
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {isLoading ? (
          <div style={{ ...body, fontSize: 13, color: C.muted }}>Loading…</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ ...cellStyle, ...vinTh }}>VIN prefix (8 chars)</th>
                <th style={{ ...cellStyle, ...vinTh }}>Brand</th>
                <th style={{ ...cellStyle, ...vinTh }}>Model</th>
                <th style={{ ...cellStyle, ...vinTh }}>Year range</th>
                <th style={{ ...cellStyle, ...vinTh }}>Type</th>
                <th style={{ ...cellStyle, ...vinTh }}></th>
              </tr>
            </thead>
            <tbody>
              {patterns.map((p) => (
                <tr key={p.prefix}>
                  <td style={cellStyle}>{p.prefix}</td>
                  <td style={cellStyle}>{p.brand}</td>
                  <td style={cellStyle}>{p.model}</td>
                  <td style={{ ...cellStyle, color: C.muted }}>
                    {p.yearMin && p.yearMax ? (p.yearMin === p.yearMax ? p.yearMin : `${p.yearMin}–${p.yearMax}`) : "—"}
                  </td>
                  <td style={{ ...cellStyle, color: C.muted }}>{p.type || "—"}</td>
                  <td style={{ ...cellStyle, textAlign: "right" }}>
                    <button
                      onClick={() => handleDelete(p.prefix)}
                      disabled={deletingPrefix === p.prefix}
                      style={{ ...body, fontSize: 12, color: C.red, background: "none", border: "none", cursor: "pointer" }}
                    >
                      {deletingPrefix === p.prefix ? "Removing…" : "Remove"}
                    </button>
                  </td>
                </tr>
              ))}
              <tr>
                <td style={cellStyle}><input value={newPrefix} onChange={(e) => setNewPrefix(e.target.value.toUpperCase())} maxLength={8} placeholder="e.g. LS4ASE2W" style={{ ...inputStyle, width: 100 }} /></td>
                <td style={cellStyle}><input value={newBrand} onChange={(e) => setNewBrand(e.target.value)} placeholder="e.g. Changan" style={{ ...inputStyle, width: 100 }} /></td>
                <td style={cellStyle}><input value={newModel} onChange={(e) => setNewModel(e.target.value)} placeholder="e.g. CS75" style={{ ...inputStyle, width: 110 }} /></td>
                <td style={cellStyle}>
                  <input value={newYearMin} onChange={(e) => setNewYearMin(e.target.value)} placeholder="2015" style={{ ...inputStyle, width: 55 }} />
                  {" – "}
                  <input value={newYearMax} onChange={(e) => setNewYearMax(e.target.value)} placeholder="2018" style={{ ...inputStyle, width: 55 }} />
                </td>
                <td style={cellStyle}>
                  <select value={newType} onChange={(e) => setNewType(e.target.value)} style={{ ...inputStyle, width: 100 }}>
                    <option value="">—</option>
                    <option value="Electric">Electric</option>
                    <option value="Hybrid">Hybrid</option>
                    <option value="PHEV">PHEV</option>
                  </select>
                </td>
                <td style={{ ...cellStyle, textAlign: "right" }}>
                  <button
                    onClick={handleAdd}
                    disabled={isSaving}
                    style={{ ...body, fontSize: 12, fontWeight: 700, color: "#fff", background: isSaving ? "#D1D5DB" : C.signal, border: "none", borderRadius: 6, padding: "6px 14px", cursor: isSaving ? "default" : "pointer" }}
                  >
                    {isSaving ? "Adding…" : "Add"}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        )}
        {error && <div style={{ ...body, fontSize: 12.5, color: C.red, marginTop: 10 }}>{error}</div>}
      </div>
    </Card>
  );
}

function VinWmiCodesSettings({ onSessionExpired }) {
  const [codes, setCodes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [newPrefix, setNewPrefix] = useState("");
  const [newMake, setNewMake] = useState("");
  const [newCountry, setNewCountry] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingPrefix, setDeletingPrefix] = useState(null);

  const load = () => {
    setIsLoading(true);
    fetchVinWmiCodes(getStoredToken())
      .then((c) => { setCodes(c); setIsLoading(false); })
      .catch((e) => {
        if (e instanceof SessionExpiredError) return onSessionExpired();
        setError(e.message); setIsLoading(false);
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAdd = async () => {
    if (newPrefix.trim().length !== 3 || !newMake.trim()) {
      setError("A 3-character WMI prefix and a make are both required.");
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await saveVinWmiCode(getStoredToken(), newPrefix.trim(), newMake.trim(), newCountry.trim() || undefined);
      setNewPrefix(""); setNewMake(""); setNewCountry("");
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (wmiPrefix) => {
    setDeletingPrefix(wmiPrefix);
    setError(null);
    try {
      await deleteVinWmiCode(getStoredToken(), wmiPrefix);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setDeletingPrefix(null);
    }
  };

  const cellStyle = { ...body, fontSize: 12.5, padding: "8px 10px", borderBottom: `1px solid ${C.line}` };
  const inputStyle = { ...body, fontSize: 12.5, border: `1px solid ${C.line}`, borderRadius: 6, padding: "6px 10px" };

  return (
    <Card title="VIN WMI codes (basic VIN decoder)" style={{ marginBottom: 20 }}>
      <div style={{ padding: 16 }}>
        <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 14 }}>
          Powers the basic VIN decoder's make lookup (used before falling back to NHTSA). This is a best-effort starting list, not a claim of completeness — correct or add codes here as real VINs are checked.
        </div>
        {isLoading ? (
          <div style={{ ...body, fontSize: 13, color: C.muted }}>Loading…</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ ...cellStyle, ...vinTh }}>WMI prefix</th>
                <th style={{ ...cellStyle, ...vinTh }}>Make</th>
                <th style={{ ...cellStyle, ...vinTh }}>Country</th>
                <th style={{ ...cellStyle, ...vinTh }}></th>
              </tr>
            </thead>
            <tbody>
              {codes.map((c) => (
                <tr key={c.wmiPrefix}>
                  <td style={cellStyle}>{c.wmiPrefix}</td>
                  <td style={cellStyle}>{c.make}</td>
                  <td style={{ ...cellStyle, color: C.muted }}>{c.country || "—"}</td>
                  <td style={{ ...cellStyle, textAlign: "right" }}>
                    <button
                      onClick={() => handleDelete(c.wmiPrefix)}
                      disabled={deletingPrefix === c.wmiPrefix}
                      style={{ ...body, fontSize: 12, color: C.red, background: "none", border: "none", cursor: "pointer" }}
                    >
                      {deletingPrefix === c.wmiPrefix ? "Removing…" : "Remove"}
                    </button>
                  </td>
                </tr>
              ))}
              <tr>
                <td style={cellStyle}><input value={newPrefix} onChange={(e) => setNewPrefix(e.target.value.toUpperCase())} maxLength={3} placeholder="e.g. LSJ" style={{ ...inputStyle, width: 60 }} /></td>
                <td style={cellStyle}><input value={newMake} onChange={(e) => setNewMake(e.target.value)} placeholder="e.g. Geely" style={{ ...inputStyle, width: 140 }} /></td>
                <td style={cellStyle}><input value={newCountry} onChange={(e) => setNewCountry(e.target.value)} placeholder="e.g. China" style={{ ...inputStyle, width: 120 }} /></td>
                <td style={{ ...cellStyle, textAlign: "right" }}>
                  <button
                    onClick={handleAdd}
                    disabled={isSaving}
                    style={{ ...body, fontSize: 12, fontWeight: 700, color: "#fff", background: isSaving ? "#D1D5DB" : C.signal, border: "none", borderRadius: 6, padding: "6px 14px", cursor: isSaving ? "default" : "pointer" }}
                  >
                    {isSaving ? "Adding…" : "Add"}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        )}
        {error && <div style={{ ...body, fontSize: 12.5, color: C.red, marginTop: 10 }}>{error}</div>}
      </div>
    </Card>
  );
}

// Vehicle Data adds a vehicle in three steps and asks for only this:
//   Brand : English name + Arabic name + photo, all required
//   Model : English name + Arabic name, nothing else (no photo)
//   Year  : the year in English digits + photo, both required (a year entry is stored as a one-year "generation": its name is the year)
// Engines and transmissions are no longer part of adding a vehicle (existing ones stay in the database untouched). Years that were created the older way
// (a name like "F20" with a range of years) keep working: they are listed with an "Older entry" mark and can still be edited, deleted and given a photo.
const OLDEST_YEAR = 1950;
const toEnglishDigits = (text) => String(text ?? "")
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))   // Arabic-Indic digits
  .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));   // Persian digits
// A year entry made through Vehicle Data: one year, named by it.
const isSingleYearEntry = (g) => g.yearEnd === g.yearStart && String(g.name).trim() === String(g.yearStart);

function VehicleDataPage({ onSessionExpired }) {
  const [activeTab, setActiveTab] = useState("brands");
  const VEHICLE_TABS = [["brands", "Brands"], ["import", "Import from Excel"], ["export", "Download Excel"], ["wmi", "VIN WMI"], ["patterns", "VIN model patterns"]];      // the page's main tabs, under its header
  const [brands, setBrands] = useState([]);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [models, setModels] = useState([]);
  const [selectedModel, setSelectedModel] = useState(null);
  const [years, setYears] = useState([]);
  // patch-vehicle-data-redesign
  const [selectedYearEntry, setSelectedYearEntry] = useState(null);      // the year whose versions are open (step 4)
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [yearsLoaded, setYearsLoaded] = useState(false);
  const [vdQuery, setVdQuery] = useState("");
  const [vdAddOpen, setVdAddOpen] = useState(false);
  const [vdMenuKey, setVdMenuKey] = useState(null);
  useEffect(() => {
    if (vdMenuKey === null) return undefined;
    const onDown = (e) => { if (!(e.target.closest && e.target.closest("[data-vd-menu]"))) setVdMenuKey(null); };
    const onKey = (e) => { if (e.key === "Escape") setVdMenuKey(null); };
    document.addEventListener("mousedown", onDown); document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [vdMenuKey]);

  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Brand: English name, Arabic name, Chinese name, photo (all required)
  const [newBrandName, setNewBrandName] = useState("");
  const [newBrandNameAr, setNewBrandNameAr] = useState("");
  const [newBrandNameZh, setNewBrandNameZh] = useState("");
  const [newBrandPhotoFile, setNewBrandPhotoFile] = useState(null);
  const [newBrandPhotoPreview, setNewBrandPhotoPreview] = useState(null);
  const [isUploadingBrandPhoto, setIsUploadingBrandPhoto] = useState(false);
  const [replacingBrandPhotoId, setReplacingBrandPhotoId] = useState(null);
  // Model: English name, Arabic name (nothing else)
  const [newModelName, setNewModelName] = useState("");
  const [newModelNameAr, setNewModelNameAr] = useState("");
  const [newModelNameZh, setNewModelNameZh] = useState("");
  // Year: the year (English digits) and a photo, both required
  const [newYear, setNewYear] = useState("");
  const [newYearPhotoFile, setNewYearPhotoFile] = useState(null);
  const [newYearPhotoPreview, setNewYearPhotoPreview] = useState(null);
  const [isUploadingYearPhoto, setIsUploadingYearPhoto] = useState(false);
  const [replacingYearPhotoId, setReplacingYearPhotoId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null); // {kind, id, label}
  const [pendingEdit, setPendingEdit] = useState(null); // {kind, item}
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const loadBrands = () => {
    setLoadState("loading");
    fetchBrands().then((b) => { setBrands(b); setLoadState("ready"); }).catch((e) => { setErrorMessage(e.message); setLoadState("error"); });
  };
  useEffect(loadBrands, []);

  const openBrand = (brand) => {
    setSelectedBrand(brand); setSelectedModel(null); setSelectedYearEntry(null); setVdAddOpen(false); setVdQuery("");
    setNewModelName(""); setNewModelNameAr(""); setNewModelNameZh(""); setErrorMessage(null);
    setModelsLoaded(false);
    fetchModelsForBrand(brand.id).then((m) => { setModels(m); setModelsLoaded(true); }).catch((e) => setErrorMessage(e.message));
  };
  // stay = true: only reload the years (a version was added or removed on the Versions page)
  const openModel = (model, stay = false) => {
    setSelectedModel(model);
    if (!stay) { setSelectedYearEntry(null); setVdAddOpen(false); setVdQuery(""); setNewYear(""); setErrorMessage(null); setYearsLoaded(false); }
    fetchGenerationsForModel(model.id).then((y) => { setYears(y); setYearsLoaded(true); }).catch((e) => setErrorMessage(e.message));
  };
  const openYear = (g) => { setSelectedYearEntry(g); setVdAddOpen(false); setErrorMessage(null); };
  const backToBrands = () => { setSelectedBrand(null); setSelectedModel(null); setSelectedYearEntry(null); setVdAddOpen(false); setVdQuery(""); setErrorMessage(null); loadBrands(); };
  const backToModels = () => { if (selectedBrand) openBrand(selectedBrand); };
  const backToYears = () => { if (selectedModel) openModel(selectedModel); };

  const handleBrandPhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewBrandPhotoFile(file);
    setNewBrandPhotoPreview(URL.createObjectURL(file));
    setErrorMessage(null);
  };
  const handleYearPhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewYearPhotoFile(file);
    setNewYearPhotoPreview(URL.createObjectURL(file));
    setErrorMessage(null);
  };

  // Each step checks only what it asks for, then uploads the photo FIRST (so a failed upload is caught before anything is created).
  const handleAddBrand = async () => {
    if (!newBrandName.trim()) { setErrorMessage("English name is required."); return; }
    if (!newBrandNameAr.trim()) { setErrorMessage("Arabic name is required."); return; }
    if (!newBrandNameZh.trim()) { setErrorMessage("Chinese name is required."); return; }
    if (!newBrandPhotoFile) { setErrorMessage("A photo is required."); return; }
    setIsSubmitting(true); setErrorMessage(null);
    try {
      const token = getStoredToken();
      setIsUploadingBrandPhoto(true);
      const upload = await uploadCatalogImage(token, newBrandPhotoFile);
      setIsUploadingBrandPhoto(false);
      await createBrand(token, newBrandName.trim(), newBrandNameAr.trim(), upload.url, newBrandNameZh.trim());
      loadBrands(); setVdAddOpen(false);
      setNewBrandName(""); setNewBrandNameAr(""); setNewBrandNameZh(""); setNewBrandPhotoFile(null); setNewBrandPhotoPreview(null);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally { setIsSubmitting(false); setIsUploadingBrandPhoto(false); }
  };

  const handleAddModel = async () => {
    if (!newModelName.trim()) { setErrorMessage("English name is required."); return; }
    if (!newModelNameAr.trim()) { setErrorMessage("Arabic name is required."); return; }
    if (!newModelNameZh.trim()) { setErrorMessage("Chinese name is required."); return; }
    setIsSubmitting(true); setErrorMessage(null);
    try {
      await createModel(getStoredToken(), selectedBrand.id, newModelName.trim(), newModelNameAr.trim(), newModelNameZh.trim());
      openBrand(selectedBrand);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally { setIsSubmitting(false); }
  };

  const handleAddYear = async () => {
    const year = toEnglishDigits(newYear).trim();
    const newest = new Date().getFullYear() + 1;
    if (!year) { setErrorMessage("Year is required."); return; }
    if (!/^\d{4}$/.test(year)) { setErrorMessage("Write the year as four digits, for example 2021."); return; }
    if (Number(year) < OLDEST_YEAR || Number(year) > newest) { setErrorMessage(`The year must be between ${OLDEST_YEAR} and ${newest}.`); return; }
    setIsSubmitting(true); setErrorMessage(null);
    try {
      const token = getStoredToken();
      await createYear(token, selectedModel.id, Number(year));            // the year only: the photos belong to its versions
      setNewYear(""); setNewYearPhotoFile(null); setNewYearPhotoPreview(null);
      openModel(selectedModel);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);   // e.g. "2021 already exists for this model"
    } finally { setIsSubmitting(false); setIsUploadingYearPhoto(false); }
  };

  const handleDelete = async (kind, id) => {
    try {
      const token = getStoredToken();
      if (kind === "brand") { await deleteBrand(token, id); loadBrands(); }
      else if (kind === "model") { await deleteModel(token, id); openBrand(selectedBrand); }
      else if (kind === "generation") { await deleteGeneration(token, id); openModel(selectedModel); }
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message); // e.g. the real 409 "products reference this" message
    } finally {
      setPendingDelete(null);
    }
  };

  // Brands and models can be reordered; years are always listed newest first.
  const handleMove = async (kind, id, direction) => {
    try {
      const token = getStoredToken();
      const keep = (fresh, prev) => fresh.map((f) => ({ ...(prev.find((p) => p.id === f.id) || {}), ...f }));      // the move answer has no counts (nor the Chinese name)
      if (kind === "brand") { const fresh = await moveBrand(token, id, direction); setBrands((prev) => keep(fresh, prev)); }
      else if (kind === "model") { const fresh = await moveModel(token, id, direction); setModels((prev) => keep(fresh, prev)); }
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleSaveEdit = async (values) => {
    const { kind, item } = pendingEdit;
    setIsSavingEdit(true);
    setErrorMessage(null);
    try {
      const token = getStoredToken();
      if (kind === "brand") { await updateBrand(token, item.id, values.name.trim(), values.nameAr.trim(), values.nameZh?.trim()); loadBrands(); }
      else if (kind === "model") { await updateModel(token, item.id, values.name.trim(), values.nameAr?.trim(), values.nameZh?.trim()); openBrand(selectedBrand); }
      else if (kind === "generation") { await updateGeneration(token, item.id, values.name.trim(), parseInt(values.yearStart, 10), values.yearEnd ? parseInt(values.yearEnd, 10) : undefined); openModel(selectedModel); }
      setPendingEdit(null);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Replace an existing brand's photo (brands always have one).
  const handleReplaceBrandPhoto = async (id, file) => {
    if (!file) return;
    setReplacingBrandPhotoId(id);
    setErrorMessage(null);
    try {
      const token = getStoredToken();
      const uploadResult = await uploadCatalogImage(token, file);
      await updateBrandPhoto(token, id, uploadResult.url);
      loadBrands();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setReplacingBrandPhotoId(null);
    }
  };

  // Add or replace the photo of an EXISTING year (how years created before the year photo existed get theirs).
  const handleReplaceYearPhoto = async (id, file) => {
    if (!file) return;
    setReplacingYearPhotoId(id);
    setErrorMessage(null);
    try {
      const token = getStoredToken();
      const uploadResult = await uploadCatalogImage(token, file);
      await updateGenerationPhoto(token, id, uploadResult.url);
      openModel(selectedModel);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setReplacingYearPhotoId(null);
    }
  };

  const breadcrumb = (
    <div style={{ display: "flex", alignItems: "center", gap: 6, ...body, fontSize: 12.5, color: C.muted, marginBottom: 14 }}>
      <span onClick={backToBrands} style={{ cursor: selectedBrand ? "pointer" : "default", fontWeight: selectedBrand ? 400 : 700, color: selectedBrand ? C.muted : C.ink }}>Brands</span>
      {selectedBrand && <>
        <ChevronRight size={12} />
        <span onClick={backToModels} style={{ cursor: selectedModel ? "pointer" : "default", fontWeight: selectedModel ? 400 : 700, color: selectedModel ? C.muted : C.ink }}>{selectedBrand.name}</span>
      </>}
      {selectedModel && <>
        <ChevronRight size={12} />
        <span style={{ fontWeight: 700, color: C.ink }}>{selectedModel.name}</span>
      </>}
    </div>
  );

  const fieldStyle = { ...body, flex: 1, minWidth: 160, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 12.5, color: C.ink, background: C.card, outline: "none" };
  const photoPicker = (file, preview, onSelect) => (
    <>
      <label style={{ ...body, display: "flex", alignItems: "center", gap: 6, border: `1px solid ${file ? C.line : C.red}`, borderRadius: 8, padding: "8px 11px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", color: C.ink, background: C.card }}>
        <ImagePlus size={14} />
        {file ? "Photo selected" : "Choose photo (required, at least 400 px)"}
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onSelect} style={{ display: "none" }} />
      </label>
      {preview && <img src={preview} alt="" style={{ width: 32, height: 32, borderRadius: 6, objectFit: "cover" }} />}
    </>
  );
  const addButton = (onClick, uploading) => (
    <button disabled={isSubmitting} onClick={onClick} style={{ ...body, display: "flex", alignItems: "center", gap: 5, padding: "8px 14px", borderRadius: 8, border: "none", background: isSubmitting ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 700, cursor: isSubmitting ? "default" : "pointer" }}>
      <Check size={13} /> {uploading ? "Uploading…" : "Add"}
    </button>
  );
  const arrows = (kind, id, isFirst, isLast) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <button onClick={() => handleMove(kind, id, "up")} disabled={isFirst} style={{ background: "none", border: "none", padding: 0, cursor: isFirst ? "default" : "pointer", opacity: isFirst ? 0.25 : 1 }} title="Move up"><ChevronUp size={13} color={C.ink} /></button>
      <button onClick={() => handleMove(kind, id, "down")} disabled={isLast} style={{ background: "none", border: "none", padding: 0, cursor: isLast ? "default" : "pointer", opacity: isLast ? 0.25 : 1 }} title="Move down"><ChevronDown size={13} color={C.ink} /></button>
    </div>
  );
  const rowStyle = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderBottom: `1px solid ${C.line}` };
  const mediaSrc = (url) => (url.startsWith("http") ? url : `${API_BASE_URL}${url}`);

  // Years are listed newest first.
  const sortedYears = [...years].sort((a, b) => b.yearStart - a.yearStart);

  // patch-vehicle-data-redesign: which step is open (0 Brand, 1 Model, 2 Year, 3 Version), the step bar, the search, the "..." menus, the card parts.
  const vdLevel = selectedYearEntry ? 3 : selectedModel ? 2 : selectedBrand ? 1 : 0;
  const yearText = (g) => (g ? (isSingleYearEntry(g) ? String(g.yearStart) : g.name) : "");
  const vdSteps = [
    { key: "brand", label: "Brand", value: selectedBrand ? selectedBrand.name : "Choose a brand", go: backToBrands },
    { key: "model", label: "Model", value: selectedModel ? selectedModel.name : selectedBrand ? "Choose a model" : "—", go: backToModels },
    { key: "year", label: "Year", value: selectedYearEntry ? yearText(selectedYearEntry) : selectedModel ? "Choose a year" : "—", go: backToYears },
    { key: "version", label: "Version", value: selectedYearEntry ? "Its versions" : "—", go: undefined },
  ];
  const vdQ = vdQuery.trim().toLowerCase();
  const vdMatch = (x) => !vdQ || [x.name, x.nameAr, x.nameZh].some((n) => n && String(n).toLowerCase().includes(vdQ));
  const vdShownBrands = brands.filter(vdMatch);
  const vdShownModels = models.filter(vdMatch);
  const vdListEmpty = vdLevel === 0 ? brands.length === 0 : vdLevel === 1 ? modelsLoaded && models.length === 0 : vdLevel === 2 ? yearsLoaded && sortedYears.length === 0 : false;
  const vdCard = { position: "relative", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: "0 2px 8px rgba(11,49,70,0.08)", display: "flex", flexDirection: "column", justifyContent: "space-between" };
  const vdEmpty = { ...body, gridColumn: "1 / -1", fontSize: 13, color: C.muted, textAlign: "center", padding: 28, border: `1px dashed ${C.lineStrong}`, borderRadius: 12 };
  const vdMenuItem = { ...body, display: "flex", alignItems: "center", gap: 9, width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 7, border: "none", background: "none", fontSize: 13, fontWeight: 700, color: C.ink, cursor: "pointer", textAlign: "left" };
  const vdLangInput = (tag, label, value, set, placeholder, rtl = false, width = null) => (
    <label style={{ display: "block", flex: width ? `0 0 ${width}px` : "1 1 180px", minWidth: 0 }}>
      <span style={{ ...body, display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 700, color: C.muted, marginBottom: 4 }}>
        <span style={{ ...mono, fontSize: 9.5, fontWeight: 800, color: "#fff", background: C.navy, borderRadius: 4, padding: "1px 5px" }}>{tag}</span>{label}
      </span>
      <input aria-label={label} value={value} onChange={(e) => set(e.target.value)} placeholder={placeholder} dir={rtl ? "rtl" : "ltr"} inputMode={tag === "YEAR" ? "numeric" : undefined}
        style={{ ...body, width: "100%", boxSizing: "border-box", height: 40, border: `1px solid ${C.line}`, borderRadius: 10, padding: "0 12px", fontSize: 13, color: C.ink, background: "#fff", outline: "none" }} />
    </label>
  );
  const vdMenu = (key, items, onPhoto = false) => (
    <>
      <button type="button" data-vd-menu="" onClick={(e) => { e.stopPropagation(); setVdMenuKey(vdMenuKey === key ? null : key); }} aria-label="Options" aria-haspopup="menu" aria-expanded={vdMenuKey === key}
        style={{ position: "absolute", right: 10, top: 10, width: 30, height: 30, borderRadius: 9, border: `1px solid ${C.line}`, background: vdMenuKey === key ? C.navy : onPhoto ? "rgba(255,255,255,0.95)" : "#fff", color: vdMenuKey === key ? "#fff" : C.ink, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, zIndex: 2 }}>
        <MoreHorizontal size={16} />
      </button>
      {vdMenuKey === key && (
        <div role="menu" data-vd-menu="" style={{ position: "absolute", right: 10, top: 46, zIndex: 30, minWidth: 190, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, boxShadow: "0 10px 28px rgba(7,32,47,0.18)", padding: 5 }}>
          {items.map((it, n) => (
            <React.Fragment key={it.label}>
              {it.danger && n > 0 && <div style={{ height: 1, background: C.line, margin: "4px 2px" }} />}
              {it.onFile ? (
                <label role="menuitem" style={vdMenuItem}>
                  {it.icon} {it.label}
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { setVdMenuKey(null); it.onFile(e.target.files?.[0]); }} style={{ display: "none" }} />
                </label>
              ) : (
                <button type="button" role="menuitem" onClick={() => { setVdMenuKey(null); it.onClick(); }} style={{ ...vdMenuItem, color: it.danger ? C.red : C.ink }}>{it.icon} {it.label}</button>
              )}
            </React.Fragment>
          ))}
        </div>
      )}
    </>
  );
  const vdFooter = (countText, warnText, move) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 12px", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh, borderRadius: "0 0 14px 14px" }}>
      <span style={{ ...body, fontSize: 12, fontWeight: 800, color: C.navy }}>{countText}</span>
      {warnText && <span style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.amberInk, background: C.amberBg, borderRadius: 999, padding: "2px 8px" }}>{warnText}</span>}
      {move && (
        <span style={{ marginLeft: "auto", display: "inline-flex", gap: 4 }}>
          {[["up", ChevronLeft, "Move earlier", move[2]], ["down", ChevronRight, "Move later", move[3]]].map(([dir, Icon, title, off]) => (
            <button key={dir} type="button" onClick={() => handleMove(move[0], move[1], dir)} disabled={off} title={title} aria-label={title}
              style={{ width: 26, height: 26, borderRadius: 7, border: `1px solid ${C.line}`, background: "#fff", cursor: off ? "default" : "pointer", opacity: off ? 0.3 : 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
              <Icon size={14} color={C.ink} />
            </button>
          ))}
        </span>
      )}
    </div>
  );

  if (loadState === "loading") {
    return <div><TopBar title="Vehicle Data" subtitle="Loading…" /><div style={{ padding: 24 }}><Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading…</div></Card></div></div>;
  }
  if (loadState === "error" && !selectedBrand) {
    return <div><TopBar title="Vehicle Data" subtitle="" /><div style={{ padding: 24 }}><Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>{errorMessage}</div></Card></div></div>;
  }

  return (
    <div>
      <TopBar title="Vehicle Data" subtitle="Add a vehicle step by step: Brand, Model, Year, then its Versions, by hand or by importing an Excel sheet. Names in English, Arabic and Chinese. Also the VIN decoder's own data tables" tabs={{ label: "Vehicle Data sections", tabs: VEHICLE_TABS.map(([id, label]) => ({ id, label })), activeId: activeTab, onSelect: setActiveTab }} />
      <div style={{ height: 24 }} />
      {activeTab === "brands" && (
        <div style={{ padding: "0 24px 24px" }}>
          {/* patch-vehicle-data-redesign: a step bar (Brand > Model > Year > Version), then the chosen step's page: a grid of cards, each with a "..." menu,
              a search on Brands and Models, and an "Add" form that opens from a button (and is open by itself when the list is empty). */}
          <div data-testid="vehicle-browser">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, borderRadius: 14, boxShadow: "0 6px 16px rgba(7,32,47,0.18)", marginBottom: 16, overflow: "hidden" }}>      {/* patch-vehicle-data-navy (view B): the step bar in navy */}
              {vdSteps.map((s, i) => {
                const state = i < vdLevel ? "done" : i === vdLevel ? "now" : "next";
                return (
                  <button key={s.key} type="button" onClick={state === "done" ? s.go : undefined} disabled={state !== "done"} aria-current={state === "now" ? "step" : undefined}
                    style={{ ...body, display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", border: "none", borderLeft: i ? "1px solid rgba(255,255,255,0.1)" : "none", background: state === "now" ? "rgba(249,179,23,0.14)" : "transparent", boxShadow: state === "now" ? `inset 0 -3px 0 ${C.signal}` : "none", cursor: state === "done" ? "pointer" : "default", textAlign: "left", minWidth: 0 }}>
                    <span style={{ width: 28, height: 28, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12.5, fontWeight: 800,
                      background: state === "done" ? C.gauge : state === "now" ? C.signal : "transparent", color: state === "done" ? "#fff" : state === "now" ? C.onSignal : C.onNavyMuted, border: state === "next" ? "1px solid rgba(255,255,255,0.3)" : "none" }}>
                      {state === "done" ? <Check size={14} /> : i + 1}
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>{s.label}</span>
                      <span style={{ display: "block", fontSize: 13.5, fontWeight: 800, color: state === "next" ? C.onNavyMuted : "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.value}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {errorMessage && !pendingEdit && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px", marginBottom: 14 }}>{errorMessage}</div>}

            {vdLevel < 3 && (
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
                <div>
                  <div style={{ ...disp, fontSize: 18, fontWeight: 800, color: C.ink }}>{vdLevel === 0 ? "Brands" : vdLevel === 1 ? `Models of ${selectedBrand.name}` : `Years of ${selectedBrand.name} ${selectedModel.name}`}</div>
                  <div style={{ ...body, fontSize: 12.5, color: C.muted, marginTop: 2 }}>
                    {vdLevel === 0 ? `${brands.length} ${brands.length === 1 ? "brand" : "brands"} · the order here is the order buyers see` : vdLevel === 1 ? `${models.length} ${models.length === 1 ? "model" : "models"} · the order here is the order buyers see` : `${sortedYears.length} ${sortedYears.length === 1 ? "year" : "years"} · newest first · open a year for its versions`}
                  </div>
                </div>
                <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 }}>
                  {vdLevel < 2 && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, height: 38, boxSizing: "border-box", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: "0 12px", width: 230 }}>
                      <Search size={14} color={C.muted} />
                      <input value={vdQuery} onChange={(e) => setVdQuery(e.target.value)} placeholder={vdLevel === 0 ? "Search brands…" : "Search models…"} aria-label={vdLevel === 0 ? "Search brands" : "Search models"} data-leap-plain="" style={{ ...body, fontSize: 12.5, border: "none", outline: "none", background: "none", width: "100%", color: C.ink }} />
                    </div>
                  )}
                  {!vdAddOpen && (
                    <button onClick={() => { setVdAddOpen(true); setErrorMessage(null); }} style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 38, padding: "0 16px", borderRadius: 10, border: `1px solid ${C.signalDark}`, background: C.signal, color: C.onSignal, fontSize: 13, fontWeight: 800, cursor: "pointer" }}>
                      <Plus size={15} /> {vdLevel === 0 ? "Add brand" : vdLevel === 1 ? "Add model" : "Add year"}
                    </button>
                  )}
                </div>
              </div>
            )}

            {vdLevel < 3 && (vdAddOpen || vdListEmpty) && (
              <div style={{ border: `1px solid ${C.signal}`, background: C.goldTint, borderRadius: 14, padding: 14, marginBottom: 16, boxShadow: `inset 4px 0 0 ${C.navy}` }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <span style={{ ...disp, fontSize: 14.5, fontWeight: 800, color: C.ink }}>{vdLevel === 0 ? "Add a brand" : vdLevel === 1 ? `Add a model to ${selectedBrand.name}` : `Add a year to ${selectedBrand.name} ${selectedModel.name}`}</span>
                  <span style={{ ...body, fontSize: 11.5, color: C.muted }}>{vdLevel === 0 ? "the name in English, Arabic and Chinese, and a logo (at least 400 px)" : vdLevel === 1 ? "the name in English, Arabic and Chinese" : "four English digits; the photos go on its versions"}</span>
                  {!vdListEmpty && <button onClick={() => { setVdAddOpen(false); setErrorMessage(null); }} style={{ ...body, marginLeft: "auto", background: "none", border: "none", color: C.muted, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Cancel</button>}
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
                  {vdLevel === 0 && <>
                    {vdLangInput("EN", "English name", newBrandName, setNewBrandName, "e.g. Nissan")}
                    {vdLangInput("AR", "Arabic name", newBrandNameAr, setNewBrandNameAr, "مثال: نيسان", true)}
                    {vdLangInput("中文", "Chinese name", newBrandNameZh, setNewBrandNameZh, "例如：日产")}
                    <label style={{ ...body, display: "flex", alignItems: "center", gap: 8, height: 40, boxSizing: "border-box", border: `1px dashed ${newBrandPhotoFile ? C.gauge : C.lineStrong}`, borderRadius: 10, padding: "0 12px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", color: C.ink, background: "#fff" }}>
                      {newBrandPhotoPreview ? <img src={newBrandPhotoPreview} alt="" style={{ width: 26, height: 26, borderRadius: 6, objectFit: "cover" }} /> : <ImagePlus size={15} color={C.muted} />}
                      {newBrandPhotoFile ? "Logo chosen" : "Choose logo"}
                      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleBrandPhotoSelect} style={{ display: "none" }} />
                    </label>
                    {addButton(handleAddBrand, isUploadingBrandPhoto)}
                  </>}
                  {vdLevel === 1 && <>
                    {vdLangInput("EN", "English name", newModelName, setNewModelName, "e.g. Camry")}
                    {vdLangInput("AR", "Arabic name", newModelNameAr, setNewModelNameAr, "مثال: كامري", true)}
                    {vdLangInput("中文", "Chinese name", newModelNameZh, setNewModelNameZh, "例如：凯美瑞")}
                    {addButton(handleAddModel, false)}
                  </>}
                  {vdLevel === 2 && <>
                    {vdLangInput("YEAR", "Year", newYear, setNewYear, "e.g. 2021", false, 160)}
                    {addButton(handleAddYear, false)}
                  </>}
                </div>
              </div>
            )}

            {vdLevel === 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 14 }}>
                {vdShownBrands.map((b) => {
                  const i = brands.findIndex((x) => x.id === b.id);
                  return (
                    <div key={b.id} data-testid="brand-card" style={vdCard}>
                      <div onClick={() => openBrand(b)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") openBrand(b); }} style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8, padding: "0 14px 12px", cursor: "pointer" }}>
                        <div aria-hidden="true" style={{ alignSelf: "stretch", margin: "0 -14px -38px", height: 62, borderRadius: "13px 13px 0 0", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }} />
                        <div style={{ width: 58, height: 58, borderRadius: 14, flexShrink: 0, position: "relative", background: "#fff", boxShadow: "0 4px 12px rgba(7,32,47,0.25)", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          {b.photoUrl ? <img src={mediaSrc(b.photoUrl)} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", opacity: replacingBrandPhotoId === b.id ? 0.4 : 1 }} /> : <ImagePlus size={18} color={C.muted} />}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ ...disp, fontSize: 15.5, fontWeight: 800, color: C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{b.name}</div>
                          <div style={{ ...body, fontSize: 12, color: C.muted, display: "flex", gap: 8, flexWrap: "wrap" }}>{b.nameAr && <span dir="rtl">{b.nameAr}</span>}{b.nameZh && <span>{b.nameZh}</span>}</div>
                        </div>
                      </div>
                      {vdMenu(`brand:${b.id}`, [
                        { label: "Edit names", icon: <Pencil size={14} color={C.torque} />, onClick: () => setPendingEdit({ kind: "brand", item: b }) },
                        { label: b.photoUrl ? "Replace logo" : "Add logo", icon: <ImagePlus size={14} color={C.navy} />, onFile: (file) => handleReplaceBrandPhoto(b.id, file) },
                        { label: "Delete", danger: true, icon: <X size={14} color={C.red} />, onClick: () => setPendingDelete({ kind: "brand", id: b.id, label: b.name }) },
                      ])}
                      {vdFooter(b.modelCount === undefined ? "" : `${b.modelCount} ${b.modelCount === 1 ? "model" : "models"}`, !b.photoUrl && "No logo yet", vdQuery ? null : ["brand", b.id, i === 0, i === brands.length - 1])}
                    </div>
                  );
                })}
                {vdQuery && vdShownBrands.length === 0 && <div style={vdEmpty}>No brand matches “{vdQuery}”.</div>}
              </div>
            )}

            {vdLevel === 1 && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 14 }}>
                {vdShownModels.map((m) => {
                  const i = models.findIndex((x) => x.id === m.id);
                  return (
                    <div key={m.id} data-testid="model-card" style={vdCard}>
                      <div onClick={() => openModel(m)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") openModel(m); }} style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8, padding: "0 14px 12px", cursor: "pointer" }}>
                        <div aria-hidden="true" style={{ alignSelf: "stretch", margin: "0 -14px -38px", height: 62, borderRadius: "13px 13px 0 0", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }} />
                        <div style={{ width: 58, height: 58, borderRadius: 14, flexShrink: 0, position: "relative", background: "#fff", boxShadow: "0 4px 12px rgba(7,32,47,0.25)", color: C.navy, display: "flex", alignItems: "center", justifyContent: "center", ...disp, fontSize: 22, fontWeight: 800 }}>{(m.name || "?").trim().charAt(0).toUpperCase()}</div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ ...disp, fontSize: 15.5, fontWeight: 800, color: C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.name}</div>
                          <div style={{ ...body, fontSize: 12, color: C.muted, display: "flex", gap: 8, flexWrap: "wrap" }}>{m.nameAr && <span dir="rtl">{m.nameAr}</span>}{m.nameZh && <span>{m.nameZh}</span>}</div>
                        </div>
                      </div>
                      {vdMenu(`model:${m.id}`, [
                        { label: "Edit names", icon: <Pencil size={14} color={C.torque} />, onClick: () => setPendingEdit({ kind: "model", item: m }) },
                        { label: "Delete", danger: true, icon: <X size={14} color={C.red} />, onClick: () => setPendingDelete({ kind: "model", id: m.id, label: m.name }) },
                      ])}
                      {vdFooter(m.yearCount === undefined ? "" : `${m.yearCount} ${m.yearCount === 1 ? "year" : "years"}`, null, vdQuery ? null : ["model", m.id, i === 0, i === models.length - 1])}
                    </div>
                  );
                })}
                {vdQuery && vdShownModels.length === 0 && <div style={vdEmpty}>No model matches “{vdQuery}”.</div>}
              </div>
            )}

            {vdLevel === 2 && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 14 }}>
                {sortedYears.map((g) => {
                  const single = isSingleYearEntry(g);
                  return (
                    <div key={g.id} data-testid="year-card" style={vdCard}>
                      <div onClick={() => openYear(g)} role="button" tabIndex={0} aria-label={`Versions of ${g.name}`} onKeyDown={(e) => { if (e.key === "Enter") openYear(g); }} style={{ cursor: "pointer" }}>
                        <div style={{ position: "relative", aspectRatio: "16 / 9", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, borderRadius: "13px 13px 0 0", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", borderBottom: `3px solid ${C.signal}` }}>
                          {g.photoUrl ? <img src={mediaSrc(g.photoUrl)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <ImagePlus size={22} color={C.onNavyMuted} />}
                          <span style={{ ...mono, position: "absolute", left: 10, bottom: 8, fontSize: 20, fontWeight: 800, color: "#fff", textShadow: "0 1px 6px rgba(0,0,0,0.55)" }}>{single ? g.yearStart : g.name}</span>
                        </div>
                        <div style={{ padding: single ? 0 : "10px 12px 2px" }}>
                          {!single && <div style={{ ...body, fontSize: 11.5, color: C.muted }}>{g.yearStart} to {g.yearEnd || "present"} <span style={{ fontSize: 10.5, fontWeight: 700, color: "#4B5563", background: "#EEF0F3", borderRadius: 999, padding: "1px 7px", marginLeft: 4 }}>Older entry</span></div>}
                        </div>
                      </div>
                      {vdMenu(`year:${g.id}`, [
                        { label: "Open versions", icon: <ChevronRight size={14} color={C.navy} />, onClick: () => openYear(g) },
                        ...(single ? [] : [{ label: "Edit this older entry", icon: <Pencil size={14} color={C.torque} />, onClick: () => setPendingEdit({ kind: "generation", item: g }) }]),
                        { label: "Delete", danger: true, icon: <X size={14} color={C.red} />, onClick: () => setPendingDelete({ kind: "generation", id: g.id, label: g.name }) },
                      ], true)}
                      {vdFooter(g.versionCount === undefined ? "" : `${g.versionCount} ${g.versionCount === 1 ? "version" : "versions"}`, g.versionCount === 0 ? "No versions yet" : g.versionsWithoutPhoto > 0 ? `${g.versionsWithoutPhoto} without photo` : null, null)}
                    </div>
                  );
                })}
              </div>
            )}

            {vdLevel === 3 && (
              <VehicleVersionsPage generation={selectedYearEntry} carLabel={`${selectedBrand.name} ${selectedModel.name} ${isSingleYearEntry(selectedYearEntry) ? selectedYearEntry.yearStart : selectedYearEntry.name}`} onSessionExpired={onSessionExpired} onChanged={() => openModel(selectedModel, true)} />
            )}
          </div>
        </div>
      )}
      <ConfirmDialog
        isOpen={!!pendingDelete}
        title={`Delete "${pendingDelete?.label}"?`}
        onConfirm={() => handleDelete(pendingDelete.kind, pendingDelete.id)}
        onCancel={() => setPendingDelete(null)}
      />
      <EditDialog
        isOpen={!!pendingEdit}
        title={`Edit "${pendingEdit?.item?.name}"`}
        fields={pendingEdit ? (
          pendingEdit.kind === "brand" ? [
            { key: "name", label: "Name", value: pendingEdit.item.name },
            { key: "nameAr", label: "Arabic name", value: pendingEdit.item.nameAr, dir: "rtl" },
            { key: "nameZh", label: "Supplier's name (original language)", value: pendingEdit.item.nameZh || "" },
          ] : pendingEdit.kind === "model" ? [
            { key: "name", label: "Name", value: pendingEdit.item.name },
            { key: "nameAr", label: "Arabic name (required)", value: pendingEdit.item.nameAr, dir: "rtl" },
            { key: "nameZh", label: "Supplier's name (original language)", value: pendingEdit.item.nameZh || "" },
          ] : [
            { key: "name", label: "Name", value: pendingEdit.item.name },
            { key: "yearStart", label: "Start year", value: pendingEdit.item.yearStart, type: "number" },
            { key: "yearEnd", label: "End year (optional)", value: pendingEdit.item.yearEnd, type: "number" },
          ]
        ) : []}
        onSave={handleSaveEdit}
        onCancel={() => setPendingEdit(null)}
        errorMessage={errorMessage}
        isSaving={isSavingEdit}
      />
      {activeTab === "import" && (
        <div style={{ padding: "0 24px 24px" }}>
          <VehicleImportPanel onSessionExpired={onSessionExpired} onGoToBrands={() => setActiveTab("brands")} />
        </div>
      )}
      {activeTab === "export" && (
        <div style={{ padding: "0 24px 24px" }}>
          <VehicleExportPanel onSessionExpired={onSessionExpired} />
        </div>
      )}
      {activeTab === "wmi" && (
        <div style={{ padding: "0 24px 24px" }}>
          <VinWmiCodesSettings onSessionExpired={onSessionExpired} />
        </div>
      )}
      {activeTab === "patterns" && (
        <div style={{ padding: "0 24px 24px" }}>
          <VinModelPatternsSettings onSessionExpired={onSessionExpired} />
        </div>
      )}
    </div>
  );
}

// Real, admin-only management of hub locations — create/remove regional
// inspection hubs. Simpler than Vehicle Data (no drill-down levels), but
// the same real-data-with-real-protection pattern: deleting a hub that
// real staff accounts or shipments reference is refused, not silently
// allowed or a raw DB error.
// Real hub workload/capacity dashboard (migration 042). "In-hub
// workload" is deliberately every real stage BEFORE shipped_to_buyer
// plus flagged -- once shipped to the buyer, a real shipment has
// physically left the hub and isn't really part of its active
// workload anymore, even though the row isn't deleted.
function HubWorkloadSection({ onSessionExpired }) {
  const [workload, setWorkload] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState("");

  const load = () => {
    setLoadState("loading");
    fetchHubWorkload(getStoredToken())
      .then((data) => { setWorkload(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => fetchHubWorkload(getStoredToken()).then(setIfChanged(setWorkload)), { enabled: loadState === "ready" });

  const handleSaveCapacity = async (hubId) => {
    const value = parseInt(editValue, 10);
    if (!Number.isInteger(value) || value <= 0) {
      setErrorMessage("Capacity must be a positive whole number.");
      return;
    }
    try {
      await updateHubCapacity(getStoredToken(), hubId, value);
      setEditingId(null);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  // patch-hubs-redesign: totals on top, then one card per hub: how full it is today (a big number and a bar), the capacity with its edit,
  // and how many shipments are at each stage as small tiles.
  const loadColor = (p) => (p >= 100 ? C.red : p >= 75 ? C.amber : C.gauge);
  const stageName = (stage) => stage.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase());
  const totalLoad = workload.reduce((n, h) => n + (Number(h.totalWorkload) || 0), 0);
  const totalCap = workload.reduce((n, h) => n + (Number(h.dailyCapacity) || 0), 0);
  const overall = totalCap ? Math.round((totalLoad / totalCap) * 100) : 0;
  // patch-hubs-navy (mockup A): navy tiles and navy hub cards
  const tile = (value, label, color) => (
    <div key={label} style={{ background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 14, padding: "11px 16px", boxShadow: "0 6px 16px rgba(7,32,47,0.18)" }}>
      <div style={{ ...mono, fontSize: 22, fontWeight: 800, color: color ? (color === C.red ? "#FF8A7A" : color === C.gauge ? "#6FD39A" : C.signal) : "#fff" }}>{value}</div>
      <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>{label}</div>
    </div>
  );
  return (
    <div data-testid="hub-workload" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading…</div>}
      {loadState === "error" && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px" }}>{errorMessage}</div>}
      {loadState === "ready" && (
        <>
          {errorMessage && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px" }}>{errorMessage}</div>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
            {tile(workload.length, workload.length === 1 ? "hub" : "hubs")}
            {tile(totalLoad.toLocaleString(), "shipments in the hubs now")}
            {tile(totalCap.toLocaleString(), "daily capacity, all hubs")}
            {tile(`${overall}%`, "used overall", loadColor(overall))}
          </div>
          {workload.length === 0 && <div style={{ ...body, fontSize: 13, color: C.muted, textAlign: "center", padding: 28, border: `1px dashed ${C.lineStrong}`, borderRadius: 12, background: "#fff" }}>No hubs yet. Add one in the “Add hub” tab.</div>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: 16 }}>
            {workload.map((h) => {
              const color = loadColor(h.utilizationPercent);
              return (
                <div key={h.id} data-testid="hub-workload-card" style={{ background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, color: "#fff", borderRadius: 14, boxShadow: "0 1px 3px rgba(11,49,70,0.12), 0 3px 6px rgba(11,49,70,0.2), 0 10px 24px rgba(11,49,70,0.18)", overflow: "hidden" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px 4px" }}>
                    <span style={{ width: 40, height: 40, borderRadius: 11, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Warehouse size={19} color={C.navy} /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ ...disp, fontWeight: 800, fontSize: 15, color: "#fff" }}>{h.name}</div>
                      <div style={{ ...body, fontSize: 12, color: C.onNavyMuted }}>{h.region}</div>
                    </div>
                    <span style={{ ...mono, fontSize: 24, fontWeight: 800, color: h.utilizationPercent >= 100 ? "#FF8A7A" : h.utilizationPercent >= 75 ? C.signal : "#6FD39A" }}>{h.utilizationPercent}%</span>
                  </div>
                  <div style={{ padding: "8px 16px 14px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <span style={{ ...body, fontSize: 12.5, color: C.onNavyMuted }}>
                        <b style={{ ...mono, fontSize: 14, color: h.utilizationPercent >= 100 ? "#FF8A7A" : h.utilizationPercent >= 75 ? C.signal : "#6FD39A" }}>{h.totalWorkload}</b> of <b style={{ ...mono, fontSize: 14, color: "#fff" }}>{h.dailyCapacity}</b> a day
                      </span>
                      <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6 }}>
                        {editingId === h.id ? (
                          <>
                            <input
                              type="number"
                              aria-label={`Daily capacity of ${h.name}`}
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              style={{ ...body, width: 80, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.1)", color: "#fff", borderRadius: 8, padding: "4px 8px", fontSize: 12.5, minHeight: 0, height: 32 }}
                            />
                            <button onClick={() => handleSaveCapacity(h.id)} style={{ ...body, fontSize: 12, fontWeight: 800, color: C.onSignal, background: C.signal, border: "none", borderRadius: 8, padding: "0 12px", height: 32, cursor: "pointer" }}>Save</button>
                            <button onClick={() => setEditingId(null)} style={{ ...body, fontSize: 12, fontWeight: 700, color: "#fff", background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 8, padding: "0 10px", height: 32, cursor: "pointer" }}>Cancel</button>
                          </>
                        ) : (
                          <button onClick={() => { setEditingId(h.id); setEditValue(String(h.dailyCapacity)); }} style={{ ...body, display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: "#fff", background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 8, padding: "0 10px", height: 32, cursor: "pointer" }}><Pencil size={12} color={C.signal} /> Edit capacity</button>
                        )}
                      </span>
                    </div>
                    <div style={{ height: 8, borderRadius: 4, background: "rgba(255,255,255,0.12)", overflow: "hidden", marginTop: 10 }}>
                      <div style={{ height: "100%", width: `${Math.min(h.utilizationPercent, 100)}%`, background: h.utilizationPercent >= 100 ? "#FF8A7A" : h.utilizationPercent >= 75 ? C.signal : "#6FD39A", borderRadius: 4 }} />
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(92px, 1fr))", gap: 8, marginTop: 14 }}>
                      {Object.entries(h.stageCounts).map(([stage, count]) => (
                        <div key={stage} style={{ background: stage === "flagged" && count > 0 ? "rgba(192,57,43,0.25)" : "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, padding: "7px 9px" }}>
                          <div style={{ ...mono, fontSize: 16, fontWeight: 800, color: count > 0 ? (stage === "flagged" ? "#FF8A7A" : "#fff") : "#7F97A8" }}>{count}</div>
                          <div style={{ ...body, fontSize: 10.5, fontWeight: 700, color: C.onNavyMuted }}>{stageName(stage)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

// Real, deliberately simple duration formatter -- no library needed
// for "2h 15m" / "45s" style output.
function formatDuration(seconds) {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return remMinutes > 0 ? `${hours}h ${remMinutes}m` : `${hours}h`;
}

// Real hub performance metrics (no new migration needed -- built
// entirely on hub_shipment_events' existing timestamps from migration
// 011, same as supplier analytics; see services/api/db/README.md's
// migration table) -- average time per real stage transition, for
// every real hub. See services/api/src/modules/hub/routes.js's
// GET /hub/performance for the full real design, including why
// 'flagged' events are excluded from this real, linear-stage calculation.
function HubPerformanceSection({ onSessionExpired }) {
  const [performance, setPerformance] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    fetchHubPerformance(getStoredToken())
      .then((data) => { setPerformance(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => fetchHubPerformance(getStoredToken()).then(setIfChanged(setPerformance)), { enabled: loadState === "ready" });

  const stages = [
    { key: "toOpened", label: "Received → Opened" },
    { key: "toInspected", label: "Opened → Inspected" },
    { key: "toPacked", label: "Inspected → Packed" },
    { key: "toShippedToBuyer", label: "Packed → Shipped" },
  ];

  // patch-hubs-redesign: one card per hub with its four stages in a row (the average time and how many shipments it is based on),
  // the slowest stage marked, and the whole time from received to shipped.
  return (
    <div data-testid="hub-performance" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ ...body, fontSize: 12.5, color: C.muted }}>The average time a shipment spends between two steps in each hub. The slowest step is marked; “n” is how many shipments the average is based on.</div>
      {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading…</div>}
      {loadState === "error" && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px" }}>{errorMessage}</div>}
      {loadState === "ready" && performance.length === 0 && <div style={{ ...body, fontSize: 13, color: C.muted, textAlign: "center", padding: 28, border: `1px dashed ${C.lineStrong}`, borderRadius: 12, background: "#fff" }}>No hubs yet.</div>}
      {loadState === "ready" && performance.map((h) => {
        const times = stages.map((s) => (h.stageTimes[s.key] ? h.stageTimes[s.key].avgSeconds : null));
        const known = times.filter((t) => t !== null);
        const slowest = known.length > 1 ? Math.max(...known) : null;
        const total = known.length === stages.length ? known.reduce((a, b) => a + b, 0) : null;
        return (
          <div key={h.id} style={{ background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, color: "#fff", borderRadius: 14, boxShadow: "0 1px 3px rgba(11,49,70,0.12), 0 3px 6px rgba(11,49,70,0.2), 0 10px 24px rgba(11,49,70,0.18)", padding: 16 }}>      {/* patch-hubs-navy */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
              <span style={{ width: 34, height: 34, borderRadius: 10, background: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Warehouse size={17} color={C.navy} /></span>
              <span style={{ ...disp, fontSize: 15, fontWeight: 800, color: "#fff" }}>{h.name}</span>
              <span style={{ ...body, marginLeft: "auto", fontSize: 12.5, color: C.onNavyMuted }}>Received → shipped: <b style={{ ...mono, color: C.signal, fontSize: 15 }}>{total === null ? "—" : formatDuration(total)}</b></span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))`, gap: 14 }}>
              {stages.map((s, i) => {
                const st = h.stageTimes[s.key];
                const isSlow = st && slowest !== null && st.avgSeconds === slowest;
                return (
                  <div key={s.key} style={{ position: "relative", borderRadius: 12, padding: "10px 12px", background: isSlow ? "rgba(249,179,23,0.16)" : "rgba(255,255,255,0.07)", border: `1px solid ${isSlow ? "rgba(249,179,23,0.55)" : "rgba(255,255,255,0.1)"}` }}>
                    <div style={{ ...body, fontSize: 11, fontWeight: 800, color: C.onNavyMuted }}>{s.label}</div>
                    <div style={{ ...mono, fontSize: 19, fontWeight: 800, color: st ? (isSlow ? C.signal : "#fff") : "#7F97A8", marginTop: 3 }}>{st ? formatDuration(st.avgSeconds) : "—"}</div>
                    <div style={{ ...body, fontSize: 10.5, color: C.onNavyMuted }}>{st ? `n=${st.sampleCount}` : "no shipments yet"}{isSlow ? " · slowest" : ""}</div>
                    {i < stages.length - 1 && <span aria-hidden="true" style={{ position: "absolute", right: -8, top: "50%", transform: "translateY(-50%)", zIndex: 1, width: 18, height: 18, right: -11, borderRadius: "50%", background: C.signal, border: "none", display: "flex", alignItems: "center", justifyContent: "center" }}><ChevronRight size={11} color={C.navy} /></span>}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Hub staff accounts (migration 089) -- who can log in to the hub portal / hub
// app, and which hub they belong to. See services/api/src/modules/hub-staff/
// routes.js for the rules: staff are DISABLED (never deleted, since every
// shipment event points at who did it), a disabled person is refused on their
// very next request, and the server generates the temporary password -- it is
// returned once and shown once, here.
function HubStaffSection({ hubs, onSessionExpired }) {
  const [staff, setStaff] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [dialog, setDialog] = useState(null);   // { mode: "add" } | { mode: "edit", member }
  const [dialogError, setDialogError] = useState(null);
  const [confirm, setConfirm] = useState(null); // { action: "disable" | "enable" | "reset", member }
  const [reveal, setReveal] = useState(null);   // { member, temporaryPassword, reason: "created" | "reset" }
  const [copyState, setCopyState] = useState(null); // null | "copied" | "failed"
  const [isSaving, setIsSaving] = useState(false);

  const load = () => {
    fetchHubStaff(getStoredToken())
      .then((data) => { setStaff(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  // EditDialog resets its form whenever `fields` changes identity, so these MUST be
  // memoised -- a fresh array every render would wipe what the person is typing.
  const hubOptions = React.useMemo(() => hubs.map((h) => ({ value: h.id, label: h.name })), [hubs]);
  const dialogFields = React.useMemo(() => {
    if (!dialog) return null;
    if (dialog.mode === "add") {
      return [
        { key: "name", label: "Full name", value: "" },
        { key: "email", label: "Email (they log in with this)", value: "", type: "email" },
        { key: "hubId", label: "Hub", value: "", options: hubOptions, placeholder: "Choose a hub…" },
      ];
    }
    return [
      { key: "name", label: "Full name", value: dialog.member.name || "" },
      { key: "hubId", label: "Hub", value: dialog.member.hubId || "", options: hubOptions, placeholder: "Choose a hub…" },
    ];
  }, [dialog, hubOptions]);

  const handleSaveDialog = async (values) => {
    setIsSaving(true);
    setDialogError(null);
    try {
      if (dialog.mode === "add") {
        const result = await createHubStaff(getStoredToken(), {
          email: (values.email || "").trim(), name: (values.name || "").trim(), hubId: values.hubId,
        });
        setDialog(null);
        setCopyState(null);
        setReveal({ member: result.staff, temporaryPassword: result.temporaryPassword, reason: "created" });
      } else {
        await updateHubStaff(getStoredToken(), dialog.member.id, { name: (values.name || "").trim(), hubId: values.hubId });
        setDialog(null);
      }
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setDialogError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirm = async () => {
    const { action, member } = confirm;
    setConfirm(null);
    setErrorMessage(null);
    try {
      if (action === "reset") {
        const result = await resetHubStaffPassword(getStoredToken(), member.id);
        setCopyState(null);
        setReveal({ member, temporaryPassword: result.temporaryPassword, reason: "reset" });
      } else {
        await setHubStaffDisabled(getStoredToken(), member.id, action === "disable");
      }
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(reveal.temporaryPassword);
      setCopyState("copied");
    } catch {
      // e.g. a plain-http page on a LAN address has no clipboard API -- the password
      // is still selectable, so say so instead of failing silently.
      setCopyState("failed");
    }
  };

  const CONFIRM_TEXT = {
    disable: (m) => ({ title: `Disable ${m.name}?`, label: "Disable", message: "They'll be logged out immediately and can't log in until you enable them again. Their past work stays on record." }),
    enable: (m) => ({ title: `Enable ${m.name}?`, label: "Enable", message: "They'll be able to log in again with their current password." }),
    reset: (m) => ({ title: `Reset ${m.name}'s password?`, label: "Reset password", message: "A new temporary password will be shown once. Their current password stops working immediately." }),
  };
  const confirmText = confirm ? CONFIRM_TEXT[confirm.action](confirm.member) : null;

  const smallBtn = { ...body, fontSize: 11.5, fontWeight: 600, padding: "5px 10px", borderRadius: 7, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, cursor: "pointer" };
  // patch-hubs-navy: a hub filter and a search over the staff; the table's header in navy
  const [staffHub, setStaffHub] = useState("");
  const [staffQ, setStaffQ] = useState("");
  const sq = staffQ.trim().toLowerCase();
  const shownStaff = staff.filter((m) => (!staffHub || String(m.hubId) === staffHub) && (!sq || [m.name, m.email, m.hubName].some((v) => v && String(v).toLowerCase().includes(sq))));
  const nth = (label, align = "left") => <th style={{ ...body, textAlign: align, background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", padding: "9px 12px", whiteSpace: "nowrap" }}>{label}</th>;
  const fld = { ...body, height: 34, boxSizing: "border-box", border: `1px solid ${C.line}`, borderRadius: 9, padding: "0 10px", fontSize: 12.5, background: "#fff", color: C.ink };

  return (
    <Card
      title="Hub staff"
      action={
        <button
          onClick={() => { setDialogError(null); setDialog({ mode: "add" }); }}
          disabled={hubs.length === 0}
          title={hubs.length === 0 ? "Create a hub first" : undefined}
          style={{ ...body, display: "flex", alignItems: "center", gap: 5, padding: "7px 13px", borderRadius: 8, border: "none", background: C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 700, cursor: hubs.length === 0 ? "not-allowed" : "pointer", opacity: hubs.length === 0 ? 0.5 : 1 }}
        >
          <Plus size={13} /> Add staff
        </button>
      }
    >
      <div style={{ padding: 16 }}>
        {/* patch-hubs-redesign: the counts, then the people with their initials and their hub */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", margin: "0 0 14px" }}>
          <p style={{ ...body, fontSize: 12.5, color: C.muted, margin: 0, flex: "1 1 300px" }}>
            People who can log in to the hub portal and hub app. Each belongs to one hub and sees only that hub&apos;s shipments.
          </p>
          {loadState === "ready" && staff.length > 0 && (
            <span style={{ display: "inline-flex", gap: 8 }}>
              <span style={{ ...body, fontSize: 12, fontWeight: 800, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 999, padding: "4px 11px" }}>{staff.filter((m) => !m.isDisabled).length} active</span>
              <span style={{ ...body, fontSize: 12, fontWeight: 800, color: C.muted, background: "#EEEFF1", borderRadius: 999, padding: "4px 11px" }}>{staff.filter((m) => m.isDisabled).length} disabled</span>
              <span style={{ ...body, fontSize: 12, fontWeight: 800, color: C.torqueInk, background: C.torqueBg, borderRadius: 999, padding: "4px 11px" }}>{new Set(staff.map((m) => m.hubId).filter(Boolean)).size} hubs</span>
            </span>
          )}
        </div>
        {errorMessage && <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 12 }}>{errorMessage}</div>}
        {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading…</div>}
        {loadState === "ready" && staff.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>No hub staff yet. Use “Add staff” to create the first login.</div>}
        {loadState === "ready" && staff.length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "0 0 10px" }}>
            <select value={staffHub} onChange={(e) => setStaffHub(e.target.value)} aria-label="Hub" style={fld}>
              <option value="">All hubs</option>
              {hubs.map((h) => <option key={h.id} value={String(h.id)}>{h.name}</option>)}
            </select>
            <input value={staffQ} onChange={(e) => setStaffQ(e.target.value)} placeholder="🔎 Search name, email or hub…" aria-label="Search staff" style={{ ...fld, width: 240 }} />
            {(staffHub || sq) && <span style={{ ...body, fontSize: 12, color: C.muted, alignSelf: "center" }}>{shownStaff.length} of {staff.length}</span>}
          </div>
        )}
        {loadState === "ready" && staff.length > 0 && (
          <div style={{ borderRadius: 10, overflow: "hidden", border: `1px solid ${C.line}` }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>{nth("Name")}{nth("Hub")}{nth("Status")}{nth("Two-step")}{nth("Last activity")}{nth("Actions", "right")}</tr>
            </thead>
            <tbody>
              {shownStaff.length === 0 && <tr><td colSpan={6} style={{ ...body, textAlign: "center", color: C.muted, fontSize: 12.5, padding: 20 }}>Nobody matches.</td></tr>}
              {shownStaff.map((m) => (
                <tr key={m.id} style={{ opacity: m.isDisabled ? 0.6 : 1 }}>
                  <Td>
                    <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      {m.avatarUrl ? <img src={/^https?:/.test(m.avatarUrl) ? m.avatarUrl : `${API_BASE_URL}${m.avatarUrl}`} alt="" style={{ width: 34, height: 34, borderRadius: "50%", objectFit: "cover", flexShrink: 0, opacity: m.isDisabled ? 0.6 : 1 }} /> : (      // patch-flags-simple: their photo
                      <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 10, background: m.isDisabled ? "#EEEFF1" : C.navy, color: m.isDisabled ? C.muted : C.signal, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, flexShrink: 0 }}>{String(m.name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("")}</span>
                      )}
                      <span>
                        <div style={{ fontWeight: 700 }}>{m.name}</div>
                        <div style={{ fontSize: 11.5, color: C.muted }}>{m.email}</div>
                      </span>
                    </span>
                  </Td>
                  <Td>{m.hubName ? <span style={{ ...body, display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: C.ink, background: C.surfaceHigh, border: `1px solid ${C.line}`, borderRadius: 999, padding: "3px 10px" }}><Warehouse size={12} color={C.navy} />{m.hubName}</span> : "—"}</Td>
                  <Td>
                    <span style={{ ...body, fontSize: 11, fontWeight: 700, padding: "3px 8px", borderRadius: 6, background: m.isDisabled ? C.redBg : C.gaugeBg, color: m.isDisabled ? C.red : C.gauge }}>
                      {m.isDisabled ? "Disabled" : "Active"}
                    </span>
                  </Td>
                  <Td><TwoStepPill on={m.twoFactorEnabled} /></Td>      {/* patch-two-step-help */}
                  <Td style={{ color: C.muted, fontSize: 12 }}>{m.lastActivityAt ? new Date(m.lastActivityAt).toLocaleString() : "No activity yet"}</Td>
                  <Td align="right">
                    <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
                      <button style={smallBtn} onClick={() => { setDialogError(null); setDialog({ mode: "edit", member: m }); }}>Edit</button>
                      {m.twoFactorEnabled && <ResetTwoStepButton account={{ id: m.id, name: m.name, email: m.email, role: "hub_staff", company: m.hubName }} onDone={load} onSessionExpired={onSessionExpired} style={{ ...smallBtn, color: C.red }} />}      {/* patch-two-step-help */}
                      <button style={smallBtn} onClick={() => setConfirm({ action: "reset", member: m })}>Reset password</button>
                      <button
                        style={{ ...smallBtn, color: m.isDisabled ? C.gauge : C.red }}
                        onClick={() => setConfirm({ action: m.isDisabled ? "enable" : "disable", member: m })}
                      >
                        {m.isDisabled ? "Enable" : "Disable"}
                      </button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>

      <EditDialog
        isOpen={Boolean(dialog)}
        title={dialog?.mode === "add" ? "Add hub staff" : "Edit hub staff"}
        fields={dialogFields}
        onSave={handleSaveDialog}
        onCancel={() => setDialog(null)}
        errorMessage={dialogError}
        isSaving={isSaving}
      />

      <ConfirmDialog
        isOpen={Boolean(confirm)}
        title={confirmText?.title}
        message={confirmText?.message}
        confirmLabel={confirmText?.label}
        onConfirm={handleConfirm}
        onCancel={() => setConfirm(null)}
      />

      {reveal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(7,32,47,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
          <div role="dialog" aria-label="Temporary password" style={{ background: "#fff", borderRadius: 12, padding: 20, maxWidth: 380, width: "90%", boxShadow: "0 12px 32px rgba(0,0,0,0.2)" }}>
            <p style={{ ...disp, fontSize: 15, fontWeight: 700, color: C.ink, margin: "0 0 6px" }}>
              {reveal.reason === "created" ? "Account created" : "Password reset"} — {reveal.member.name}
            </p>
            <p style={{ ...body, fontSize: 12.5, color: C.muted, margin: "0 0 12px" }}>
              Give them this temporary password and their login email (<strong>{reveal.member.email}</strong>). Share it privately.
              {reveal.reason === "reset" && " Their old password no longer works."}
              {" They will be asked to choose their own password the first time they sign in to the hub portal."}
            </p>
            <div style={{ ...mono, fontSize: 18, fontWeight: 700, letterSpacing: "0.04em", color: C.ink, background: C.canvas, border: `1px dashed ${C.line}`, borderRadius: 8, padding: "12px 14px", textAlign: "center", userSelect: "all" }}>
              {reveal.temporaryPassword}
            </div>
            <p style={{ ...body, fontSize: 11.5, color: C.amber, margin: "10px 0 14px" }}>
              This is the only time it is shown. If it's lost, use “Reset password” to make a new one.
            </p>
            {copyState === "failed" && <p style={{ ...body, fontSize: 11.5, color: C.red, margin: "0 0 10px" }}>Couldn&apos;t copy automatically — select the password above and copy it by hand.</p>}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button onClick={copyPassword} style={smallBtn}>{copyState === "copied" ? "Copied ✓" : "Copy password"}</button>
              <button onClick={() => setReveal(null)} style={{ ...body, fontSize: 12.5, fontWeight: 700, padding: "7px 14px", borderRadius: 8, border: "none", background: C.navy, color: "#fff", cursor: "pointer" }}>Done</button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

const HUB_TABS = [
  ["workload", "Hub workload & capacity"], ["performance", "Hub performance — average time per stage"], ["hubs", "Add hub"], ["staff", "Add hub staff"],
];
function HubsPage({ onSessionExpired }) {
  const [tab, setTab] = useState("workload");
  const [hubs, setHubs] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [newName, setNewName] = useState("");
  const [newRegion, setNewRegion] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingHubDelete, setPendingHubDelete] = useState(null);      // patch-hubs-redesign: the hub whose Delete asks "Delete X?"
  const [hubLoad, setHubLoad] = useState({});      // patch-hubs-navy: how many shipments each hub has now (from the workload numbers)
  useEffect(() => {
    if (tab !== "hubs") return;
    fetchHubWorkload(getStoredToken()).then((w) => setHubLoad(Object.fromEntries((Array.isArray(w) ? w : []).map((h) => [h.id, h.totalWorkload])))).catch(() => {});
  }, [tab, hubs.length]);

  const load = () => {
    setLoadState("loading");
    fetchHubLocations().then((h) => { setHubs(h); setLoadState("ready"); }).catch((e) => { setErrorMessage(e.message); setLoadState("error"); });
  };
  useEffect(load, []);

  const handleAdd = async () => {
    if (!newName.trim() || !newRegion.trim()) {
      setErrorMessage("Name and region are required.");
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await createHubLocation(getStoredToken(), newName.trim(), newRegion.trim(), newAddress.trim() || undefined);
      setNewName(""); setNewRegion(""); setNewAddress("");
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteHubLocation(getStoredToken(), id);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message); // e.g. the real 409 "staff/shipments reference this" message
    }
  };

  return (
    <div>
      <TopBar title="Inspection Hubs" subtitle="Regional facilities between suppliers and buyers — receive, inspect, pack, ship"
        tabs={{ label: "Hubs", tabs: HUB_TABS.map(([id, label]) => ({ id, label })), activeId: tab, onSelect: setTab }} />
      <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
        {tab === "workload" && <HubWorkloadSection onSessionExpired={onSessionExpired} />}
        {tab === "performance" && <HubPerformanceSection onSessionExpired={onSessionExpired} />}
        {tab === "hubs" && <div data-testid="hubs-list">
          {/* patch-hubs-redesign: the add form in a gold card, the hubs as cards */}
          {errorMessage && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px", marginBottom: 14 }}>{errorMessage}</div>}
          <div style={{ border: `1px solid ${C.signal}`, background: C.goldTint, borderRadius: 14, padding: 14, marginBottom: 14, boxShadow: `inset 4px 0 0 ${C.navy}` }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
              <span style={{ ...disp, fontSize: 14.5, fontWeight: 800, color: C.ink }}>Add a hub</span>
              <span style={{ ...body, fontSize: 11.5, color: C.muted }}>a name and a region; the address is optional</span>
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
              {[["Hub name", newName, setNewName, "Hub name (e.g. Rotterdam Hub)", "1 1 200px"], ["Region", newRegion, setNewRegion, "Region (e.g. Europe)", "1 1 160px"], ["Address", newAddress, setNewAddress, "Address (optional)", "2 1 240px"]].map(([label, value, set, ph, flex]) => (
                <label key={label} style={{ display: "block", flex, minWidth: 0 }}>
                  <span style={{ ...body, display: "block", fontSize: 11.5, fontWeight: 700, color: C.muted, marginBottom: 4 }}>{label}</span>
                  <input value={value} onChange={(e) => set(e.target.value)} placeholder={ph} style={{ ...body, width: "100%", boxSizing: "border-box", height: 40, border: `1px solid ${C.line}`, borderRadius: 10, padding: "0 12px", fontSize: 13, background: "#fff" }} />
                </label>
              ))}
              <button disabled={isSubmitting} onClick={handleAdd} style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 40, padding: "0 16px", borderRadius: 10, border: `1px solid ${isSubmitting ? "#D1D5DB" : C.signalDark}`, background: isSubmitting ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 800, cursor: isSubmitting ? "default" : "pointer" }}>
                <Plus size={15} /> Add hub
              </button>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", padding: "10px 14px", borderRadius: 12, marginBottom: 14, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }}>
          <div style={{ ...disp, fontSize: 16, fontWeight: 800, color: "#fff" }}>All hubs</div>
          <div style={{ ...body, fontSize: 12, color: C.onNavyMuted }}>{hubs.length} {hubs.length === 1 ? "hub" : "hubs"} · a hub that has staff or shipments can't be deleted</div>
          </div>
          {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 12 }}>Loading…</div>}
          {loadState === "ready" && hubs.length === 0 && <div style={{ ...body, fontSize: 13, color: C.muted, textAlign: "center", padding: 28, border: `1px dashed ${C.lineStrong}`, borderRadius: 12, background: "#fff" }}>No hubs yet.</div>}
          {loadState === "ready" && hubs.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 14 }}>
              {hubs.map((h) => (
                <div key={h.id} data-testid="hub-card" style={{ background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, color: "#fff", borderRadius: 14, boxShadow: "0 1px 3px rgba(11,49,70,0.12), 0 3px 6px rgba(11,49,70,0.2), 0 10px 24px rgba(11,49,70,0.18)", display: "flex", flexDirection: "column" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "14px 14px 12px", flex: 1 }}>
                    <span style={{ width: 44, height: 44, borderRadius: 12, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Warehouse size={20} color={C.navy} /></span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ ...body, fontSize: 15, fontWeight: 800, color: "#fff" }}>{h.name}</div>
                      <div style={{ ...body, fontSize: 12, fontWeight: 800, color: C.signal, marginTop: 2 }}>{h.region}</div>
                      <div style={{ ...body, fontSize: 12, color: C.onNavyMuted, marginTop: 4, lineHeight: 1.45 }}>{h.address || "No address yet"}</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 12px", borderTop: "1px solid rgba(255,255,255,0.1)", background: "rgba(0,0,0,0.14)", borderRadius: "0 0 14px 14px" }}>
                    {hubLoad[h.id] !== undefined && pendingHubDelete !== h.id && <span style={{ ...body, fontSize: 12, color: C.onNavyMuted }}>📦 <b style={{ ...mono, color: "#fff" }}>{hubLoad[h.id]}</b> in the hub now</span>}
                    {pendingHubDelete === h.id ? (
                      <>
                        <span style={{ ...body, fontSize: 12, fontWeight: 700, color: "#FF8A7A" }}>Delete {h.name}?</span>
                        <button onClick={() => { setPendingHubDelete(null); handleDelete(h.id); }} style={{ ...body, marginLeft: "auto", fontSize: 12, fontWeight: 800, color: "#fff", background: C.red, border: "none", borderRadius: 7, padding: "5px 10px", cursor: "pointer" }}>Delete</button>
                        <button onClick={() => setPendingHubDelete(null)} style={{ ...body, fontSize: 12, fontWeight: 700, color: C.onNavyMuted, background: "none", border: "none", cursor: "pointer" }}>Keep</button>
                      </>
                    ) : (
                      <button onClick={() => setPendingHubDelete(h.id)} aria-label={`Delete ${h.name}`} style={{ ...body, marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: "#FF8A7A", background: "transparent", border: "1px solid rgba(255,138,122,0.45)", borderRadius: 7, padding: "4px 10px", cursor: "pointer" }}><X size={13} color="#FF8A7A" /> Delete</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>}
        {tab === "staff" && <HubStaffSection hubs={hubs} onSessionExpired={onSessionExpired} />}
      </div>
    </div>
  );
}

// Real, admin-only management of the pricing equation — the fee
// components and FX rate that services/api/src/modules/pricing/engine.js
// actually uses to compute every buyer-facing USD price, LIVE, from a
// supplier's RMB cost. Confirmed design: changing a fee here is
// reflected immediately in every listing's displayed price (not
// retroactively in already-placed orders — see the Preview calculator's
// note below on why).
const PRICING_SECTIONS = [
  { id: "fx", label: "Exchange rates" }, { id: "fees", label: "Fee components (applied in order, top to bottom)" }, { id: "preview", label: "Preview calculator" },
  { id: "discounts", label: "Discount rules" }, { id: "loyalty", label: "Loyalty tiers" },
];
// patch-supplier-currency (migration 167): the suppliers' currencies (CNY, SAR, TRY) -> USD, how many suppliers use each, and the safety
// margin added to the buyer price of a SAR / TRY supplier's parts. A rate is set by hand in Manual mode (the same rule as the CNY rate above).
async function adminApi(method, path, body) {
  const res = await fetch(`${API_BASE_URL}${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401) throw new SessionExpiredError();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { code: data.code });
  return data;
}
const CURRENCY_NAME = { CNY: "Chinese yuan", SAR: "Saudi riyal", TRY: "Turkish lira" };
const CUR_SYM = { CNY: "¥", SAR: "SAR ", TRY: "₺", USD: "$" };      // patch-supplier-currency
// patch-fx-merge: ONE "Exchange rates" card. The CNY rate used to have its own card above this one; it is the same rate (CNY_USD) as the CNY row
// here, so the two are one now: the Automatic / Manual switch on top, then each currency as a navy tile (1 unit = $, and 1 $ = the unit back),
// how many suppliers use it, live or set by hand, when it was updated (red when older than 3 days), the hand-set field in Manual; the margin under them.
function SupplierRatesCard({ onSessionExpired, mode: pageMode, onToggleMode, savingMode, onChanged }) {
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState({});
  const [margin, setMargin] = useState("");
  const [msg, setMsg] = useState(null);
  const load = () => adminApi("GET", "/pricing/supplier-rates").then((d) => { setData(d); setMargin(String(d.marginPercent)); })
    .catch((e) => (e instanceof SessionExpiredError ? onSessionExpired() : setMsg({ bad: true, text: e.message })));
  useEffect(() => { load(); }, [pageMode]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveRate = async (pair) => {
    setMsg(null);
    try { await adminApi("PATCH", "/pricing/fx-rate", { pair, rate: Number(edit[pair]) }); setEdit((e) => ({ ...e, [pair]: undefined })); setMsg({ text: `${pair.replace("_", " → ")} saved.` }); load(); if (onChanged) onChanged(); }
    catch (e) { if (e instanceof SessionExpiredError) return onSessionExpired(); setMsg({ bad: true, text: e.message }); }
  };
  const saveMargin = async () => {
    setMsg(null);
    try { await adminApi("PATCH", "/pricing/fx-margin", { percent: Number(margin) }); setMsg({ text: "Safety margin saved." }); load(); }
    catch (e) { if (e instanceof SessionExpiredError) return onSessionExpired(); setMsg({ bad: true, text: e.message }); }
  };
  const old = (d) => d && Date.now() - new Date(d).getTime() > 3 * 24 * 3600 * 1000;
  const mode = data ? data.mode : pageMode;
  const auto = mode === "automatic";
  const NAVY = `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`;
  const cap = { ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal };
  const seg = (on) => ({ ...body, border: "none", cursor: onToggleMode && !savingMode ? "pointer" : "default", padding: "7px 14px", borderRadius: 8, fontSize: 12.5, fontWeight: 800, background: on ? C.signal : "transparent", color: on ? C.onSignal : "#C9D6E0" });
  return (
    <Card title="Exchange rates (to USD)">
      <div data-testid="supplier-rates" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", padding: "12px 14px", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }}>
          <div style={{ flex: "1 1 320px", minWidth: 0 }}>
            <div style={cap}>How the rates are kept</div>
            <div style={{ ...body, fontSize: 12.5, color: C.onNavyMuted, marginTop: 3 }}>
              {auto ? "Automatic: CNY and TRY are refreshed once a day from a free live rate (Frankfurter.app); SAR is fixed at 3.75 per dollar." : "Manual: you type each rate below. Nothing changes until you save it."}
            </div>
          </div>
          <div role="group" aria-label="How the rates are kept" style={{ display: "inline-flex", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 11, padding: 3 }}>
            <button type="button" aria-pressed={auto} disabled={savingMode || auto || !onToggleMode} onClick={onToggleMode} style={seg(auto)}>Automatic</button>
            <button type="button" aria-pressed={!auto} disabled={savingMode || !auto || !onToggleMode} onClick={onToggleMode} style={seg(!auto)}>Manual</button>
          </div>
        </div>
        <div style={{ ...body, fontSize: 12.5, color: C.muted }}>
          Each supplier prices in their own currency (set from their country; change it on the supplier's page). Prices are turned into the equation's RMB with these rates;
          every order keeps the rate of its day, and the supplier is paid exactly their own price.
        </div>
        {data && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
            {data.rates.map((r) => {
              const sym = CUR_SYM[r.currencyCode] || "";
              const stale = old(r.updatedAt);
              return (
                <div key={r.pair} data-testid={`rate-${r.currencyCode}`} style={{ background: NAVY, borderRadius: 14, padding: 14, color: "#fff", boxShadow: "0 6px 16px rgba(7,32,47,0.18)", display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ ...mono, fontSize: 13, fontWeight: 800, color: C.onSignal, background: C.signal, borderRadius: 6, padding: "2px 7px" }}>{r.currencyCode}</span>
                    <span style={{ ...body, fontSize: 13, fontWeight: 700 }}>{CURRENCY_NAME[r.currencyCode]}</span>
                    <span style={{ ...body, marginLeft: "auto", fontSize: 11.5, fontWeight: 700, color: C.onNavyMuted }}>{r.suppliers} {r.suppliers === 1 ? "supplier" : "suppliers"}</span>
                  </div>
                  {r.rate === null ? <div style={{ ...mono, fontSize: 22, fontWeight: 800, color: "#FF8A7A" }}>not set</div> : (
                    <div>
                      <div style={{ ...mono, fontSize: 24, fontWeight: 800, color: C.signal }}>1 {r.currencyCode} = ${Number(r.rate).toFixed(4)}</div>
                      <div style={{ ...mono, fontSize: 12, color: C.onNavyMuted }}>1 USD = {sym}{(1 / Number(r.rate)).toFixed(4)}</div>
                    </div>
                  )}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", ...body, fontSize: 11.5 }}>
                    {r.source && <span style={{ fontWeight: 800, borderRadius: 999, padding: "2px 8px", background: r.source === "live" ? "rgba(111,211,154,0.16)" : "rgba(249,179,23,0.16)", color: r.source === "live" ? "#6FD39A" : C.signal }}>{r.source === "live" ? "Live" : "Set by hand"}</span>}
                    <span style={{ color: stale ? "#FF8A7A" : C.onNavyMuted, fontWeight: stale ? 800 : 500 }}>{r.updatedAt ? `Updated ${new Date(r.updatedAt).toLocaleString()}` : "Never updated"}{stale ? " · older than 3 days" : ""}</span>
                  </div>
                  {!auto && (
                    <div style={{ display: "flex", gap: 6, marginTop: 2, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.12)" }}>
                      <input aria-label={`${r.pair} rate`} type="number" step="0.000001" value={edit[r.pair] ?? ""} placeholder={r.rate === null ? "1 unit in USD" : String(r.rate)} onChange={(e) => setEdit((x) => ({ ...x, [r.pair]: e.target.value }))}
                        style={{ ...mono, flex: 1, minWidth: 0, height: 32, boxSizing: "border-box", border: "1px solid rgba(255,255,255,0.22)", background: "rgba(255,255,255,0.08)", color: "#fff", borderRadius: 8, padding: "0 10px", fontSize: 12.5, outline: "none" }} />
                      <button disabled={!(Number(edit[r.pair]) > 0)} onClick={() => saveRate(r.pair)} style={{ ...body, height: 32, padding: "0 14px", borderRadius: 8, border: "none", background: Number(edit[r.pair]) > 0 ? C.signal : "rgba(255,255,255,0.12)", color: Number(edit[r.pair]) > 0 ? C.onSignal : C.onNavyMuted, fontWeight: 800, fontSize: 12, cursor: Number(edit[r.pair]) > 0 ? "pointer" : "default" }}>Save</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {!data && !msg && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading…</div>}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: C.goldTint, border: `1px solid ${C.signal}`, borderRadius: 12, padding: "10px 14px", boxShadow: `inset 4px 0 0 ${C.navy}` }}>
          <b style={{ ...body, fontSize: 13, color: C.ink }}>Safety margin</b>
          <input aria-label="Safety margin percent" type="number" step="0.1" min="0" max="10" value={margin} onChange={(e) => setMargin(e.target.value)} style={{ ...body, width: 80, border: `1px solid ${C.line}`, borderRadius: 8, padding: "6px 8px", fontSize: 12.5, background: "#fff" }} />
          <span style={{ ...body, fontSize: 12.5 }}>%</span>
          <button onClick={saveMargin} style={{ ...body, padding: "6px 14px", borderRadius: 8, border: "none", background: C.navy, color: "#fff", fontWeight: 800, fontSize: 12, cursor: "pointer" }}>Save</button>
          <span style={{ ...body, fontSize: 12, color: C.muted }}>added to the buyer price of SAR and TRY suppliers' parts, to cover a rate move before they are paid (0 to 10).</span>
        </div>
        {data && <div style={{ ...body, fontSize: 12, color: C.muted }}>Which countries can sign up as a supplier is set in Suppliers → Sign-up countries.</div>}
        {msg && <div style={{ ...body, fontSize: 12.5, fontWeight: 600, color: msg.bad ? C.red : C.gauge }}>{msg.text}</div>}
      </div>
    </Card>
  );
}

// patch-supplier-currency: the supplier's currency on their page; changing it converts their product prices at today's rates
function SupplierCurrencyControl({ supplier, onChanged, onSessionExpired }) {
  const [to, setTo] = useState(supplier.currencyCode || "CNY");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const current = supplier.currencyCode || "CNY";
  const change = async () => {
    if (!window.confirm(`Change ${supplier.name}'s currency from ${current} to ${to}? Their product prices are converted at today's rates.`)) return;
    setBusy(true); setMsg(null);
    try { const r = await adminApi("PATCH", `/supplier/${supplier.id}/currency`, { currencyCode: to }); onChanged({ currencyCode: r.currencyCode }); setMsg({ text: `Changed to ${r.currencyCode}; ${r.productsConverted} product price(s) converted.` }); }
    catch (e) { if (e instanceof SessionExpiredError) return onSessionExpired(); setMsg({ bad: true, text: e.message }); }
    finally { setBusy(false); }
  };
  return (
    <div data-testid="supplier-currency" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
      <span style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.muted }}>Currency (prices and payouts)</span>
      <select aria-label="Supplier currency" value={to} onChange={(e) => setTo(e.target.value)} style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "6px 8px", fontSize: 12.5 }}>
        {["CNY", "SAR", "TRY"].map((c) => <option key={c} value={c}>{c} — {CURRENCY_NAME[c]}</option>)}
      </select>
      {to !== current && <button disabled={busy} onClick={change} style={{ ...body, padding: "6px 12px", borderRadius: 8, border: "none", background: C.signal, color: C.ink, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>{busy ? "Changing…" : "Change"}</button>}
      {msg && <span style={{ ...body, fontSize: 12, fontWeight: 600, color: msg.bad ? C.red : C.gauge }}>{msg.text}</span>}
    </div>
  );
}

function PricingPage({ onSessionExpired }) {
  const [section, setSection] = useState("fx");      // the button chosen under the tabs: one box at a time
  const [fees, setFees] = useState([]);
  const [fxRate, setFxRate] = useState(null);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);

  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState("percentage");
  const [newValue, setNewValue] = useState("");
  const [newSortOrder, setNewSortOrder] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [rateInput, setRateInput] = useState("");
  const [isSavingRate, setIsSavingRate] = useState(false);
  const [fxRateMode, setFxRateMode] = useState("manual");
  const [isSavingMode, setIsSavingMode] = useState(false);

  const [previewCost, setPreviewCost] = useState("");
  const [previewWeight, setPreviewWeight] = useState("");
  const [previewLength, setPreviewLength] = useState("");
  const [previewWidth, setPreviewWidth] = useState("");
  const [previewHeight, setPreviewHeight] = useState("");
  const [previewCountry, setPreviewCountry] = useState("");      // the buyer's country for Shipping from Delivery Rules (patch-delivery-prices)
  const [previewFrom, setPreviewFrom] = useState("China");
  const [previewResult, setPreviewResult] = useState(null);
  const [previewError, setPreviewError] = useState(null);
  const [isPreviewing, setIsPreviewing] = useState(false);

  const load = () => {
    setLoadState("loading");
    Promise.all([fetchFeeComponents(getStoredToken()), fetchFxRate(getStoredToken()), fetchFxRateMode(getStoredToken())])
      .then(([f, rate, modeResult]) => { setFees(f); setFxRate(rate); setRateInput(String(rate.rate)); setFxRateMode(modeResult.mode); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAddFee = async () => {
    if (!newName.trim() || (!newValue && newType !== "shipping_rules")) {
      setErrorMessage("Name and value are required.");
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await createFeeComponent(getStoredToken(), newName.trim(), newType, newType === "shipping_rules" ? 0 : parseFloat(newValue), newSortOrder ? parseInt(newSortOrder, 10) : 0);
      setNewName(""); setNewValue(""); setNewSortOrder("");
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (fee) => {
    try {
      await updateFeeComponent(getStoredToken(), fee.id, { isActive: !fee.isActive });
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleValueChange = async (fee, newVal) => {
    try {
      await updateFeeComponent(getStoredToken(), fee.id, { value: parseFloat(newVal) });
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleDeleteFee = async (id) => {
    try {
      await deleteFeeComponent(getStoredToken(), id);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleMoveFee = async (id, direction) => {
    try {
      await moveFeeComponent(getStoredToken(), id, direction);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message); // e.g. the real "already the first/last" message
    }
  };

  const handleSaveRate = async () => {
    if (!rateInput || parseFloat(rateInput) <= 0) {
      setErrorMessage("Rate must be a positive number.");
      return;
    }
    setIsSavingRate(true);
    setErrorMessage(null);
    try {
      await updateFxRate(getStoredToken(), "CNY_USD", parseFloat(rateInput));
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSavingRate(false);
    }
  };

  // Real automatic/manual toggle (migration 028) -- switching to
  // automatic triggers a real, immediate live refresh from
  // Frankfurter.app rather than waiting up to a real 24 hours.
  const handleToggleFxRateMode = async () => {
    const newMode = fxRateMode === "automatic" ? "manual" : "automatic";
    setIsSavingMode(true);
    setErrorMessage(null);
    try {
      await updateFxRateMode(getStoredToken(), newMode);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSavingMode(false);
    }
  };

  const handlePreview = async () => {
    setPreviewError(null);
    setPreviewResult(null);
    if (!previewCost) {
      setPreviewError("Enter a supplier cost (RMB) to preview.");
      return;
    }
    setIsPreviewing(true);
    try {
      const result = await previewPricing(getStoredToken(), {
        supplierCostCny: parseFloat(previewCost),
        weightKg: previewWeight ? parseFloat(previewWeight) : undefined,
        lengthCm: previewLength ? parseFloat(previewLength) : undefined,
        widthCm: previewWidth ? parseFloat(previewWidth) : undefined,
        heightCm: previewHeight ? parseFloat(previewHeight) : undefined,
        destinationIsoCode: previewCountry.trim() ? previewCountry.trim().toUpperCase() : undefined,
        warehouseCountry: previewFrom.trim() || undefined,
      });
      setPreviewResult(result);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setPreviewError(err.message);
    } finally {
      setIsPreviewing(false);
    }
  };

  const typeLabel = { percentage: "%", flat: "flat RMB", shipping_volumetric: "RMB/chargeable kg", shipping_rules: "from Delivery Rules" };

  return (
    <div>
      <TopBar title="Pricing" subtitle="Real equation: supplier RMB cost → buyer USD price. Changes here apply live to every listing." />
      <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
        {/* patch-financial-redesign: how a price is made, in one line; each part opens its section */}
        {loadState === "ready" && fxRate && (
          <div data-testid="pricing-equation" style={{ display: "flex", alignItems: "stretch", gap: 0, flexWrap: "wrap", background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 14, boxShadow: "0 6px 16px rgba(7,32,47,0.18)", overflow: "hidden" }}>      {/* patch-financial-navy */}
            {[
              ["Supplier's price", "¥ in RMB", null, null],
              ["+ Fees", `${fees.filter((f) => f.isActive).length} active, in order`, "fees", null],
              ["× Exchange rate", `1 CNY = ${fxRate.rate} USD · ${fxRateMode === "automatic" ? "automatic" : "set by hand"}`, "fx", null],
              ["− Discounts", "rules, loyalty tiers", "discounts", null],
              ["= Buyer pays", "in US dollars", "preview", "gold"],
            ].map(([title, sub, target, tone], i, all) => (
              <button key={title} type="button" onClick={() => target && setSection(target)} style={{ ...body, flex: "1 1 160px", textAlign: "left", border: "none", borderLeft: i ? "1px solid rgba(255,255,255,0.1)" : "none", background: tone === "gold" ? "rgba(249,179,23,0.16)" : section === target ? "rgba(255,255,255,0.08)" : "transparent", padding: "12px 16px", cursor: target ? "pointer" : "default", boxShadow: section === target ? `inset 0 -3px 0 ${C.signal}` : "none" }}>
                <div style={{ ...disp, fontSize: 14, fontWeight: 800, color: tone === "gold" ? C.signal : "#fff" }}>{title}</div>
                <div style={{ fontSize: 11.5, color: C.onNavyMuted, marginTop: 2 }}>{sub}</div>
              </button>
            ))}
          </div>
        )}
        <div><FilterButtons label="Pricing sections" items={PRICING_SECTIONS} activeId={section} onSelect={setSection} /></div>
        {errorMessage && <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10 }}>{errorMessage}</div>}

        {section === "fx" && <SupplierRatesCard onSessionExpired={onSessionExpired} mode={fxRateMode} onToggleMode={handleToggleFxRateMode} savingMode={isSavingMode} onChanged={load} />}      {/* patch-supplier-currency; patch-fx-merge: the one rates card */}

        {section === "fees" && (<Card title="Fee components (applied in order, top to bottom)">
          <div style={{ padding: 18 }}>
            <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap", alignItems: "center", border: `1px solid ${C.signal}`, background: C.goldTint, borderRadius: 12, padding: 12 }}>
              <span style={{ ...disp, width: "100%", fontSize: 13.5, fontWeight: 800, color: C.ink }}>Add a fee <span style={{ ...body, fontSize: 11.5, fontWeight: 500, color: C.muted }}>· fees are added in their order, top to bottom</span></span>
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Fee name (e.g. Insurance)" style={{ ...body, flex: 2, minWidth: 160, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <select value={newType} onChange={(e) => setNewType(e.target.value)} style={{ ...body, flex: 1, minWidth: 130, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }}>
                <option value="percentage">Percentage</option>
                <option value="flat">Flat (RMB)</option>
                <option value="shipping_rules">Shipping from Delivery Rules</option>
              </select>
              <input type="number" step="0.01" value={newValue} onChange={(e) => setNewValue(e.target.value)} placeholder="Value" style={{ ...body, flex: 1, minWidth: 90, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <input type="number" value={newSortOrder} onChange={(e) => setNewSortOrder(e.target.value)} placeholder="Order" style={{ ...body, flex: 1, minWidth: 80, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <button disabled={isSubmitting} onClick={handleAddFee} style={{ ...body, display: "flex", alignItems: "center", gap: 5, padding: "8px 14px", borderRadius: 8, border: "none", background: isSubmitting ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 700, cursor: isSubmitting ? "default" : "pointer" }}>
                <Check size={13} /> Add fee
              </button>
            </div>

            {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 12 }}>Loading…</div>}
            {loadState === "ready" && fees.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 12 }}>No fee components yet.</div>}
            {loadState === "ready" && fees.map((f, i) => (
              <div key={f.id} data-testid="fee-row" style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", marginBottom: 8, border: `1px solid ${f.isActive ? C.line : C.lineStrong}`, borderLeft: `4px solid ${f.isActive ? C.signal : C.lineStrong}`, borderRadius: 12, background: f.isActive ? "#fff" : C.surfaceHigh, opacity: f.isActive ? 1 : 0.6 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                  <button
                    onClick={() => handleMoveFee(f.id, "up")}
                    disabled={i === 0}
                    style={{ background: "none", border: "none", padding: 0, cursor: i === 0 ? "default" : "pointer", opacity: i === 0 ? 0.25 : 1 }}
                    title="Move up"
                  >
                    <ChevronUp size={14} color={C.ink} />
                  </button>
                  <button
                    onClick={() => handleMoveFee(f.id, "down")}
                    disabled={i === fees.length - 1}
                    style={{ background: "none", border: "none", padding: 0, cursor: i === fees.length - 1 ? "default" : "pointer", opacity: i === fees.length - 1 ? 0.25 : 1 }}
                    title="Move down"
                  >
                    <ChevronDown size={14} color={C.ink} />
                  </button>
                </div>
                <div title={`Order ${f.sortOrder}`} style={{ width: 28, height: 28, borderRadius: "50%", background: C.navy, color: C.signal, ...body, fontSize: 12, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{i + 1}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ ...body, fontSize: 13.5, fontWeight: 700, color: C.ink }}>{f.name}</div>
                  <div style={{ ...body, fontSize: 11, color: C.muted, marginTop: 2 }}>{f.type.replace(/_/g, " ")}</div>
                </div>
                {f.type === "shipping_rules" ? (
                  <span style={{ ...body, width: 170, fontSize: 11.5, color: C.muted }}>per product and buyer's country (Delivery Rules)</span>
                ) : (
                <input
                  type="number" step="0.01" defaultValue={f.value}
                  onBlur={(e) => { if (parseFloat(e.target.value) !== f.value) handleValueChange(f, e.target.value); }}
                  style={{ ...body, width: 90, border: `1px solid ${C.line}`, borderRadius: 7, padding: "6px 9px", fontSize: 12.5 }}
                />
                )}
                <span style={{ ...body, fontSize: 11.5, color: C.muted, width: 110 }}>{typeLabel[f.type]}</span>
                <button onClick={() => handleToggleActive(f)} style={{ ...body, padding: "6px 12px", borderRadius: 7, border: `1px solid ${C.line}`, background: "#fff", fontSize: 11.5, fontWeight: 700, cursor: "pointer", color: f.isActive ? C.gauge : C.muted }}>
                  {f.isActive ? "Active" : "Inactive"}
                </button>
                <button onClick={() => handleDeleteFee(f.id)} style={{ background: "none", border: "none", cursor: "pointer", padding: 4 }}><X size={15} color={C.red} /></button>
              </div>
            ))}
          </div>
        </Card>)}

        {section === "preview" && (<Card title="Preview calculator">
          <div style={{ padding: 18 }}>
            <div style={{ ...body, fontSize: 11.5, color: C.muted, marginBottom: 14 }}>
              Test the equation against a hypothetical product without needing a real one.
            </div>
            <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
              <input type="number" step="0.01" value={previewCost} onChange={(e) => setPreviewCost(e.target.value)} placeholder="Supplier cost (RMB)" style={{ ...body, flex: 1, minWidth: 140, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <input type="number" step="0.01" value={previewWeight} onChange={(e) => setPreviewWeight(e.target.value)} placeholder="Weight (kg)" style={{ ...body, flex: 1, minWidth: 100, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <input type="number" step="0.1" value={previewLength} onChange={(e) => setPreviewLength(e.target.value)} placeholder="Length (cm)" style={{ ...body, flex: 1, minWidth: 100, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <input type="number" step="0.1" value={previewWidth} onChange={(e) => setPreviewWidth(e.target.value)} placeholder="Width (cm)" style={{ ...body, flex: 1, minWidth: 100, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <input type="number" step="0.1" value={previewHeight} onChange={(e) => setPreviewHeight(e.target.value)} placeholder="Height (cm)" style={{ ...body, flex: 1, minWidth: 100, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <input value={previewCountry} maxLength={2} onChange={(e) => setPreviewCountry(e.target.value)} placeholder="Buyer country (JO, SA…)" title="Two-letter country code; empty = the fallback country" style={{ ...body, flex: 1, minWidth: 120, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <input value={previewFrom} onChange={(e) => setPreviewFrom(e.target.value)} placeholder="Ships from" title="The supplier's warehouse country, as in the delivery rules" style={{ ...body, flex: 1, minWidth: 100, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <button disabled={isPreviewing} onClick={handlePreview} style={{ ...body, padding: "8px 16px", borderRadius: 8, border: "none", background: isPreviewing ? "#D1D5DB" : C.torque, color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: isPreviewing ? "default" : "pointer" }}>
                {isPreviewing ? "Calculating…" : "Calculate"}
              </button>
            </div>
            {previewError && <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 12 }}>{previewError}</div>}
            {previewResult && (
              <div data-testid="pricing-receipt" style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.05)", maxWidth: 640 }}>
                {previewResult.breakdown.map((step, i) => (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: i < previewResult.breakdown.length - 1 ? `1px solid ${C.line}` : "none", ...body, fontSize: 12.5 }}>
                    <span style={{ color: i === 0 ? C.ink : C.muted, fontWeight: i === 0 ? 700 : 400 }}>{step.step}{step.shipping ? ` — ¥${step.shipping.rateCnyPerKg}/kg × ${step.shipping.chargeableKg} kg to ${step.shipping.destinationIsoCode}${step.shipping.countryPrice ? " (country price)" : step.shipping.matched ? ` (rule #${step.shipping.ruleIndex + 1})` : " (general price)"}${step.shipping.minimumApplied ? ", minimum" : ""}` : ""}</span>
                    <span style={{ color: C.ink }}>¥{step.runningTotalCny.toFixed(2)}</span>
                  </div>
                ))}
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 12, paddingTop: 12, borderTop: `2px solid ${C.ink}` }}>
                  <span style={{ ...disp, fontSize: 16, fontWeight: 700 }}>Buyer pays</span>
                  <span style={{ ...disp, fontSize: 18, fontWeight: 800 }}>${previewResult.buyerPriceUsd.toFixed(2)} USD</span>
                </div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginTop: 6 }}>
                  at {previewResult.fxRate} CNY→USD ({previewResult.fxSource})
                </div>
              </div>
            )}
          </div>
        </Card>)}
      </div>
      {section === "discounts" && <div style={{ padding: "0 24px 24px", marginTop: -24 }}><DiscountsWithRules onSessionExpired={onSessionExpired} /></div>}
      {section === "loyalty" && <div style={{ padding: "0 24px 24px", marginTop: -24 }}><LoyaltyTiersSection onSessionExpired={onSessionExpired} /></div>}
    </div>
  );
}

// Confirmed with the person through several full rounds of design
// (formula structure -- brand required, model and year range
// optional refinements; strict, structural overlap blocking,
// confirmed explicitly after walking through the real practical
// implications) -- the admin-controlled bulk discount-rules engine.
// Confirmed with the person: admin CRUD for the real loyalty_tiers
// table -- every threshold, discount percentage, name, and icon is
// set here, nothing hardcoded in the app. Lives on the Pricing page
// alongside discount rules, confirmed directly with the person.
function LoyaltyTiersSection({ onSessionExpired }) {
  const [tiers, setTiers] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);

  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [spendThreshold, setSpendThreshold] = useState("");
  const [discountPercentage, setDiscountPercentage] = useState("");
  const [icon, setIcon] = useState("medal");
  const [color, setColor] = useState("gray");
  const [editingId, setEditingId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const load = () => {
    setLoadState("loading");
    fetchLoyaltyTiers(getStoredToken())
      .then((t) => { setTiers(Array.isArray(t) ? t : []); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const resetForm = () => {
    setName(""); setNameAr(""); setSpendThreshold(""); setDiscountPercentage("");
    setIcon("medal"); setColor("gray"); setEditingId(null); setFormError(null);
  };

  const handleSubmit = async () => {
    if (!name.trim()) { setFormError("Enter a tier name."); return; }
    if (spendThreshold === "") { setFormError("Enter a spend threshold."); return; }
    if (discountPercentage === "") { setFormError("Enter a discount percentage."); return; }
    setIsSubmitting(true);
    setFormError(null);
    const payload = {
      name: name.trim(), nameAr: nameAr.trim() || null,
      spendThreshold: parseFloat(spendThreshold), discountPercentage: parseFloat(discountPercentage),
      icon, color,
    };
    try {
      if (editingId) {
        await updateLoyaltyTier(getStoredToken(), editingId, payload);
      } else {
        await createLoyaltyTier(getStoredToken(), payload);
      }
      resetForm();
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setFormError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (tier) => {
    setEditingId(tier.id);
    setName(tier.name);
    setNameAr(tier.nameAr || "");
    setSpendThreshold(String(tier.spendThreshold));
    setDiscountPercentage(String(tier.discountPercentage));
    setIcon(tier.icon);
    setColor(tier.color);
    setFormError(null);
  };

  const handleDelete = async (id) => {
    try {
      await deleteLoyaltyTier(getStoredToken(), id);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const inputStyle = { ...body, fontSize: 13, border: `1px solid ${C.line}`, borderRadius: 6, padding: "6px 10px" };

  return (
    <Card title="Loyalty tiers" style={{ marginTop: 20 }}>
      <div style={{ padding: 16 }}>
        <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 14 }}>
          Every threshold and discount here is what buyers see in the app — sorted automatically by spend amount, lowest to highest.
        </div>
        {loadState === "loading" && <div style={{ ...body, fontSize: 13, color: C.muted }}>Loading…</div>}
        {loadState === "error" && <div style={{ ...body, fontSize: 13, color: C.red }}>{errorMessage}</div>}
        {loadState === "ready" && (
          <>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end", marginBottom: 16 }}>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>Name</div>
                <input style={{ ...inputStyle, width: 110 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Gold" />
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>Arabic name (optional)</div>
                <input style={{ ...inputStyle, width: 110 }} dir="rtl" value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder="ذهبي" />
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>Spend threshold ($)</div>
                <input type="number" style={{ ...inputStyle, width: 100 }} value={spendThreshold} onChange={(e) => setSpendThreshold(e.target.value)} placeholder="e.g. 1500" />
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>Discount %</div>
                <input type="number" style={{ ...inputStyle, width: 80 }} value={discountPercentage} onChange={(e) => setDiscountPercentage(e.target.value)} placeholder="e.g. 6" />
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>Icon</div>
                <select style={inputStyle} value={icon} onChange={(e) => setIcon(e.target.value)}>
                  <option value="medal">Medal</option>
                  <option value="award">Award</option>
                  <option value="diamond">Diamond</option>
                  <option value="crown">Crown</option>
                  <option value="star">Star</option>
                </select>
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>Color</div>
                <select style={inputStyle} value={color} onChange={(e) => setColor(e.target.value)}>
                  <option value="gray">Gray</option>
                  <option value="amber">Amber</option>
                  <option value="blue">Blue</option>
                  <option value="purple">Purple</option>
                  <option value="teal">Teal</option>
                </select>
              </div>
              <button onClick={handleSubmit} disabled={isSubmitting} style={{ ...body, fontSize: 12.5, fontWeight: 700, color: "#fff", background: isSubmitting ? "#D1D5DB" : C.signal, border: "none", borderRadius: 8, padding: "8px 16px", cursor: isSubmitting ? "default" : "pointer" }}>
                {isSubmitting ? "Saving…" : editingId ? "Update tier" : "Add tier"}
              </button>
              {editingId && (
                <button onClick={resetForm} style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.ink, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 16px", cursor: "pointer" }}>
                  Cancel
                </button>
              )}
            </div>
            {formError && <div style={{ ...body, fontSize: 12.5, color: C.red, marginBottom: 12 }}>{formError}</div>}

            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Spend threshold</Th>
                  <Th>Discount</Th>
                  <Th>Icon</Th>
                  <Th>Color</Th>
                  <Th></Th>
                </tr>
              </thead>
              <tbody>
                {tiers.length === 0 && (
                  <tr><td colSpan={6} style={{ ...body, fontSize: 13, color: C.muted, padding: "13px 16px" }}>No loyalty tiers yet.</td></tr>
                )}
                {tiers.map((tier) => (
                  <tr key={tier.id}>
                    <Td>{tier.name}</Td>
                    <Td>${tier.spendThreshold.toLocaleString()}+</Td>
                    <Td>{tier.discountPercentage}%</Td>
                    <Td>{tier.icon}</Td>
                    <Td>{tier.color}</Td>
                    <Td>
                      <button onClick={() => handleEdit(tier)} style={{ background: "none", border: "none", cursor: "pointer", color: C.torque, fontSize: 12.5, marginRight: 8 }}>Edit</button>
                      <button onClick={() => handleDelete(tier.id)} style={{ background: "none", border: "none", cursor: "pointer", color: C.red, fontSize: 12.5 }}>Delete</button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </Card>
  );
}

// Pricing > Discount rules > ⚙ Rules: "How a discount price is held" (confirmed with the person via mockup, migration 143).
// The same step flow as Orders > Rules: settings inside each numbered step, a Yes / No for telling the buyer at every step,
// "In plain words" on the right, and the automatic steps of late underneath.
function DiscountsWithRules({ onSessionExpired }) {
  const [tab, setTab] = useState("rules-list");
  const pill = (id, label) => (
    <button type="button" aria-pressed={tab === id} onClick={() => setTab(id)} style={{ ...body, fontSize: 12.5, fontWeight: 700, borderRadius: 999, padding: "7px 13px", cursor: "pointer", color: tab === id ? "#fff" : C.ink, background: tab === id ? C.navy : "#fff", border: `1px solid ${tab === id ? C.navy : C.line}` }}>{label}</button>
  );
  return (
    <div>
      <div data-leap-segments="" style={{ display: "flex", gap: 6, marginTop: 20, marginBottom: 4 }} data-testid="discount-tabs">{pill("rules-list", "Discount rules")}{pill("hold", "⚙ Rules")}</div>
      {tab === "rules-list" ? <DiscountRulesSection onSessionExpired={onSessionExpired} /> : <DiscountHoldRulesCard onSessionExpired={onSessionExpired} />}
    </div>
  );
}

const HOLD_EVENT_LABEL = {
  hold_started: "Price hold started", hold_limit: "No new hold (daily limit)", new_line: "Added at a new price (new line)", joined_hold: "Joined the held line",
  lowered: "Price dropped during a hold", hold_ended: "Hold ended without an order", discount_ended: "Discount ended in a basket", reminded: "Buyer reminded",
  order_saved: "Order kept the held prices", order_mismatch: "Price check failed",
};

function DiscountHoldRulesCard({ onSessionExpired }) {
  const [rules, setRules] = useState(null);
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState(null);
  const [events, setEvents] = useState([]);
  const loadEvents = () => fetchDiscountHoldEvents(getStoredToken(), 30).then(setEvents).catch(() => setEvents([]));
  useEffect(() => {
    fetchDiscountHoldRules(getStoredToken()).then((r) => { setRules(r); setDraft(r); }).catch((err) => { if (err instanceof SessionExpiredError) return onSessionExpired(); setState(err.message); });
    loadEvents();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!draft) return state ? <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red, margin: "12px 0" }}>{state}</div> : <Card style={{ marginTop: 14 }}><div style={{ padding: 24, ...body, fontSize: 13, color: C.muted }}>Loading the rules…</div></Card>;
  const keys = ["tellDiscountEnd", "remindBefore", "remindHours", "holdMinutes", "tellHoldStart", "addWhileOn", "tellNewLine", "onDrop", "tellDrop", "tellHoldEnd", "maxHoldsPerDay", "tellOrderSaving", "notifyMode", "summaryHour"];
  const numeric = ["remindHours", "holdMinutes", "maxHoldsPerDay", "summaryHour"];
  const changed = keys.some((k) => String(draft[k]) !== String(rules[k]));
  const set = (k, v) => { setDraft((d) => ({ ...d, [k]: v })); setState(null); };
  const chip = (k, v, label, red) => (
    <button key={String(v)} type="button" onClick={() => set(k, v)} style={{ ...body, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "5px 11px", cursor: "pointer", color: draft[k] === v ? "#fff" : C.ink, background: draft[k] === v ? (red ? C.red : C.navy) : "#fff", border: `1px solid ${draft[k] === v ? (red ? C.red : C.navy) : C.line}` }}>{label}</button>
  );
  const num = (k, min, max) => <input type="number" min={min} max={max} value={draft[k]} onChange={(e) => set(k, e.target.value === "" ? "" : Number(e.target.value))} style={{ ...body, width: 60, fontSize: 12.5, fontWeight: 800, border: `1px solid ${C.line}`, borderRadius: 6, padding: "4px 6px", textAlign: "center" }} />;
  const hint = (t) => <span style={{ ...body, fontSize: 11.5, color: C.muted }}>{t}</span>;
  const ctl = (label, content) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "7px 0", borderTop: `1px dashed ${C.line}`, ...body, fontSize: 12.5 }}>
      <b style={{ minWidth: 240 }}>{label}</b>{content}
    </div>
  );
  const fixed = (t) => <span style={{ ...body, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "5px 11px", color: "#fff", background: C.gauge }}>{t}</span>;
  // the buyer's Yes / No at each step (English and Arabic, in the app and on the website)
  const tell = (k, what) => ctl(`Tell the buyer${what ? ` ${what}` : ""}`, <>{chip(k, true, "Yes")}{chip(k, false, "No")} {hint("English and Arabic, in the app and the website's notifications")}</>);
  const branch = (tone, title, content) => {
    const t = { g: ["#9ed9b7", "#f3fbf6"], r: ["#f2b8b2", "#fff6f5"], y: ["#f6d58c", "#fffaf0"] }[tone];
    return <div style={{ border: `1.5px solid ${t[0]}`, background: t[1], borderRadius: 10, padding: "8px 10px", ...body, fontSize: 12 }}><b style={{ display: "block", fontSize: 12.5, marginBottom: 4 }}>{title}</b>{content}</div>;
  };
  const tagGo = (t) => <span style={{ display: "inline-block", marginTop: 4, fontSize: 11, fontWeight: 800, color: C.ink, background: C.signal, borderRadius: 6, padding: "1px 7px" }}>{t}</span>;
  const tagEnd = (t) => <span style={{ display: "inline-block", marginTop: 4, fontSize: 11, fontWeight: 800, color: "#fff", background: C.gauge, borderRadius: 6, padding: "1px 7px" }}>{t}</span>;
  const step = (n, title, desc, children, last) => (
    <div style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: 12 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ width: 34, height: 34, borderRadius: "50%", background: C.navy, color: C.signal, fontWeight: 900, display: "grid", placeItems: "center", ...body }}>{n}</div>
        {!last && <div style={{ width: 3, flex: 1, background: C.line, margin: "4px 0" }} />}
      </div>
      <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 14px", marginBottom: 12 }}>
        <div style={{ ...body, fontSize: 14.5, fontWeight: 800 }}>{title}</div>
        <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 8 }}>{desc}</div>
        {children}
      </div>
    </div>
  );
  const hm = Math.min(180, Math.max(15, Number(draft.holdMinutes) || 60));
  const rh = Math.min(24, Math.max(1, Number(draft.remindHours) || 3));
  const yes = (k) => (draft[k] ? " (buyer told)" : "");
  const plain = [
    <>In the basket the price is <b>live</b>; when a discount ends it goes back to normal{yes("tellDiscountEnd")}.</>,
    ...(draft.remindBefore ? [<>The buyer is reminded <b>{rh} h before</b> a discount in the basket ends.</>] : []),
    <>Opening checkout <b>holds every price for {hm} min</b>, discount included, even if the discount ends meanwhile{yes("tellHoldStart")}.</>,
    <>The same part added after the discount ended: <b>new line at the live price</b>{yes("tellNewLine")}. While it is still on: {draft.addWhileOn === "join" ? "joins the held line" : "a new line at the live price"}.</>,
    <>If the price drops, <b>every line of that part</b> takes the lower price{draft.onDrop === "keep" ? " (a held part alone keeps its held price)" : ""}{yes("tellDrop")}.</>,
    <>Hold ends without an order: back to the live price{yes("tellHoldEnd")}; {Number(draft.maxHoldsPerDay) < 0 ? "a new hold each time checkout is opened" : Number(draft.maxHoldsPerDay) === 0 ? <b>no new hold that day</b> : <>up to <b>{draft.maxHoldsPerDay}</b> new hold(s) a day</>}.</>,
    <>The order is saved at exactly the checkout prices{draft.tellOrderSaving ? "; the buyer is told what the hold saved" : ""}.</>,
    draft.notifyMode === "each" ? <>You are told at every step.</> : draft.notifyMode === "daily" ? <>You get one summary a day at <b>{String(draft.summaryHour).padStart(2, "0")}:00</b>; failures at once.</> : <>You are told only when something fails.</>,
  ];
  const save = async () => {
    setState("Saving…");
    try {
      const payload = Object.fromEntries(keys.map((k) => [k, numeric.includes(k) ? Number(draft[k]) : draft[k]]));
      payload.summaryTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Riyadh";
      const r = await saveDiscountHoldRules(getStoredToken(), payload); setRules(r); setDraft(r); setState("Saved.");
    } catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setState(err.message); }
  };
  return (
    <div data-testid="discount-hold-rules" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: 18, alignItems: "start", marginTop: 14 }}>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <span style={{ ...disp, fontSize: 17, fontWeight: 800 }}>How a discount price is held</span>
          <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.gauge, background: "#e3f6ea", borderRadius: 999, padding: "3px 10px" }}>● Fully automatic</span>
        </div>
        {step(1, "In the basket (checkout not opened)", "Nothing is held. The basket shows the live price; when the discount ends, the price goes back to normal.", <>
          {ctl("Price in the basket", fixed("Live price (no hold)"))}
          {tell("tellDiscountEnd", "when the discount ends")}
          {ctl("Also remind the buyer before it ends", <>{chip("remindBefore", false, "No")}{chip("remindBefore", true, "Yes,")}{draft.remindBefore && <>{num("remindHours", 1, 24)} hours before {hint("(1 to 24)")}</>}</>)}
        </>)}
        {step(2, "The buyer opens checkout: the price is held", "Every line is held at the price it has now, discount included, even if the discount ends during the hold.", <>
          {ctl("Hold the price for", <>{num("holdMinutes", 15, 180)} minutes {hint("(15 to 180)")}</>)}
          {tell("tellHoldStart", "the prices are held")}
          <div style={{ display: "flex", margin: "8px 0 2px", ...body, fontSize: 10.5, color: C.muted }}>
            <div style={{ flex: 1, textAlign: "center", borderTop: `3px solid ${C.signal}`, paddingTop: 4 }}>0 min<br />checkout opened</div>
            <div style={{ flex: 1, textAlign: "center", borderTop: `3px solid ${C.signal}`, paddingTop: 4 }}>{Math.round(hm / 2)} min<br />still held</div>
            <div style={{ flex: 1, textAlign: "center", borderTop: `3px solid ${C.red}`, paddingTop: 4, color: C.red, fontWeight: 800 }}>{hm} min<br />hold ends</div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 8 }}>
            {branch("g", "✓ Orders during the hold", <>Pays the held price, or less (step 4).<br />{tagEnd("Normal order ✓")}</>)}
            {branch("r", "⏱ The discount ends during the hold", <>The held lines keep the discount price until the hold ends.</>)}
            {branch("y", "… Hold ends without an order", tagGo("Go to step 5 ↓"))}
          </div>
        </>)}
        {step(3, "The same part is added again", "The held line never changes. The new units get their own line, held until the same hold ends (the timer does not restart).", <>
          {ctl("After the discount has ended", <>{fixed("New line at the live price")} {hint("never gets the old discount")}</>)}
          {ctl("While the discount is still on", [chip("addWhileOn", "join", "Join the held line (same price)"), chip("addWhileOn", "new", "New line at the live price")])}
          {tell("tellNewLine", "the part was added at today's price")}
        </>)}
        {step(4, "The price drops below the held price", "The buyer never pays more than the lowest price shown for that part.", <>
          {ctl("Same part on more than one line", fixed("All lines take the new lower price"))}
          {ctl("A held part whose live price drops", [chip("onDrop", "lower", "Lower it to the new price"), chip("onDrop", "keep", "Keep the held price")])}
          {tell("tellDrop", "the price dropped")}
        </>)}
        {step(5, "The hold ends without an order", "Every line goes back to the live price; two lines of the same part join back into one.", <>
          {tell("tellHoldEnd", "the hold ended (only when a price went up)")}
          {ctl("A new hold when checkout is opened again", <>{[[0, "Never"], [1, "1"], [2, "2"], [3, "3"], [-1, "No limit"]].map(([v, l]) => chip("maxHoldsPerDay", v, l))} {hint("time(s) a day, always at the live price")}</>)}
        </>)}
        {step(6, "The order is placed", "The order is saved at exactly the prices on the checkout page.", <>
          {ctl("Price saved on the order", fixed("The checkout price of each line"))}
          {ctl("Promo code or loyalty discount", hint("On top of these prices; they do not stack with each other, same as before."))}
          {tell("tellOrderSaving", "what the hold saved (\"You saved $10 on order …\")")}
        </>)}
        {step(7, "What you are told", "Buyers are told as set in each step. A failure always comes to you at once.", <>
          {ctl("Tell me", [chip("notifyMode", "each", "Every time"), chip("notifyMode", "daily", "Once a day (summary)"), chip("notifyMode", "failures", "Only when something fails")])}
          {draft.notifyMode === "daily" && ctl("Daily summary at", <>{num("summaryHour", 0, 23)}:00 {hint("(your time)")}</>)}
        </>, true)}
        <Card title="What happened lately" style={{ marginTop: 4 }}>
          <div data-testid="discount-hold-events" style={{ padding: "4px 14px 12px" }}>
            {events.length === 0 ? <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: "10px 0" }}>Nothing yet. Each automatic step is listed here.</div> : events.map((e) => (
              <div key={e.id} style={{ display: "flex", gap: 10, padding: "7px 0", borderTop: `1px solid ${C.line}`, ...body, fontSize: 12.5 }}>
                <span style={{ color: C.muted, minWidth: 118 }}>{new Date(e.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                <b style={{ minWidth: 200 }}>{HOLD_EVENT_LABEL[e.kind] || e.kind}</b>
                <span style={{ flex: 1, color: C.muted }}>{[e.productName, e.orderId, e.detail].filter(Boolean).join(" · ")}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <div style={{ position: "sticky", top: 12, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 14 }}>
        <div style={{ ...body, fontSize: 14, fontWeight: 800, marginBottom: 8 }}>In plain words</div>
        <ol style={{ paddingLeft: 18, margin: 0, ...body, fontSize: 12.5, lineHeight: 1.6 }}>{plain.map((p, i) => <li key={i}>{p}</li>)}</ol>
        <div style={{ marginTop: 10, ...body, fontSize: 12.5, background: "#f4f6f9", borderRadius: 8, padding: "8px 10px" }}>
          <b>Longest a buyer keeps a discount after it ends:</b> {hm} min {hint("(only when checkout was opened before it ended)")}
        </div>
        <button type="button" data-testid="discount-hold-save" disabled={!changed} onClick={save} style={{ display: "block", width: "100%", marginTop: 12, ...body, fontSize: 13, fontWeight: 800, color: "#fff", background: changed ? C.signal : "#D1D5DB", border: "none", borderRadius: 8, padding: 10, cursor: changed ? "pointer" : "default" }}>Save rules</button>
        <div style={{ marginTop: 6 }}>{hint(state || (rules.updatedAt ? `Last saved ${new Date(rules.updatedAt).toLocaleString()}` : ""))}</div>
      </div>
    </div>
  );
}

function DiscountRulesSection({ onSessionExpired }) {
  const [rules, setRules] = useState([]);
  const [brands, setBrands] = useState([]);
  const [models, setModels] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);

  const [selectedBrandId, setSelectedBrandId] = useState("");
  const [selectedModelId, setSelectedModelId] = useState("");
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");
  const [discountPercentage, setDiscountPercentage] = useState("");
  // The rule's time window and countdown choice (migration 133, confirmed with the person via mockup, option C): From / To in this
  // computer's local time ("" = straight away / no end), and when buyers see the countdown on the product page.
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [countdown, setCountdown] = useState("last3");
  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNowTick(Date.now()), 60000); return () => clearInterval(id); }, []);
  const [editingId, setEditingId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const load = () => {
    setLoadState("loading");
    Promise.all([fetchDiscountRules(getStoredToken()), fetchBrands()])
      .then(([r, b]) => { setRules(r); setBrands(b); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedBrandId) { setModels([]); return; }
    fetchModelsForBrand(selectedBrandId).then(setModels).catch(() => {});
  }, [selectedBrandId]);

  // Once this brand's real models have actually loaded (the effect
  // above), re-select whichever real model the rule being edited had
  // -- the model dropdown is genuinely empty until that load
  // completes, so this can't happen any earlier.
  useEffect(() => {
    if (!editingId) return;
    const rule = rules.find((r) => r.id === editingId);
    if (rule) setSelectedModelId(rule.modelId || "");
  }, [models]); // eslint-disable-line react-hooks/exhaustive-deps

  const resetForm = () => {
    setSelectedBrandId(""); setSelectedModelId(""); setYearFrom(""); setYearTo(""); setDiscountPercentage("");
    setStartsAt(""); setEndsAt(""); setCountdown("last3");
    setEditingId(null); setFormError(null);
  };

  const handleSubmit = async () => {
    if (!selectedBrandId) { setFormError("Select a brand -- every rule needs at least one."); return; }
    if (!discountPercentage) { setFormError("Enter a discount percentage."); return; }
    if (startsAt && endsAt && new Date(startsAt) >= new Date(endsAt)) { setFormError("The end must be after the start."); return; }
    setIsSubmitting(true);
    setFormError(null);
    const payload = {
      brandId: selectedBrandId,
      modelId: selectedModelId || null,
      yearFrom: yearFrom ? parseInt(yearFrom, 10) : null,
      yearTo: yearTo ? parseInt(yearTo, 10) : null,
      discountPercentage: parseFloat(discountPercentage),
      startsAt: startsAt ? new Date(startsAt).toISOString() : null,
      endsAt: endsAt ? new Date(endsAt).toISOString() : null,
      countdown,
    };
    try {
      if (editingId) {
        await updateDiscountRule(getStoredToken(), editingId, payload);
      } else {
        await createDiscountRule(getStoredToken(), payload);
      }
      resetForm();
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setFormError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (rule) => {
    setEditingId(rule.id);
    setSelectedBrandId(rule.brandId);
    setYearFrom(rule.yearFrom ? String(rule.yearFrom) : "");
    setYearTo(rule.yearTo ? String(rule.yearTo) : "");
    setDiscountPercentage(String(rule.discountPercentage));
    setStartsAt(toLocalInput(rule.startsAt)); setEndsAt(toLocalInput(rule.endsAt)); setCountdown(rule.countdown || "last3");
    setFormError(null);
  };

  const handleDelete = async (id) => {
    try {
      await deleteDiscountRule(getStoredToken(), id);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const inputStyle = { ...body, fontSize: 13, border: `1px solid ${C.line}`, borderRadius: 6, padding: "6px 10px" };

  return (
    <Card title="Discount rules" style={{ marginTop: 20 }}>
      <div style={{ padding: 16 }}>
        {loadState === "loading" && <div style={{ ...body, fontSize: 13, color: C.muted }}>Loading…</div>}
        {loadState === "error" && <div style={{ ...body, fontSize: 13, color: C.red }}>{errorMessage}</div>}
        {loadState === "ready" && (
          <>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end", marginBottom: 16 }}>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>Brand</div>
                <select style={inputStyle} value={selectedBrandId} onChange={(e) => { setSelectedBrandId(e.target.value); setSelectedModelId(""); }}>
                  <option value="">Select…</option>
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>Model (optional)</div>
                <select style={inputStyle} value={selectedModelId} onChange={(e) => setSelectedModelId(e.target.value)} disabled={!selectedBrandId}>
                  <option value="">Any model</option>
                  {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>Year from (optional)</div>
                <input type="number" style={{ ...inputStyle, width: 90 }} value={yearFrom} onChange={(e) => setYearFrom(e.target.value)} placeholder="e.g. 2015" />
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>Year to (optional)</div>
                <input type="number" style={{ ...inputStyle, width: 90 }} value={yearTo} onChange={(e) => setYearTo(e.target.value)} placeholder="e.g. 2019" />
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>Discount %</div>
                <input type="number" style={{ ...inputStyle, width: 80 }} value={discountPercentage} onChange={(e) => setDiscountPercentage(e.target.value)} placeholder="e.g. 20" />
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>From (empty = now)</div>
                <input type="datetime-local" style={inputStyle} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>To (empty = no end)</div>
                <input type="datetime-local" style={inputStyle} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
              </div>
              <div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 4 }}>Show countdown</div>
                <div style={{ display: "flex", gap: 6 }}>
                  {[["last3", "Last 3 days"], ["always", "Always"], ["never", "Never"]].map(([v, label]) => (
                    <button key={v} type="button" onClick={() => setCountdown(v)} disabled={!endsAt} title={endsAt ? "" : "Set an end date first"}
                      style={{ ...body, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "6px 12px", cursor: endsAt ? "pointer" : "default", opacity: endsAt ? 1 : 0.5,
                        color: countdown === v ? "#fff" : C.ink, background: countdown === v ? C.navy : "#fff", border: `1px solid ${countdown === v ? C.navy : C.line}` }}>{label}</button>
                  ))}
                </div>
              </div>
              <button onClick={handleSubmit} disabled={isSubmitting} style={{ ...body, fontSize: 12.5, fontWeight: 700, color: "#fff", background: isSubmitting ? "#D1D5DB" : C.signal, border: "none", borderRadius: 8, padding: "8px 16px", cursor: isSubmitting ? "default" : "pointer" }}>
                {isSubmitting ? "Saving…" : editingId ? "Update rule" : "Add rule"}
              </button>
              {editingId && (
                <button onClick={resetForm} style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.ink, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 16px", cursor: "pointer" }}>
                  Cancel
                </button>
              )}
            </div>
            {formError && <div style={{ ...body, fontSize: 12.5, color: C.red, marginBottom: 12 }}>{formError}</div>}

            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <Th>Brand</Th>
                  <Th>Model</Th>
                  <Th>Years</Th>
                  <Th>Discount</Th>
                  <Th>From</Th>
                  <Th>To</Th>
                  <Th>Countdown</Th>
                  <Th>Status</Th>
                  <Th></Th>
                </tr>
              </thead>
              <tbody>
                {rules.length === 0 && (
                  <tr><td colSpan={9} style={{ ...body, fontSize: 13, color: C.muted, padding: "13px 16px" }}>No discount rules yet.</td></tr>
                )}
                {rules.map((rule) => (
                  <tr key={rule.id}>
                    <Td>{rule.brandName}</Td>
                    <Td>{rule.modelName || "Any"}</Td>
                    <Td>{rule.yearFrom || rule.yearTo ? `${rule.yearFrom || "…"}–${rule.yearTo || "…"}` : "Any"}</Td>
                    <Td>{rule.discountPercentage}%</Td>
                    <Td>{rule.startsAt ? formatRuleDate(rule.startsAt) : "Now"}</Td>
                    <Td>{rule.endsAt ? formatRuleDate(rule.endsAt) : "No end"}</Td>
                    <Td>{!rule.endsAt ? "—" : rule.countdown === "always" ? "Always" : rule.countdown === "never" ? "Never" : "Last 3 days"}</Td>
                    <Td><RuleStatus rule={rule} now={nowTick} /></Td>
                    <Td>
                      <button onClick={() => handleEdit(rule)} style={{ background: "none", border: "none", cursor: "pointer", color: C.torque, fontSize: 12.5, marginRight: 8 }}>Edit</button>
                      <button onClick={() => handleDelete(rule.id)} style={{ background: "none", border: "none", cursor: "pointer", color: C.red, fontSize: 12.5 }}>Delete</button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </Card>
  );
}

// Discount rule dates (migration 133). The admin types local time in a datetime-local box; the server keeps the exact moment.
function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
function formatRuleDate(iso) {
  const d = new Date(iso);
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function timeLeft(ms) {
  const m = Math.max(0, Math.floor(ms / 60000)); const d = Math.floor(m / 1440); const h = Math.floor((m % 1440) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m % 60}m` : `${m % 60}m`;
}
// Active (with the time left when it has an end), Starts … (not begun yet) or Ended. Worked out from the dates, so it moves on by itself.
function RuleStatus({ rule, now }) {
  const start = rule.startsAt ? new Date(rule.startsAt).getTime() : null;
  const end = rule.endsAt ? new Date(rule.endsAt).getTime() : null;
  const pill = (text, color, bg) => <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color, background: bg, borderRadius: 999, padding: "3px 9px", whiteSpace: "nowrap" }}>{text}</span>;
  if (start && start > now) return pill(`Starts ${formatRuleDate(rule.startsAt)}`, "#2a5fd9", "#e8eefb");
  if (end && end <= now) return pill("Ended", "#6b7785", "#eef0f3");
  return pill(end ? `Active · ${timeLeft(end - now)} left` : "Active", "#17663a", "#e3f6ea");
}

// Real payment method management (new) -- confirmed with the person
// before building: photo required at creation (same rule as
// categories/brands), started deliberately empty (the previously
// hardcoded checkout methods -- Visa/Mastercard, Amazon Payment
// Services, PayPal, Google Pay -- are re-added manually here rather
// than auto-seeded), and country activation reuses the real,
// existing 40-country launch-market list rather than a separate one.
// The page's header (the common page design) above the payment methods screen.
function PaymentMethodsPage({ onSessionExpired }) {
  return <div><TopBar title="Payment Methods" subtitle="Control which payment methods buyers see, and in which countries." /><PaymentMethodsBody onSessionExpired={onSessionExpired} /></div>;
}

function PaymentMethodsBody({ onSessionExpired }) {
  const [methods, setMethods] = useState([]);
  const [countries, setCountries] = useState([]); // [{countryCode, countryName}]
  const [providers, setProviders] = useState([]); // [{providerId, label}]
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);

  const [newNameEn, setNewNameEn] = useState("");
  const [newNameAr, setNewNameAr] = useState("");
  const [newPhotoFile, setNewPhotoFile] = useState(null);
  const [newPhotoPreview, setNewPhotoPreview] = useState(null);
  const [newProviderId, setNewProviderId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [replacingPhotoId, setReplacingPhotoId] = useState(null);

  const [pendingDelete, setPendingDelete] = useState(null); // {id, nameEn}
  const [pendingEdit, setPendingEdit] = useState(null); // the full method object
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Real, opens the dedicated country-toggle sub-view for one method.
  const [openCountriesFor, setOpenCountriesFor] = useState(null); // the full method object
  const [togglingCountry, setTogglingCountry] = useState(null); // countryCode currently in flight
  const [togglingActiveId, setTogglingActiveId] = useState(null); // method id currently in flight for the master switch
  const [bulkActionInFlight, setBulkActionInFlight] = useState(false);
  const [countryQuery, setCountryQuery] = useState("");      // patch-financial-redesign

  const load = () => {
    setLoadState("loading");
    Promise.all([fetchPaymentMethods(getStoredToken()), fetchAvailableCountries(getStoredToken()), fetchAvailableProviders(getStoredToken())])
      .then(([m, c, p]) => { setMethods(m); setCountries(c); setProviders(p); setLoadState("ready"); })
      .catch((e) => {
        if (e instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(e.message); setLoadState("error");
      });
  };
  useEffect(load, []);

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewPhotoFile(file);
    setNewPhotoPreview(URL.createObjectURL(file));
  };

  const handleAdd = async () => {
    if (!newNameEn.trim()) { setErrorMessage("An English name is required."); return; }
    if (!newNameAr.trim()) { setErrorMessage("An Arabic name is required."); return; }
    if (!newPhotoFile) { setErrorMessage("A photo is required."); return; }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const token = getStoredToken();
      setIsUploadingPhoto(true);
      const uploadResult = await uploadImage(token, newPhotoFile);
      setIsUploadingPhoto(false);
      await createPaymentMethod(token, newNameEn.trim(), newNameAr.trim(), uploadResult.url, newProviderId || undefined);
      setNewNameEn(""); setNewNameAr(""); setNewPhotoFile(null); setNewPhotoPreview(null); setNewProviderId("");
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSubmitting(false);
      setIsUploadingPhoto(false);
    }
  };

  const handleReplacePhoto = async (id, file) => {
    if (!file) return;
    setReplacingPhotoId(id);
    setErrorMessage(null);
    try {
      const token = getStoredToken();
      const uploadResult = await uploadImage(token, file);
      await updatePaymentMethodPhoto(token, id, uploadResult.url);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setReplacingPhotoId(null);
    }
  };

  const handleMove = async (id, direction) => {
    try {
      setMethods(await movePaymentMethod(getStoredToken(), id, direction));
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message); // e.g. the real "already the first/last" message
    }
  };

  const handleDelete = async (id) => {
    try {
      await deletePaymentMethod(getStoredToken(), id);
      setPendingDelete(null);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleSaveEdit = async (values) => {
    setIsSavingEdit(true);
    setErrorMessage(null);
    try {
      await updatePaymentMethod(getStoredToken(), pendingEdit.id, values.nameEn.trim(), values.nameAr.trim(), values.providerId || undefined);
      setPendingEdit(null);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleToggleCountry = async (method, countryCode, isCurrentlyActive) => {
    setTogglingCountry(countryCode);
    setErrorMessage(null);
    try {
      const token = getStoredToken();
      if (isCurrentlyActive) await deactivatePaymentMethodCountry(token, method.id, countryCode);
      else await activatePaymentMethodCountry(token, method.id, countryCode);
      const refreshed = await fetchPaymentMethods(token);
      setMethods(refreshed);
      setOpenCountriesFor(refreshed.find((m) => m.id === method.id) || null);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setTogglingCountry(null);
    }
  };

  // Real, new -- the main list's own master on/off switch, separate
  // from and independent of any per-country setting.
  const handleToggleActive = async (method) => {
    setTogglingActiveId(method.id);
    setErrorMessage(null);
    try {
      const token = getStoredToken();
      await setPaymentMethodActive(token, method.id, !method.isActive);
      setMethods(await fetchPaymentMethods(token));
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setTogglingActiveId(null);
    }
  };

  // Real, new -- activates or deactivates all 40 real launch-market
  // countries for the method currently open in the country screen, in
  // a single real request rather than 40 separate ones.
  const handleBulkCountries = async (action) => {
    setBulkActionInFlight(true);
    setErrorMessage(null);
    try {
      const token = getStoredToken();
      await bulkSetPaymentMethodCountries(token, openCountriesFor.id, action);
      const refreshed = await fetchPaymentMethods(token);
      setMethods(refreshed);
      setOpenCountriesFor(refreshed.find((m) => m.id === openCountriesFor.id) || null);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setBulkActionInFlight(false);
    }
  };

  if (loadState === "loading") return <div style={{ ...body, fontSize: 12.5, color: C.muted, textAlign: "center", padding: 32 }}>Loading…</div>;

  // Real, dedicated country-toggle sub-view -- shown instead of the
  // main list when a specific method's countries are being edited.
  if (openCountriesFor) {
    // patch-financial-redesign: a navy band for the method, a search, Activate / Deactivate all, the countries as switch tiles
    const activeSet = new Set(openCountriesFor.activeCountries);
    const q = countryQuery.trim().toLowerCase();
    const shown = countries.filter((c) => !q || c.countryName.toLowerCase().includes(q) || c.countryCode.toLowerCase().includes(q));
    const pct = countries.length ? Math.round((activeSet.size / countries.length) * 100) : 0;
    return (
      <div>
        <div data-leap-header="" style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", padding: "18px 24px", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)` }}>
          <button onClick={() => { setOpenCountriesFor(null); setCountryQuery(""); }} aria-label="Back to Payment Methods" title="Back to Payment Methods" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color="#fff" /></button>
          <img src={openCountriesFor.photoUrl.startsWith("http") ? openCountriesFor.photoUrl : `${API_BASE_URL}${openCountriesFor.photoUrl}`} alt="" style={{ width: 48, height: 48, borderRadius: 12, objectFit: "cover", background: "#fff" }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: C.signal }}>Payment methods · countries</div>
            <div style={{ ...disp, fontSize: 22, fontWeight: 800, color: "#fff" }}>{openCountriesFor.nameEn}</div>
            <div style={{ ...body, fontSize: 12.5, color: C.onNavyMuted }}>{activeSet.size} of {countries.length} countries active</div>
          </div>
          <div style={{ marginLeft: "auto", minWidth: 200 }}>
            <div style={{ height: 8, borderRadius: 4, background: "rgba(255,255,255,0.15)", overflow: "hidden" }}><div style={{ height: "100%", width: `${pct}%`, background: C.signal }} /></div>
            <div style={{ ...mono, fontSize: 12, fontWeight: 800, color: "#fff", marginTop: 4, textAlign: "right" }}>{pct}%</div>
          </div>
        </div>
        <div style={{ padding: 24 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, height: 38, boxSizing: "border-box", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: "0 12px", width: 260 }}>
              <Search size={14} color={C.muted} />
              <input value={countryQuery} onChange={(e) => setCountryQuery(e.target.value)} placeholder="Search countries…" aria-label="Search countries" data-leap-plain="" style={{ ...body, fontSize: 12.5, border: "none", outline: "none", background: "none", width: "100%", color: C.ink }} />
            </div>
            <button disabled={bulkActionInFlight} onClick={() => handleBulkCountries("activate")} style={{ ...body, marginLeft: "auto", fontSize: 12.5, fontWeight: 800, height: 38, padding: "0 14px", borderRadius: 10, border: `1px solid ${C.gauge}`, background: C.gaugeBg, color: C.gaugeInk, cursor: bulkActionInFlight ? "default" : "pointer" }}>Activate all</button>
            <button disabled={bulkActionInFlight} onClick={() => handleBulkCountries("deactivate")} style={{ ...body, fontSize: 12.5, fontWeight: 700, height: 38, padding: "0 14px", borderRadius: 10, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, cursor: bulkActionInFlight ? "default" : "pointer" }}>Deactivate all</button>
          </div>
          {errorMessage && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px", marginBottom: 12 }}>{errorMessage}</div>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 10 }}>
            {shown.map((c) => {
              const isActive = activeSet.has(c.countryCode);
              const isToggling = togglingCountry === c.countryCode;
              return (
                <button key={c.countryCode} type="button" disabled={isToggling} aria-pressed={isActive} onClick={() => handleToggleCountry(openCountriesFor, c.countryCode, isActive)}
                  style={{ ...body, display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 12, border: `1.5px solid ${isActive ? C.gauge : C.line}`, background: isActive ? "#F3FAF6" : "#fff", cursor: isToggling ? "default" : "pointer", textAlign: "left", opacity: isToggling ? 0.6 : 1 }}>
                  <span style={{ ...mono, fontSize: 11, fontWeight: 800, color: isActive ? C.gaugeInk : C.muted, background: isActive ? C.gaugeBg : C.surfaceHigh, borderRadius: 6, padding: "2px 6px" }}>{c.countryCode}</span>
                  <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: C.ink }}>{c.countryName}</span>
                  <span style={{ width: 36, height: 20, borderRadius: 20, background: isActive ? C.gauge : "#D1D5DB", position: "relative", flexShrink: 0 }}>
                    <span style={{ position: "absolute", top: 2, left: isActive ? 18 : 2, width: 16, height: 16, borderRadius: "50%", background: "#fff", transition: "left 0.15s" }} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // patch-financial-redesign: number tiles, the add form in a gold card, the methods as cards
  const methodSrc = (url) => (url.startsWith("http") ? url : `${API_BASE_URL}${url}`);
  const noProvider = methods.filter((m) => !m.providerId).length;
  const activeCount = methods.filter((m) => m.isActive).length;
  const tile = (value, label, tone) => (
    <div key={label} style={{ background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 14, padding: "11px 16px", boxShadow: "0 6px 16px rgba(7,32,47,0.18)" }}>      {/* patch-financial-navy */}
      <div style={{ ...mono, fontSize: 22, fontWeight: 800, color: tone === "red" ? "#FF8A7A" : tone === "green" ? "#6FD39A" : "#fff" }}>{value}</div>
      <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>{label}</div>
    </div>
  );
  return (
    <div style={{ padding: 24 }}>
      {errorMessage && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px", marginBottom: 14 }}>{errorMessage}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 16 }}>
        {tile(methods.length, methods.length === 1 ? "payment method" : "payment methods")}
        {tile(activeCount, "turned on", "green")}
        {tile(noProvider, "without a gateway", noProvider > 0 ? "red" : null)}
        {tile(countries.length, "countries")}
      </div>

      <div style={{ border: `1px solid ${C.signal}`, background: C.goldTint, borderRadius: 14, padding: 14, marginBottom: 18, boxShadow: `inset 4px 0 0 ${C.navy}` }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
          <span style={{ ...disp, fontSize: 14.5, fontWeight: 800, color: C.ink }}>Add a payment method</span>
          <span style={{ ...body, fontSize: 11.5, color: C.muted }}>the name buyers see in English and Arabic, its logo, and the gateway that charges it</span>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <input value={newNameEn} onChange={(e) => setNewNameEn(e.target.value)} placeholder="English name (e.g. Visa / Mastercard)" style={{ ...body, flex: "1 1 200px", height: 40, boxSizing: "border-box", border: `1px solid ${C.lineStrong}`, borderRadius: 10, padding: "0 12px", fontSize: 13, background: "#fff" }} />
          <input value={newNameAr} onChange={(e) => setNewNameAr(e.target.value)} placeholder="Arabic name" dir="rtl" style={{ ...body, flex: "1 1 180px", height: 40, boxSizing: "border-box", border: `1px solid ${C.lineStrong}`, borderRadius: 10, padding: "0 12px", fontSize: 13, background: "#fff" }} />
          <select value={newProviderId} onChange={(e) => setNewProviderId(e.target.value)} style={{ ...body, height: 40, border: `1px solid ${C.lineStrong}`, borderRadius: 10, padding: "0 12px", fontSize: 12.5, background: "#fff" }}>
            <option value="">Provider (optional, can set later)</option>
            {providers.map((p) => (
              <option key={p.providerId} value={p.providerId}>{p.label}</option>
            ))}
          </select>
          <label style={{ ...body, display: "flex", alignItems: "center", gap: 8, height: 40, boxSizing: "border-box", border: `1px dashed ${newPhotoFile ? C.gauge : C.lineStrong}`, borderRadius: 10, padding: "0 12px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", color: newPhotoFile ? C.gaugeInk : C.ink, background: "#fff" }}>
            {newPhotoPreview ? <img src={newPhotoPreview} alt="" style={{ width: 26, height: 26, borderRadius: 6, objectFit: "cover" }} /> : <ImagePlus size={15} color={C.muted} />}
            {newPhotoFile ? "Photo selected" : "Choose photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoSelect} style={{ display: "none" }} />
          </label>
          <button disabled={isSubmitting} onClick={handleAdd} style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 40, padding: "0 16px", borderRadius: 10, border: `1px solid ${isSubmitting ? "#D1D5DB" : C.signalDark}`, background: isSubmitting ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 800, cursor: isSubmitting ? "default" : "pointer" }}>
            <Plus size={15} /> {isUploadingPhoto ? "Uploading…" : "Add"}
          </button>
        </div>
      </div>

      {methods.length === 0 && <div style={{ ...body, fontSize: 13, color: C.muted, textAlign: "center", padding: 28, border: `1px dashed ${C.lineStrong}`, borderRadius: 12, background: "#fff" }}>No payment methods yet.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 14 }}>
        {methods.map((m, i) => {
          const pct = countries.length ? Math.round((m.activeCountries.length / countries.length) * 100) : 0;
          const providerLabel = m.providerId ? (providers.find((p) => p.providerId === m.providerId)?.label || m.providerId) : null;
          return (
            <div key={m.id} data-testid="payment-method-card" style={{ background: "#fff", border: `1px solid ${m.isActive ? C.line : C.lineStrong}`, borderRadius: 14, boxShadow: "0 2px 8px rgba(11,49,70,0.08)", overflow: "hidden", display: "flex", flexDirection: "column", opacity: m.isActive ? 1 : 0.8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", background: m.isActive ? `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})` : "#5B6B78" }}>
                <label title="Click to replace this photo" style={{ position: "relative", width: 52, height: 52, borderRadius: 12, flexShrink: 0, cursor: replacingPhotoId === m.id ? "default" : "pointer", display: "block", border: `1px solid ${C.line}`, overflow: "hidden", background: C.surfaceHigh }}>
                  <img src={methodSrc(m.photoUrl)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", opacity: replacingPhotoId === m.id ? 0.5 : 1 }} />
                  <input type="file" accept="image/jpeg,image/png,image/webp" disabled={replacingPhotoId === m.id} onChange={(e) => handleReplacePhoto(m.id, e.target.files?.[0])} style={{ display: "none" }} />
                </label>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ ...body, fontSize: 14.5, fontWeight: 800, color: "#fff" }}>{m.nameEn}</div>
                  <div dir="rtl" style={{ ...body, fontSize: 12, color: C.onNavyMuted, textAlign: "left" }}>{m.nameAr}</div>
                </div>
                <button
                  disabled={togglingActiveId === m.id}
                  onClick={() => handleToggleActive(m)}
                  aria-label={m.isActive ? `Turn off ${m.nameEn}` : `Turn on ${m.nameEn}`}
                  title={m.isActive ? "Active everywhere it's turned on per-country" : "Disabled everywhere, regardless of country settings"}
                  style={{ width: 42, height: 24, borderRadius: 20, border: "none", cursor: togglingActiveId === m.id ? "default" : "pointer", background: m.isActive ? C.gauge : "#D1D5DB", position: "relative", transition: "background 0.15s", opacity: togglingActiveId === m.id ? 0.6 : 1, flexShrink: 0 }}
                >
                  <span style={{ position: "absolute", top: 3, left: m.isActive ? 21 : 3, width: 18, height: 18, borderRadius: "50%", background: "#fff", transition: "left 0.15s" }} />
                </button>
              </div>
              <div style={{ padding: "0 14px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
                {providerLabel
                  ? <span style={{ ...body, alignSelf: "flex-start", fontSize: 11.5, fontWeight: 800, color: C.torqueInk, background: C.torqueBg, borderRadius: 999, padding: "3px 10px" }}>Gateway: {providerLabel}</span>
                  : <span style={{ ...body, alignSelf: "flex-start", fontSize: 11.5, fontWeight: 800, color: C.redInk, background: C.redBg, borderRadius: 999, padding: "3px 10px" }}>No provider set — can't be checked out with</span>}
                <button onClick={() => setOpenCountriesFor(m)} style={{ ...body, textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer" }}>
                  <span style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, color: C.ink }}><span>{m.activeCountries.length} of {countries.length} countries active</span><span style={{ color: C.torque }}>Countries →</span></span>
                  <span style={{ display: "block", height: 6, borderRadius: 3, background: "#E8EBEF", overflow: "hidden", marginTop: 5 }}><span style={{ display: "block", height: "100%", width: `${pct}%`, background: m.isActive ? C.gauge : C.muted }} /></span>
                </button>
              </div>
              <div style={{ marginTop: "auto", display: "flex", alignItems: "center", gap: 6, padding: "9px 12px", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh, borderRadius: "0 0 14px 14px" }}>
                <span style={{ ...body, fontSize: 11.5, fontWeight: 700, color: m.isActive ? C.gaugeInk : C.muted }}>{m.isActive ? "● On" : "○ Off"}</span>
                <span style={{ marginLeft: "auto", display: "inline-flex", gap: 4 }}>
                  <button onClick={() => handleMove(m.id, "up")} disabled={i === 0} title="Move up" aria-label={`Move ${m.nameEn} up`} style={{ width: 28, height: 28, borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", cursor: i === 0 ? "default" : "pointer", opacity: i === 0 ? 0.3 : 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}><ChevronUp size={14} color={C.ink} /></button>
                  <button onClick={() => handleMove(m.id, "down")} disabled={i === methods.length - 1} title="Move down" aria-label={`Move ${m.nameEn} down`} style={{ width: 28, height: 28, borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", cursor: i === methods.length - 1 ? "default" : "pointer", opacity: i === methods.length - 1 ? 0.3 : 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}><ChevronDown size={14} color={C.ink} /></button>
                  <button onClick={() => setPendingEdit(m)} title="Edit" aria-label={`Edit ${m.nameEn}`} style={{ width: 28, height: 28, borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}><Pencil size={13} color={C.torque} /></button>
                  <button onClick={() => setPendingDelete({ id: m.id, nameEn: m.nameEn })} title="Delete" aria-label={`Delete ${m.nameEn}`} style={{ width: 28, height: 28, borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}><X size={14} color={C.red} /></button>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        isOpen={!!pendingDelete}
        title={`Delete "${pendingDelete?.nameEn}"?`}
        onConfirm={() => handleDelete(pendingDelete.id)}
        onCancel={() => setPendingDelete(null)}
      />
      <EditDialog
        isOpen={!!pendingEdit}
        title={`Edit "${pendingEdit?.nameEn}"`}
        fields={pendingEdit ? [
          { key: "nameEn", label: "English name", value: pendingEdit.nameEn },
          { key: "nameAr", label: "Arabic name", value: pendingEdit.nameAr, dir: "rtl" },
          { key: "providerId", label: "Gateway provider (which real service actually charges the buyer)", value: pendingEdit.providerId || "", options: providers.map((p) => ({ value: p.providerId, label: p.label })) },
        ] : []}
        onSave={handleSaveEdit}
        onCancel={() => setPendingEdit(null)}
        errorMessage={errorMessage}
        isSaving={isSavingEdit}
      />
    </div>
  );
}

// Real, new -- the actual credential "set up page" system (separate
// from PaymentMethodsPage's own display/catalog layer above). Lists
// every known real gateway provider and its real configuration
// status, and opens a dedicated real setup form per provider with
// fields rendered dynamically from what the real backend returns
// (rather than hardcoding each provider's own shape here) -- Stripe
// needs 2 real fields, Amazon Payment Services needs 5, etc.
// The page's header (the common page design) above the payment providers screen.
function PaymentProvidersPage({ onSessionExpired }) {
  return <div><TopBar title="Payment Providers" subtitle="Connect each payment method to its real gateway. Credentials are encrypted and never shown in full once saved." /><PaymentProvidersBody onSessionExpired={onSessionExpired} /></div>;
}

// patch-payment-providers-navy: the Payment Providers page redesigned. The list: a navy summary whose three numbers are also the filters
// (Ready / Needs attention / Not set up) with a search; one card per provider with a navy head (initial, name, status), the fields it needs
// with a tick when saved, and the payment methods that charge through it (from Payment Methods). "Needs attention": keys that cannot be opened,
// keys only partly filled, or a switched-on payment method that uses a provider not set up. The provider page: the form on the left (each
// field says if it is saved), on the right who uses it, when it was saved, how the keys are kept, and Clear.
function providerState(p, methods) {
  const fields = p.fields || [];
  const filled = fields.filter((f) => f.value).length;
  const usedBy = methods.filter((m) => m.providerId === p.providerId);
  const usedActive = usedBy.filter((m) => m.isActive);
  if (p.unreadable) return { key: "attention", tone: "red", label: "Saved keys can't be opened", note: "They were locked with another encryption key: enter them again.", filled: 0, usedBy, usedActive };
  if (p.isConfigured) return { key: "ready", tone: "green", label: "Ready", note: null, filled, usedBy, usedActive };
  if (filled > 0) return { key: "attention", tone: "amber", label: `${fields.length - filled} of ${fields.length} fields missing`, note: "Fill the missing fields so it can charge.", filled, usedBy, usedActive };
  if (usedActive.length) return { key: "attention", tone: "red", label: "Used but not set up", note: `${usedActive.map((m) => m.nameEn).join(", ")} ${usedActive.length === 1 ? "is" : "are"} switched on but cannot charge.`, filled, usedBy, usedActive };
  return { key: "none", tone: "grey", label: "Not set up", note: null, filled, usedBy, usedActive };
}
const PP_TONE = { green: ["#6FD39A", "rgba(111,211,154,0.16)", C.gaugeInk, C.gaugeBg], amber: [C.signal, "rgba(249,179,23,0.16)", C.amberInk, C.amberBg], red: ["#FF8A7A", "rgba(255,138,122,0.16)", C.redInk, C.redBg], grey: ["#C9D6E0", "rgba(255,255,255,0.1)", C.muted, "#EEEFF1"] };

function PaymentProvidersBody({ onSessionExpired }) {
  const [providers, setProviders] = useState([]);
  const [methods, setMethods] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [openProvider, setOpenProvider] = useState(null); // the full provider object currently being edited
  const [formValues, setFormValues] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [pendingClear, setPendingClear] = useState(null); // {providerId, label}
  const [show, setShow] = useState("all");
  const [query, setQuery] = useState("");
  const [shown, setShownSecret] = useState({});

  const load = () => {
    setLoadState("loading"); setErrorMessage(null);
    fetchPaymentMethods(getStoredToken()).then((m) => setMethods(Array.isArray(m) ? m : [])).catch(() => {});      // only for "Used by": the page works without it
    fetchPaymentProviders(getStoredToken())
      .then((data) => { setProviders(data); setLoadState("ready"); })
      .catch((e) => {
        if (e instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(e.message); setLoadState("error");
      });
  };
  useEffect(load, []);

  const handleOpenProvider = (provider) => {
    setOpenProvider(provider);
    setErrorMessage(null);
    setShownSecret({});
    // non-secret fields pre-fill with their current value; secret fields start empty (empty = keep the saved one)
    const initial = {};
    for (const f of provider.fields) initial[f.key] = f.secret ? "" : f.value;
    setFormValues(initial);
  };

  const handleSave = async () => {
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await savePaymentProviderCredentials(getStoredToken(), openProvider.providerId, formValues);
      setOpenProvider(null);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleClear = async (providerId) => {
    try {
      await deletePaymentProviderCredentials(getStoredToken(), providerId);
      setPendingClear(null);
      setOpenProvider(null);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const NAVY = `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`;
  const BAND = `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`;
  const cap = { ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal };
  const when = (d) => (d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : null);
  const pill = (st, onNavy) => {
    const [fgN, bgN, fg, bg] = PP_TONE[st.tone];
    return <span style={{ ...body, fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap", padding: "3px 10px", borderRadius: 999, color: onNavy ? fgN : fg, background: onNavy ? bgN : bg }}>{st.tone === "green" ? "● " : st.tone === "grey" ? "○ " : "! "}{st.label}</span>;
  };
  const methodChip = (m) => <span key={m.id} title={m.isActive ? "Switched on" : "Switched off"} style={{ ...body, fontSize: 11.5, fontWeight: 700, padding: "2px 9px", borderRadius: 999, border: `1px solid ${m.isActive ? C.navy : C.line}`, background: m.isActive ? "#E6EEF5" : "#fff", color: m.isActive ? C.navy : C.muted, textDecoration: m.isActive ? "none" : "line-through" }}>{m.nameEn}</span>;

  if (loadState === "loading") return <div style={{ ...body, fontSize: 12.5, color: C.muted, textAlign: "center", padding: 32 }}>Loading…</div>;
  if (loadState === "error") {
    return (
      <div style={{ padding: 24 }}>
        <div role="alert" style={{ ...body, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", background: C.redBg, border: "1px solid #EBC2BD", borderRadius: 14, padding: "14px 16px", boxShadow: `inset 4px 0 0 ${C.red}` }}>
          <AlertTriangle size={18} color={C.red} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 800, color: C.redInk }}>The providers could not be loaded</div>
            <div style={{ fontSize: 12.5, color: C.redInk, marginTop: 2 }}>{errorMessage}</div>
          </div>
          <button type="button" onClick={load} style={{ ...body, height: 36, padding: "0 16px", borderRadius: 9, border: "none", background: C.navy, color: "#fff", fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>Try again</button>
        </div>
      </div>
    );
  }

  if (openProvider) {
    const st = providerState(openProvider, methods);
    const changed = openProvider.fields.some((f) => (f.secret ? (formValues[f.key] || "") !== "" : (formValues[f.key] ?? "") !== (f.value || "")));
    const hasSaved = openProvider.isConfigured || openProvider.unreadable || st.filled > 0;
    return (
      <div>
        <div data-leap-header="" style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", padding: "18px 24px", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)` }}>
          <button onClick={() => setOpenProvider(null)} aria-label="Back to Payment Providers" title="Back to Payment Providers" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color="#fff" /></button>
          <span style={{ width: 48, height: 48, borderRadius: 12, background: C.signal, color: C.onSignal, display: "flex", alignItems: "center", justifyContent: "center", ...disp, fontSize: 18, fontWeight: 800 }}>{String(openProvider.label || "?").charAt(0).toUpperCase()}</span>
          <div style={{ minWidth: 0 }}>
            <div style={cap}>Payment provider</div>
            <div style={{ ...disp, fontSize: 22, fontWeight: 800, color: "#fff" }}>{openProvider.label}</div>
          </div>
          <span style={{ marginLeft: "auto" }}>{pill(st, true)}</span>
        </div>
        <div style={{ padding: 24, display: "grid", gridTemplateColumns: "minmax(0, 1fr) 300px", gap: 18, alignItems: "start", maxWidth: 1180 }}>
          <div style={{ minWidth: 0 }}>
            {errorMessage && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px", marginBottom: 12 }}>{errorMessage}</div>}
            {st.note && <div role="alert" style={{ ...body, fontSize: 12.5, color: st.tone === "amber" ? C.amberInk : C.redInk, background: st.tone === "amber" ? C.amberBg : C.redBg, borderRadius: 10, padding: "9px 12px", marginBottom: 12, boxShadow: `inset 4px 0 0 ${st.tone === "amber" ? C.signal : C.red}` }}>{openProvider.unreadable ? `The keys saved for ${openProvider.label} were locked with another encryption key, so they cannot be opened (they do not work now either). Type every field again and save, or clear them.` : st.note}</div>}
            <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.05), 0 6px 16px rgba(11,49,70,0.06)", overflow: "hidden" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 18px", background: BAND }}>
                <span style={{ width: 4, height: 18, borderRadius: 2, background: C.signal }} />
                <span style={{ ...disp, fontSize: 14.5, fontWeight: 800, color: "#fff" }}>Keys</span>
                <span style={{ ...body, marginLeft: "auto", fontSize: 11.5, color: C.onNavyMuted }}>{st.filled} of {openProvider.fields.length} saved</span>
              </div>
              <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
                {openProvider.fields.map((f, i) => {
                  const saved = Boolean(f.value);
                  const visible = shown[f.key];
                  return (
                    <label key={f.key} style={{ display: "block" }}>
                      <span style={{ ...body, display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 800, color: C.ink, marginBottom: 5 }}>
                        <span style={{ ...mono, width: 20, height: 20, borderRadius: "50%", flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10.5, fontWeight: 900, background: saved ? C.navy : C.surfaceHigh, color: saved ? C.signal : C.muted, border: saved ? "none" : `1px solid ${C.line}` }}>{saved ? "✓" : i + 1}</span>
                        <span style={{ minWidth: 0 }}>{f.label}</span>
                        {f.secret && <span style={{ ...body, display: "inline-flex", alignItems: "center", gap: 3, fontSize: 10.5, fontWeight: 800, color: C.amberInk, background: C.amberBg, borderRadius: 999, padding: "1px 7px" }}><Key size={10} /> secret</span>}
                        {f.secret && saved && <span style={{ ...mono, marginLeft: "auto", fontSize: 10.5, fontWeight: 700, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 999, padding: "1px 8px", whiteSpace: "nowrap" }}>saved: {f.value}</span>}
                      </span>
                      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <input
                          type={f.secret && !visible ? "password" : "text"}
                          value={formValues[f.key] ?? ""}
                          onChange={(e) => setFormValues((v) => ({ ...v, [f.key]: e.target.value }))}
                          placeholder={f.secret && saved ? "Leave empty to keep the saved one" : ""}
                          autoComplete="off"
                          style={{ ...body, ...(f.secret ? mono : {}), flex: 1, minWidth: 0, boxSizing: "border-box", height: 40, border: `1px solid ${C.lineStrong}`, borderRadius: 10, padding: "0 12px", fontSize: 13, boxShadow: `inset 3px 0 0 ${saved ? C.navy : C.line}` }}
                        />
                        {f.secret && <button type="button" onClick={(e) => { e.preventDefault(); setShownSecret((x) => ({ ...x, [f.key]: !x[f.key] })); }} aria-label={visible ? `Hide ${f.label}` : `Show ${f.label}`} style={{ ...body, height: 40, padding: "0 12px", borderRadius: 10, border: `1px solid ${C.line}`, background: "#fff", color: C.navy, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>{visible ? "Hide" : "Show"}</button>}
                      </span>
                    </label>
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "12px 18px", background: C.surfaceHigh, borderTop: `1px solid ${C.line}` }}>
                <span style={{ ...body, fontSize: 12, color: C.muted }}>{changed ? "Not saved yet" : "Nothing changed"}</span>
                <button disabled={isSaving || !changed} onClick={handleSave} style={{ ...body, marginLeft: "auto", height: 40, padding: "0 26px", borderRadius: 10, border: "none", background: isSaving || !changed ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13.5, fontWeight: 800, cursor: isSaving || !changed ? "default" : "pointer" }}>
                  {isSaving ? "Saving…" : "Save keys"}
                </button>
              </div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: NAVY, borderRadius: 14, padding: 16, color: "#fff", boxShadow: "0 8px 24px rgba(7,32,47,0.22)" }}>
              <div style={cap}>Payment methods using it</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                {st.usedBy.length ? st.usedBy.map((m) => <span key={m.id} style={{ ...body, fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: m.isActive ? "rgba(255,255,255,0.12)" : "transparent", border: "1px solid rgba(255,255,255,0.2)", color: m.isActive ? "#fff" : C.onNavyMuted, textDecoration: m.isActive ? "none" : "line-through" }}>{m.nameEn}</span>)
                  : <span style={{ ...body, fontSize: 12.5, color: C.onNavyMuted }}>None yet: choose this provider on a method in Payment Methods.</span>}
              </div>
              <div style={{ height: 1, background: "rgba(255,255,255,0.12)", margin: "14px 0" }} />
              <div style={cap}>Last saved</div>
              <div style={{ ...body, fontSize: 13, fontWeight: 700, marginTop: 4 }}>{when(openProvider.updatedAt) || "Never"}</div>
            </div>
            <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 14, boxShadow: `inset 4px 0 0 ${C.navy}` }}>
              <div style={{ ...body, display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 800, color: C.ink }}><Key size={14} color={C.navy} /> How the keys are kept</div>
              <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 6, lineHeight: 1.5 }}>Locked (encrypted) before they are stored, and never shown in full again: a secret shows only its last 4 characters. Leave a secret empty to keep the saved one.</div>
            </div>
            {hasSaved && (
              <button onClick={() => setPendingClear({ providerId: openProvider.providerId, label: openProvider.label })} style={{ ...body, height: 40, borderRadius: 10, border: `1px solid ${C.red}`, background: "#fff", color: C.red, fontSize: 13, fontWeight: 800, cursor: "pointer" }}>
                Clear the saved keys
              </button>
            )}
          </div>
        </div>
        <ConfirmDialog
          isOpen={!!pendingClear}
          title={`Clear ${pendingClear?.label} credentials?`}
          message="This immediately stops any real transactions through this provider until it's set up again."
          onConfirm={() => handleClear(pendingClear.providerId)}
          onCancel={() => setPendingClear(null)}
        />
      </div>
    );
  }

  const rows = providers.map((p) => ({ p, st: providerState(p, methods) }));
  const count = (k) => rows.filter((r) => k === "all" || r.st.key === k).length;
  const q = query.trim().toLowerCase();
  const list = rows.filter((r) => (show === "all" || r.st.key === show) && (!q || r.p.label.toLowerCase().includes(q) || r.st.usedBy.some((m) => String(m.nameEn).toLowerCase().includes(q))))
    .sort((a, b) => ({ attention: 0, ready: 1, none: 2 }[a.st.key] - { attention: 0, ready: 1, none: 2 }[b.st.key]));
  const tiles = [["ready", "Ready", "can charge now", "#6FD39A"], ["attention", "Needs attention", "fix before they can charge", "#FF8A7A"], ["none", "Not set up", "no keys saved", "#fff"]];
  return (
    <div style={{ padding: "16px 20px 24px" }}>
      <div data-testid="providers-kpis" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
        {tiles.map(([id, label, note, color]) => (
          <button key={id} type="button" aria-pressed={show === id} onClick={() => setShow(show === id ? "all" : id)}
            style={{ ...body, textAlign: "left", cursor: "pointer", border: "none", borderRadius: 12, padding: "10px 14px", color: "#fff", background: NAVY, boxShadow: show === id ? `0 0 0 2px ${C.signal}, 0 6px 16px rgba(7,32,47,.25)` : "0 6px 16px rgba(7,32,47,.18)" }}>
            <div style={cap}>{label}</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 2 }}>
              <span style={{ ...mono, fontSize: 22, fontWeight: 700, color: count(id) && id !== "none" ? color : "#fff" }}>{count(id)}</span>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: C.onNavyMuted }}>{note}</span>
            </div>
          </button>
        ))}
      </div>
      <div style={{ marginTop: 10, padding: "8px 10px", borderRadius: 12, background: BAND, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div role="group" aria-label="Which providers" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {[["all", "All"], ["attention", "Needs attention"], ["ready", "Ready"], ["none", "Not set up"]].map(([id, label]) => {
            const active = show === id; const red = id === "attention" && count("attention") > 0 && !active;
            return (
              <button key={id} type="button" aria-pressed={active} onClick={() => setShow(id)}
                style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 10px", borderRadius: 8, border: "none", cursor: "pointer", whiteSpace: "nowrap", background: active ? C.signal : "transparent", color: active ? C.onSignal : "#C9D6E0", fontSize: 12.5, fontWeight: 700 }}>
                {label}
                <span aria-hidden="true" style={{ ...mono, fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "1px 7px", background: red ? C.red : active ? C.navy : "rgba(255,255,255,0.12)", color: red ? "#fff" : active ? C.signal : "#fff" }}>{count(id)}</span>
              </button>
            );
          })}
        </div>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="🔎 Search a provider or method…" aria-label="Search providers"
          style={{ ...body, marginLeft: "auto", height: 32, width: 240, maxWidth: "100%", boxSizing: "border-box", padding: "0 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.22)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 12.5, outline: "none" }} />
      </div>
      <div style={{ ...body, fontSize: 12, color: C.muted, margin: "10px 2px 0" }}>Each payment method charges through one of these providers. Open one to enter or change its keys.</div>
      {list.length === 0 && <div style={{ ...body, marginTop: 14, padding: 28, textAlign: "center", fontSize: 13, color: C.muted, background: "#fff", border: `1px dashed ${C.lineStrong}`, borderRadius: 14 }}>No provider in this list.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 14, marginTop: 14 }}>
        {list.map(({ p, st }) => {
          const edge = st.tone === "red" ? C.red : st.tone === "amber" ? C.signal : st.tone === "green" ? "#1E9D6B" : C.line;
          return (
            <div key={p.providerId} data-testid="provider-card" onClick={() => handleOpenProvider(p)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") handleOpenProvider(p); }}
              style={{ background: "#fff", border: `1px solid ${st.key === "attention" ? edge : C.line}`, borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.05), 0 6px 16px rgba(11,49,70,0.06)", cursor: "pointer", display: "flex", flexDirection: "column", overflow: "hidden" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", background: BAND, boxShadow: `inset 0 -3px 0 ${edge}` }}>
                <span style={{ width: 40, height: 40, borderRadius: 11, background: st.key === "ready" ? C.signal : "rgba(255,255,255,0.1)", color: st.key === "ready" ? C.onSignal : "#fff", border: st.key === "ready" ? "none" : "1px solid rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", ...disp, fontSize: 16, fontWeight: 800, flexShrink: 0 }}>{String(p.label || "?").charAt(0).toUpperCase()}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ ...body, fontSize: 14, fontWeight: 800, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.label}</div>
                  <div style={{ marginTop: 3 }}>{pill(st, true)}</div>
                </div>
              </div>
              <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {(p.fields || []).map((f) => (
                    <div key={f.key} style={{ ...body, display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: f.value ? C.ink : C.muted }}>
                      <span style={{ width: 16, height: 16, borderRadius: "50%", flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 9.5, fontWeight: 900, background: f.value ? C.navy : "transparent", color: C.signal, border: f.value ? "none" : `1px solid ${C.lineStrong}` }}>{f.value ? "✓" : ""}</span>
                      <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{f.label.split(":")[0].split(" (")[0]}</span>
                      {f.secret && <Key size={11} color={C.amber} />}
                    </div>
                  ))}
                </div>
                {st.note && st.tone !== "grey" && <div style={{ ...body, fontSize: 11.5, fontWeight: 600, color: st.tone === "amber" ? C.amberInk : C.redInk, background: st.tone === "amber" ? C.amberBg : C.redBg, borderRadius: 8, padding: "6px 9px" }}>{st.note}</div>}
                <div>
                  <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted, marginBottom: 5 }}>Used by</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>{st.usedBy.length ? st.usedBy.map(methodChip) : <span style={{ ...body, fontSize: 12, color: C.muted }}>No payment method yet</span>}</div>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 14px", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh }}>
                <span style={{ ...body, fontSize: 11.5, color: C.muted }}>{p.updatedAt ? `Saved ${when(p.updatedAt)}` : "Never saved"}</span>
                <span style={{ ...body, marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 800, color: C.navy }}>{st.key === "ready" ? "Edit keys" : st.key === "attention" ? "Fix it" : "Set up"} <ChevronRight size={14} color={C.navy} /></span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Real queue of every flagged hub shipment across all orders — the
// actual answer to "where do I find a flagged issue," which before this
// existed had no answer at all beyond already knowing which order to
// open. See services/api/src/modules/hub/routes.js's GET /hub/flagged.
const DAMAGE_TYPE_LABELS = { physical_damage: "Physical damage", water_damage: "Water damage", missing_parts: "Missing parts", wrong_item: "Wrong item", other: "Other" };

// Fault cases (migration 091): where a confirmed real fault currently is, and who has to act next.
const FAULT_STATUS = {
  awaiting_supplier: { label: "Waiting for the supplier", color: C.amber, bg: C.amberBg },
  awaiting_admin: { label: "Supplier answered — your decision", color: C.torque, bg: C.torqueBg },
  refund_pending: { label: "Refund to issue", color: C.red, bg: C.redBg },
  replacement_pending: { label: "Replacement on its way", color: C.torque, bg: C.torqueBg },
  completed: { label: "Completed", color: C.gauge, bg: C.gaugeBg },
};
const REPLACEMENT_STAGE = { waiting_for_supplier: "waiting for the supplier to ship it", at_hub: "at the inspection hub", shipped_to_buyer: "shipped to the buyer", delivered: "delivered to the buyer" };
const HUB_RETURN_LABELS = { returned: "Returned to the supplier", discarded: "Discarded at the hub" };
const COST_BEARER_LABELS = { supplier: "The supplier", leap: "Leap" };
const usd2 = (n) => `$${Number(n).toFixed(2)}`;      // the BUYER's dollars
const cny2s = (n, cur) => `${({ SAR: "SAR ", TRY: "₺" })[cur] || "¥"}${Number(n).toFixed(2)}`;     // what the SUPPLIER is paid, in their own currency (patch-lang-currency-fixes)

// "Real fault" dialog: which items are faulty, and who bears the cost. (Custom rather than EditDialog,
// which has no checkboxes.) Everything defaults to the safe choice: all items ticked, supplier pays.
function FaultCaseDialog({ shipment, onCancel, onSubmit, isSaving, errorMessage }) {
  const [costBearer, setCostBearer] = useState("supplier");
  const [notes, setNotes] = useState("");
  const [overruleReason, setOverruleReason] = useState("");      // patch-fault-overrule-reason
  const overruled = shipment.supplierAnswer === "decline";
  const reasonMissing = overruled && overruleReason.trim().length < 3;
  const label = { ...body, display: "block", fontSize: 11.5, fontWeight: 700, color: C.muted, margin: "14px 0 6px" };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(7,32,47,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
      <div role="dialog" aria-label="Confirm a real fault" style={{ background: "#fff", borderRadius: 12, padding: 20, width: 460, maxWidth: "92%", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 12px 32px rgba(0,0,0,0.2)" }}>
        <p style={{ ...disp, fontSize: 16, fontWeight: 700, color: C.ink, margin: "0 0 4px" }}>Real fault — {shipment.orderId}</p>
        <p style={{ ...body, fontSize: 12.5, color: C.muted, margin: 0 }}>
          The hub will be told to send the unit back to the supplier, and the supplier will be asked whether they can replace it. The buyer is told a problem was confirmed.
        </p>

        {shipment.supplierReturnAddressOnFile === false && (
          <div style={{ ...body, fontSize: 12, color: C.amber, background: C.amberBg, borderRadius: 8, padding: 10, marginTop: 12 }}>
            This supplier has <strong>no return address</strong> on file, so the hub will not know where to send the unit. The supplier will be reminded to add one; you can also add it yourself on the supplier's page.
          </div>
        )}
        {/* A fault ALWAYS covers the whole parcel: the hub handles the parcel as one, so it goes back as a whole and every item is refunded or replaced. */}
        <span style={label}>THE WHOLE PARCEL IS COVERED</span>
        <p style={{ ...body, fontSize: 12, color: C.muted, margin: "0 0 6px" }}>A fault always covers the whole parcel: all of it goes back to the supplier, and every item below is refunded or replaced together.</p>
        {shipment.items.map((i) => (
          <div key={i.productId} style={{ ...body, display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: C.ink, padding: "4px 0" }}>
            <span>{i.name || i.productId} × {i.quantity}</span>
            <span style={{ marginLeft: "auto", color: C.muted }}>{usd2(i.unitPrice * i.quantity)}</span>
          </div>
        ))}

        <label style={label} htmlFor="fault-cost-bearer">WHO BEARS THE COST? (refund and return shipping)</label>
        <select id="fault-cost-bearer" value={costBearer} onChange={(e) => setCostBearer(e.target.value)} style={{ ...body, width: "100%", boxSizing: "border-box", padding: 9, borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 13, background: "#fff" }}>
          <option value="supplier">The supplier</option>
          <option value="leap">Leap</option>
        </select>
        <p style={{ ...body, fontSize: 11.5, color: C.muted, margin: "6px 0 0" }}>Recorded for your accounts. Nothing is deducted from a payout automatically.</p>

        {overruled && (
          <>
            <div style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 8, padding: 10, marginTop: 14 }}>
              <strong>The supplier did not accept this return:</strong> “{shipment.supplierAnswerNote}”
            </div>
            <label style={label} htmlFor="fault-overrule">WHY YOU CONFIRM THE FAULT ANYWAY <span style={{ color: C.red }}>*</span> (sent to the supplier)</label>
            <textarea id="fault-overrule" value={overruleReason} onChange={(e) => setOverruleReason(e.target.value)} maxLength={1000} placeholder="e.g. the photos show the crack starts at the factory weld" style={{ ...body, width: "100%", boxSizing: "border-box", height: 64, padding: 9, borderRadius: 8, border: `1px solid ${reasonMissing ? C.red : C.line}`, fontSize: 13 }} />
          </>
        )}

        <label style={label} htmlFor="fault-notes">INTERNAL NOTE (optional — the buyer does not see this)</label>
        <textarea id="fault-notes" value={notes} onChange={(e) => setNotes(e.target.value)} style={{ ...body, width: "100%", boxSizing: "border-box", height: 56, padding: 9, borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 13 }} />

        {errorMessage && <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginTop: 12 }}>{errorMessage}</div>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
          <button onClick={onCancel} style={{ ...body, fontSize: 12.5, padding: "8px 14px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", cursor: "pointer" }}>Cancel</button>
          <button
            disabled={isSaving || reasonMissing}
            onClick={() => onSubmit({ items: shipment.items.map((i) => i.productId), costBearer, notes: notes.trim(), ...(overruled ? { overruleReason: overruleReason.trim() } : {}) })}
            style={{ ...body, fontSize: 12.5, fontWeight: 700, padding: "8px 14px", borderRadius: 8, border: "none", background: isSaving || reasonMissing ? "#D1D5DB" : C.red, color: "#fff", cursor: isSaving || reasonMissing ? "default" : "pointer" }}
          >
            {isSaving ? "Saving…" : "Confirm real fault"}
          </button>
        </div>
      </div>
    </div>
  );
}

// What has happened so far on a confirmed fault, and the next thing the admin can do.
function FaultCasePanel({ faultCase, onRefund, onReplace, onReleasePayment, onMarkRefunded, onCloseCase }) {
  const st = FAULT_STATUS[faultCase.status] || FAULT_STATUS.awaiting_supplier;
  const sup = faultCase.supplier;
  const row = { ...body, fontSize: 12.5, color: C.ink, marginTop: 4 };
  const btn = { ...body, fontSize: 12, fontWeight: 700, padding: "7px 12px", borderRadius: 7, cursor: "pointer" };
  return (
    <div style={{ marginTop: 12, padding: 12, borderRadius: 10, background: C.canvas, border: `1px solid ${C.line}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ ...body, fontSize: 12, fontWeight: 700, color: C.muted }}>REAL FAULT</span>
        <Badge label={st.label} color={st.color} bg={st.bg} />
      </div>
      <div style={row}><strong>Faulty items:</strong> {faultCase.items.map((i) => `${i.name || i.productId} × ${i.quantity}`).join(", ")}</div>
      <div style={row}><strong>Cost borne by:</strong> {COST_BEARER_LABELS[faultCase.costBearer]}</div>
      <div style={row}>
        <strong>Supplier:</strong>{" "}
        {!sup.answered ? "has not answered yet"
          : sup.canReplace ? `can replace — by ${sup.eta}${sup.note ? ` (“${sup.note}”)` : ""}`
          : `cannot replace${sup.note ? ` (“${sup.note}”)` : ""}`}
      </div>
      <div style={row}>
        <strong>Hub:</strong>{" "}
        {faultCase.hubReturn ? HUB_RETURN_LABELS[faultCase.hubReturn] : "the unit has not been sent back yet"}
        {faultCase.hubReturnTracking ? ` — return tracking ${faultCase.hubReturnTracking}` : ""}
      </div>
      {!faultCase.hubReturn && faultCase.returnAddressOnFile === false && (
        <div style={{ ...row, color: C.amber }}>The supplier still has no return address on file, so the hub cannot tell where to send the unit.</div>
      )}
      {faultCase.replacement && (
        <div style={row}>
          <strong>Replacement:</strong> order {faultCase.replacement.orderId} — {REPLACEMENT_STAGE[faultCase.replacement.stage]}
        </div>
      )}
      {faultCase.refund && (
        <div style={row}>
          <strong>Refund:</strong> {usd2(faultCase.refund.amount)} — {faultCase.refund.status === "issued" ? `issued (${faultCase.refund.reference})` : "recorded, not yet issued"}
        </div>
      )}
      {faultCase.adminNotes && <div style={{ ...row, color: C.muted }}>Note: {faultCase.adminNotes}</div>}

      {["awaiting_supplier", "awaiting_admin"].includes(faultCase.status) && (
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <button onClick={onRefund} style={{ ...btn, border: "none", background: C.signal, color: C.onSignal }}>Refund the buyer…</button>
          <button
            onClick={sup.canReplace ? onReplace : undefined}
            disabled={!sup.canReplace}
            title={!sup.answered ? "The supplier has to say they can replace it first" : !sup.canReplace ? "The supplier said they cannot replace it" : "Create a free replacement order for the buyer"}
            style={sup.canReplace ? { ...btn, border: `1px solid ${C.ink}`, background: "#fff", color: C.ink } : { ...btn, border: `1px solid ${C.line}`, background: "#fff", color: C.muted, cursor: "not-allowed" }}>Send a replacement…</button>
        </div>
      )}
      {/* Who pays what once the outcome is decided (migration 097). */}
      {faultCase.outcome && faultCase.costBearer === "supplier" && (
        <div style={row}>
          <strong>Supplier payment:</strong> the supplier is at fault, so they are paid once, for the unit the buyer finally receives, and bear every other cost of this fault. Leap pays them nothing extra.
        </div>
      )}
      {faultCase.outcome && faultCase.supplierPayment && (
        <div style={row}>
          <strong>Supplier payment (Leap bears the cost):</strong>{" "}
          {faultCase.supplierPayment.released ? (
            <>
              released: original order {cny2s(faultCase.supplierPayment.originalOrder, faultCase.supplierPayment.currencyCode)}
              {faultCase.supplierPayment.localShipping ? ` + local shipping ${cny2s(faultCase.supplierPayment.localShipping, faultCase.supplierPayment.currencyCode)}` : ""}
              {faultCase.supplierPayment.paidOut ? ", already paid out." : ", included in the supplier's next payout."}
              {faultCase.outcome === "replacement" ? " The replacement is paid when it is delivered." : ""}
            </>
          ) : (
            <>
              the supplier is owed the original order ({cny2s(faultCase.supplierPayment.originalOrder, faultCase.supplierPayment.currencyCode)}) plus their local shipping charges. Not released yet.
              {faultCase.outcome === "replacement" ? " The replacement is paid when it is delivered." : ""}
              <div style={{ marginTop: 6 }}>
                <button onClick={onReleasePayment} style={{ ...btn, border: `1px solid ${C.ink}`, background: "#fff", color: C.ink }}>Release supplier payment…</button>
              </div>
            </>
          )}
        </div>
      )}
      {faultCase.status === "refund_pending" && (
        <div style={{ marginTop: 12 }}>
          <p style={{ ...body, fontSize: 12, color: C.muted, margin: "0 0 8px" }}>Refund the buyer in Stripe or PayPal, then record it here.</p>
          <button onClick={onMarkRefunded} style={{ ...btn, border: "none", background: C.signal, color: C.onSignal }}>Mark as refunded…</button>
        </div>
      )}
      {/* For a case that is stuck (the hub never confirms the return, a replacement was cancelled by agreement, a case opened twice): migration 098. */}
      {faultCase.status !== "completed" && (
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${C.line}` }}>
          <button onClick={onCloseCase} style={{ ...btn, border: `1px solid ${C.line}`, background: "#fff", color: C.muted }}>Close case manually…</button>
        </div>
      )}
    </div>
  );
}

// patch-flags-simple: which tab a flag is in: who it waits for
const FLAG_TABS = [["needs", "Needs you"], ["supplier", "Waiting for supplier"], ["hub", "Waiting for hub"], ["refund", "Refund to send"], ["progress", "In progress"], ["rules", "⚙ Rules"]];
function flagTabOf(s) {
  const fc = s.faultCase;
  if (!fc) return s.supplierAnswer || s.flagFlow !== "simple" || (s.answerDueAt && Date.now() > Date.parse(s.answerDueAt)) ? "needs" : "supplier";
  if (fc.status === "refund_pending") return "refund";
  if (!fc.hubReturn && fc.status !== "completed") return "hub";
  return "progress";
}
function FlaggedShipmentsPage({ onOpenOrder, onSessionExpired, onCountChange }) {
  const [shipments, setShipments] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [action, setAction] = useState(null); // { type: "nofault" | "fault" | "refund" | "issued", shipment }
  // patch-flags-simple: tabs (who is the flag waiting for) and the Rules tab
  const [tab, setTab] = useState("needs");
  const [dialogError, setDialogError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  const load = () => {
    fetchFlaggedShipments(getStoredToken())
      // Tell the sidebar the fresh count too: its badge is otherwise refreshed only on navigation, so it
      // would stay stale right after an admin closes a flag on this very page.
      .then((data) => { setShipments(data); setLoadState("ready"); if (onCountChange) onCountChange(data.length); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => fetchFlaggedShipments(getStoredToken()).then((data) => { setIfChanged(setShipments)(data); if (onCountChange) onCountChange(data.length); }), { enabled: loadState === "ready" });

  const open = (type, shipment) => { setDialogError(null); setNotice(null); setAction({ type, shipment }); };
  const close = () => setAction(null);

  // One wrapper for every step: run it, show a notice, refresh the list, or show the error in the dialog.
  const run = async (work) => {
    setIsSaving(true);
    setDialogError(null);
    try {
      const message = await work();
      setNotice(message);
      close();
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setDialogError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleNoFault = () => run(async () => {
    const result = await resolveFlaggedShipment(getStoredToken(), action.shipment.id, { resolution: "continue_processing" });
    const rc = result.returnCase;
    return !rc ? `Recorded as no fault. ${action.shipment.orderId} had no linked return case.`
      : rc.updated ? `Recorded as no fault. Return case ${rc.id} is now ${rc.status} and the buyer was told.`
      : `Recorded as no fault. Return case ${rc.id} was already ${rc.status}, so it was left as it is.`;
  });

  const handleOpenFault = ({ items, costBearer, notes, overruleReason }) => run(async () => {
    await openFaultCase(getStoredToken(), { shipmentId: action.shipment.id, items, costBearer, notes, overruleReason });
    return "Real fault confirmed. The hub has been asked to send the unit back, the supplier has been asked whether they can replace it, and the buyer has been told.";
  });

  const handleRefund = (values) => run(async () => {
    const amount = values.amount === "" ? undefined : Number(values.amount);
    const result = await confirmFaultRefund(getStoredToken(), action.shipment.faultCase.id, amount);
    return `Refund of ${usd2(result.faultCase.refund.amount)} recorded as pending and the buyer was told. Refund them in Stripe or PayPal, then mark it as refunded here.`;
  });

  const handleReplace = () => run(async () => {
    const result = await confirmFaultReplacement(getStoredToken(), action.shipment.faultCase.id);
    return `Replacement order ${result.faultCase.replacement.orderId} created. The supplier has been asked to ship it to the inspection hub, and the buyer has been told. The case closes when it is delivered and the hub has dealt with the faulty unit.`;
  });

  const handleRelease = (values) => run(async () => {
    const shipping = values.localShippingAmount === "" ? undefined : Number(values.localShippingAmount);
    const result = await releaseSupplierPayment(getStoredToken(), action.shipment.faultCase.id, { localShippingAmount: shipping, note: (values.note || "").trim() || undefined });
    const sp = result.faultCase.supplierPayment;
    return `Released: original order ${cny2s(sp.originalOrder, sp.currencyCode)}${sp.localShipping ? ` + local shipping ${cny2s(sp.localShipping, sp.currencyCode)}` : ""}. It is included in the supplier's next payout.`;
  });

  const handleCloseCase = (values) => run(async () => {
    const result = await closeFaultCase(getStoredToken(), action.shipment.faultCase.id, (values.note || "").trim());
    return result.returnCase && result.returnCase.updated
      ? "Case closed. The flag has left the queue, and the buyer was told their case is closed."
      : "Case closed. The flag has left the queue.";
  });

  const handleIssued = (values) => run(async () => {
    const result = await markFaultRefunded(getStoredToken(), action.shipment.faultCase.id, (values.reference || "").trim());
    return result.faultCase.status === "completed"
      ? "Refund recorded and the case is closed."
      : "Refund recorded. The case closes once the hub has sent the faulty unit back.";
  });

  // EditDialog resets its form whenever `fields` changes identity, so these are memoised on the open action.
  const editFields = React.useMemo(() => {
    if (!action) return null;
    if (action.type === "refund") {
      // The server works out what the buyer actually PAID for these items (a discount lowers it below their list value),
      // so the default is never more than the order total -- which is all the server will accept.
      const r = action.shipment.faultCase.refundSuggestion;
      const detail = r.discountShare > 0 ? ` (ordered ${usd2(r.orderedValue)}, minus ${usd2(r.discountShare)} discount)` : "";
      return [{ key: "amount", label: `Refund amount (USD) — defaults to what the buyer paid for these items: ${usd2(r.suggested)}${detail}`, value: r.suggested.toFixed(2), type: "number" }];
    }
    if (action.type === "close") {
      return [{ key: "note", label: "Why is this case being closed by hand? (required: it is kept on the record, and the buyer is told the case is closed)", value: "" }];
    }
    if (action.type === "release") {
      const sp = action.shipment.faultCase.supplierPayment;
      return [
        { key: "localShippingAmount", label: `Local shipping charges (${({ SAR: "SAR", TRY: "TRY ₺" })[sp.currencyCode] || "RMB ¥"}) — what the supplier paid to ship to the hub. Optional; leave empty for none. The original order (${cny2s(sp.originalOrder, sp.currencyCode)}) is added automatically.`, value: "", type: "number" },
        { key: "note", label: "Note (optional)", value: "" },
      ];
    }
    if (action.type === "issued") {
      return [{ key: "reference", label: "Stripe / PayPal refund reference (or a note)", value: "" }];
    }
    return null;
  }, [action]);

  return (
    <div>
      <TopBar title="Flagged Shipments" subtitle="Quality issues hub staff have flagged during inspection, across every order" />
      <div style={{ padding: "16px 24px 0", display: tab === "rules" ? "none" : "flex", justifyContent: "flex-end" }}>
        <button
          disabled={shipments.length === 0}
          onClick={() => exportToExcel({
            filename: `flagged-shipments-${new Date().toISOString().slice(0, 10)}`,
            sheetName: "Flagged Shipments",
            columns: [
              { header: "Order", key: "orderId", width: 16 },
              { header: "Supplier", key: "supplierName", width: 28 },
              { header: "Hub", key: "hubName", width: 22 },
              { header: "Flagged at", key: "flaggedAt", width: 18 },
              { header: "Return case", key: "returnCaseId", width: 14 },
              { header: "Fault case", key: "faultStatus", width: 26 },
              { header: "Note", key: "flagNote", width: 50 },
            ],
            rows: shipments.map((s) => ({
              orderId: s.orderId, supplierName: s.supplierName, hubName: s.hubName || "No hub",
              flaggedAt: new Date(s.flaggedAt).toLocaleString(),
              returnCaseId: s.returnCaseId || "—", flagNote: s.flagNote || "",
              faultStatus: s.faultCase ? (FAULT_STATUS[s.faultCase.status]?.label || s.faultCase.status) : "Awaiting a verdict",
            })),
          })}
          style={{ display: "flex", alignItems: "center", gap: 6, ...body, fontSize: 12.5, fontWeight: 700, padding: "8px 14px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, cursor: shipments.length === 0 ? "default" : "pointer", opacity: shipments.length === 0 ? 0.5 : 1 }}
        >
          <Download size={13} /> Export
        </button>
      </div>
      <div style={{ padding: 24 }}>
        {errorMessage && <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 16 }}>{errorMessage}</div>}

        {notice && (
          <div style={{ ...body, fontSize: 12.5, color: C.gauge, background: C.gaugeBg, borderRadius: 8, padding: 10, marginBottom: 12 }}>{notice}</div>
        )}
        {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 12 }}>Loading…</div>}
        {loadState === "ready" && shipments.length === 0 && (
          <Card>
            <div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>
              Nothing flagged right now.
            </div>
          </Card>
        )}
        {/* patch-flags-simple: tabs by who the flag waits for, and the flag rules */}
        {loadState === "ready" && (
          <div role="tablist" style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
            {FLAG_TABS.map(([id, label]) => {
              const n = id === "rules" ? null : shipments.filter((s) => flagTabOf(s) === id).length;
              return <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} style={{ ...body, minHeight: 36, padding: "0 14px", borderRadius: 999, fontSize: 12.5, fontWeight: 800, cursor: "pointer", marginLeft: id === "rules" ? "auto" : 0, border: `1px solid ${tab === id ? C.ink : C.line}`, background: tab === id ? C.ink : "#fff", color: tab === id ? "#fff" : C.ink }}>{label}{n !== null ? <span style={{ opacity: 0.75, marginLeft: 6 }}>{n}</span> : null}</button>;
            })}
          </div>
        )}
        {tab === "rules" && <FlagRulesCard onSessionExpired={onSessionExpired} />}
        {loadState === "ready" && tab !== "rules" && shipments.length > 0 && shipments.filter((s) => flagTabOf(s) === tab).length === 0 && <Card><div style={{ padding: 24, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Nothing here.</div></Card>}
        {loadState === "ready" && tab !== "rules" && shipments.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {shipments.filter((s) => flagTabOf(s) === tab).map((s) => (
              <Card key={s.id}>
                <div style={{ padding: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ ...disp, fontSize: 16, fontWeight: 700, color: C.ink }}>{s.orderId}</span>
                        <Badge label="Flagged" color={C.red} bg={C.redBg} />
                        {s.damageType && <Badge label={DAMAGE_TYPE_LABELS[s.damageType] || s.damageType} color={C.amber} bg={C.amberBg} />}
                      </div>
                      <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 3 }}>
                        {s.supplierName} · {s.hubName || "no hub"} · {new Date(s.flaggedAt).toLocaleString()}
                        {s.returnCaseId && <> · Return case {s.returnCaseId}</>}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        onClick={() => onOpenOrder(s.orderId)}
                        style={{ ...body, padding: "7px 14px", borderRadius: 7, border: "none", background: C.signal, color: C.onSignal, fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}
                      >
                        View order
                      </button>
                    </div>
                  </div>
                  {s.flagNote && <div style={{ ...body, fontSize: 13, color: C.ink, marginBottom: 10 }}>{s.flagNote}</div>}
                  {s.flagPhotos.length > 0 && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {s.flagPhotos.map((url, i) => (
                        <EnlargeablePhoto key={i} src={`${API_BASE_URL}${url}`} style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8, border: `1px solid ${C.line}` }} />
                      ))}
                    </div>
                  )}
                  {s.flaggedBy && <div style={{ margin: "0 0 10px" }}><StaffChip person={s.flaggedBy} size={28} /></div>}      {/* patch-flags-simple: who flagged it */}
                  {!s.faultCase && <FlagDecisionCard key={s.id} shipment={s} onSessionExpired={onSessionExpired} onDone={(msg) => { setNotice(msg); load(); }} />}
                  {s.faultCase && s.faultCase.partAction && <div style={{ ...body, fontSize: 12.5, color: C.ink, marginTop: 10 }}><strong>The part:</strong> {({ back: "back to the supplier", discard: "discarded at the hub", keep: "kept at the hub" })[s.faultCase.partAction]}{s.faultCase.decidedByRule ? " · decided by your rules" : ""}</div>}
                  {s.faultCase && (
                    <FaultCasePanel faultCase={s.faultCase} onRefund={() => open("refund", s)} onReplace={() => open("replace", s)} onReleasePayment={() => open("release", s)} onMarkRefunded={() => open("issued", s)} onCloseCase={() => open("close", s)} />
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={action?.type === "nofault"}
        title={action ? `No fault — ${action.shipment.orderId}` : ""}
        message="The hub's data was wrong. The shipment goes back into the normal flow so the hub can carry on, and the buyer is told no problem was found."
        confirmLabel="Confirm: no fault"
        onConfirm={handleNoFault}
        onCancel={close}
        errorMessage={action?.type === "nofault" ? dialogError : null}
        isSaving={isSaving}
      />
      <ConfirmDialog
        isOpen={action?.type === "replace"}
        title={action?.type === "replace" ? `Send a replacement — ${action.shipment.orderId}` : ""}
        message={action?.type === "replace" ? `This creates a NEW order for the buyer, free of charge, with the faulty items (numbered from ${action.shipment.orderId}, e.g. ${action.shipment.orderId}-R1). The supplier is asked to ship it to the inspection hub, and it goes through the normal steps. The buyer pays nothing. ${action.shipment.faultCase.costBearer === "supplier" ? "The supplier is at fault, so they bear every cost: they are paid once, for the unit the buyer finally receives." : "Leap bears the cost: the supplier is paid for the replacement; their payment for the faulty original is not released automatically."} The case closes when the replacement is delivered and the hub has dealt with the faulty unit.` : ""}
        confirmLabel="Confirm: send a replacement"
        onConfirm={handleReplace}
        onCancel={close}
        errorMessage={action?.type === "replace" ? dialogError : null}
        isSaving={isSaving}
      />
      {action?.type === "fault" && (
        <FaultCaseDialog shipment={action.shipment} onCancel={close} onSubmit={handleOpenFault} isSaving={isSaving} errorMessage={dialogError} />
      )}
      <EditDialog
        isOpen={action?.type === "refund" || action?.type === "issued" || action?.type === "release" || action?.type === "close"}
        title={action?.type === "refund" ? `Refund the buyer — ${action.shipment.orderId}` : action?.type === "issued" ? `Mark as refunded — ${action.shipment.orderId}` : action?.type === "release" ? `Release supplier payment — ${action.shipment.orderId}` : action?.type === "close" ? `Close case manually — ${action.shipment.orderId}` : ""}
        fields={editFields}
        onSave={action?.type === "refund" ? handleRefund : action?.type === "release" ? handleRelease : action?.type === "close" ? handleCloseCase : handleIssued}
        onCancel={close}
        errorMessage={dialogError}
        isSaving={isSaving}
      />
    </div>
  );
}


// patch-turkish-part-names: Categories > Turkish names. Every category and part with its English, Chinese and Arabic names and an editable Turkish
// name; "Fill empty Turkish names" asks the translation service (DeepL or Google) for the empty ones (marked "auto · check" until a person types or ticks them).
// Turkish suppliers see these names in the portal (English while a name is empty). Car brands and models are not here: they read the same.
function TurkishNamesPanel({ onBack, onSessionExpired }) {
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState({});
  const [msg, setMsg] = useState(null);
  const [filling, setFilling] = useState(false);
  const fail = (e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setMsg({ bad: true, text: e.message }); };
  const load = () => adminApi("GET", "/catalog/admin/turkish-names").then(setData).catch(fail);
  useEffect(() => { load(); }, []);
  const save = async (kind, id, body2) => {
    setMsg(null);
    try { await adminApi("PATCH", "/catalog/admin/turkish-names", { kind, id, ...body2 }); setDraft((d) => { const n = { ...d }; delete n[`${kind}|${id}`]; return n; }); await load(); }
    catch (e) { fail(e); }
  };
  const fill = async () => {
    if (!window.confirm(`Fill the ${data.counts.missing} empty Turkish names with automatic translation (DeepL or Google)? They are marked "auto · check" until someone checks them.`)) return;
    setFilling(true); setMsg(null);
    try { const r = await adminApi("POST", "/catalog/admin/turkish-names/fill"); setMsg({ text: `${r.filled} Turkish name(s) filled. Please check them.` }); await load(); }
    catch (e) { fail(e); } finally { setFilling(false); }
  };
  const needle = q.trim().toLowerCase();
  const keep = (r) => (filter === "all" || (filter === "missing" && !r.nameTr) || (filter === "check" && r.nameTr && r.trAuto))
    && (!needle || [r.nameEn, r.nameZh, r.nameAr, r.nameTr].some((x) => String(x || "").toLowerCase().includes(needle)));
  const th = { ...body, textAlign: "left", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", color: "#C9D6E0", background: C.navy, textTransform: "uppercase", padding: "9px 12px", borderBottom: "none" };      // patch-categories-navy
  const td = { ...body, padding: "8px 12px", borderBottom: `1px solid ${C.line}`, fontSize: 13, verticalAlign: "middle" };
  const row = (kind, r, isCat) => {
    const key = `${kind}|${r.id}`; const value = draft[key] ?? r.nameTr ?? ""; const dirty = draft[key] !== undefined && draft[key] !== (r.nameTr ?? "");
    return (
      <tr key={key} style={isCat ? { background: "#F8FAFC" } : undefined}>
        <td style={{ ...td, paddingLeft: isCat ? 12 : 28, fontWeight: isCat ? 800 : 600 }}>{r.nameEn}</td>
        <td style={td}>{r.nameZh || "—"}</td>
        <td style={{ ...td, direction: "rtl", textAlign: "right" }}>{r.nameAr || "—"}</td>
        <td style={td}>
          <input value={value} onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter" && dirty) save(kind, r.id, { nameTr: draft[key] }); }}
            aria-label={`Turkish name: ${r.nameEn}`} placeholder="Turkish name" style={{ ...body, width: "100%", boxSizing: "border-box", border: `1px solid ${dirty ? C.signal : C.line}`, borderRadius: 8, padding: "6px 9px", fontSize: 13 }} />
        </td>
        <td style={{ ...td, whiteSpace: "nowrap" }}>
          {dirty ? (<>
            <button type="button" onClick={() => save(kind, r.id, { nameTr: draft[key] })} style={{ ...body, border: "none", borderRadius: 7, padding: "4px 10px", fontSize: 11.5, fontWeight: 800, cursor: "pointer", background: C.signal, color: C.onSignal || C.ink }}>Save</button>
            <button type="button" onClick={() => setDraft((d) => { const n = { ...d }; delete n[key]; return n; })} style={{ ...body, background: "none", border: "none", fontSize: 11.5, cursor: "pointer", color: C.muted }}>Cancel</button>
          </>) : !r.nameTr ? <span style={{ ...body, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 8px", background: C.redBg, color: C.redInk || C.red }}>missing</span>
            : r.trAuto ? (<>
              <span style={{ ...body, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 8px", background: C.amberBg, color: C.amber }}>auto · check</span>{" "}
              <button type="button" onClick={() => save(kind, r.id, { checked: true })} style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 7, padding: "2px 8px", fontSize: 11.5, fontWeight: 800, cursor: "pointer", background: "#fff", color: C.gauge }}>✓ Right</button>
            </>) : <span style={{ ...body, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 8px", background: C.gaugeBg, color: C.gauge }}>✓ checked</span>}
        </td>
      </tr>
    );
  };
  const chip = (id, label) => (
    <button key={id} type="button" onClick={() => setFilter(id)} style={{ ...body, border: "none", borderRadius: 999, padding: "5px 12px", fontSize: 12, fontWeight: 800, cursor: "pointer", background: filter === id ? "#fff" : "transparent", color: filter === id ? C.ink : C.muted, boxShadow: filter === id ? "0 1px 3px rgba(0,0,0,.12)" : "none" }}>{label}</button>
  );
  return (
    <div style={{ padding: 24 }} data-testid="turkish-names">
      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", borderRadius: 14, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, marginBottom: 14, boxShadow: "0 6px 16px rgba(7,32,47,0.18)" }}>
        <button type="button" onClick={onBack} aria-label="All categories" title="All categories" style={{ ...body, width: 36, height: 36, flexShrink: 0, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 16, fontWeight: 800, cursor: "pointer" }}>‹</button>
        <div style={{ minWidth: 0 }}>
      <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", color: C.signal }}>Categories</div>
      <div style={{ ...disp, fontSize: 18, fontWeight: 800, color: "#fff" }}>🇹🇷 Turkish names</div>
      <div style={{ ...body, fontSize: 12.5, color: C.onNavyMuted, marginTop: 2 }}>What Turkish suppliers see for each category and part (English while empty). Car brands and models are not here: they read the same in Turkish.</div>
        </div>
      </div>
      {!data ? <div style={{ ...body, fontSize: 12.5, color: msg?.bad ? C.red : C.muted }}>{msg ? msg.text : "Loading…"}</div> : (<>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search names…" aria-label="Search names" style={{ ...body, width: 240, border: `1px solid ${C.line}`, borderRadius: 10, padding: "8px 12px", fontSize: 12.5 }} />
          <span style={{ display: "inline-flex", background: C.surfaceHigh || "#EEF1F4", borderRadius: 999, padding: 3 }}>{chip("all", `All ${data.counts.all}`)}{chip("missing", `Missing ${data.counts.missing}`)}{chip("check", `To check ${data.counts.toCheck}`)}</span>
          <button type="button" disabled={filling || data.counts.missing === 0} onClick={fill} style={{ ...body, marginLeft: "auto", height: 38, padding: "0 16px", borderRadius: 10, border: "none", background: data.counts.missing ? C.signal : C.line, color: C.onSignal || C.ink, fontSize: 12.5, fontWeight: 800, cursor: filling || !data.counts.missing ? "default" : "pointer" }}>
            {filling ? "Filling…" : `✦ Fill empty Turkish names (auto-translate)${data.counts.missing ? ` · ${data.counts.missing}` : ""}`}
          </button>
        </div>
        {msg && <div style={{ ...body, fontSize: 12.5, fontWeight: 600, marginBottom: 10, color: msg.bad ? C.red : C.gauge }}>{msg.text}</div>}
        <Card title="Categories and parts">
          <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
            <thead><tr><th style={{ ...th, width: "26%" }}>English</th><th style={{ ...th, width: "14%" }}>Chinese</th><th style={{ ...th, width: "18%" }}>Arabic</th><th style={{ ...th, width: "26%" }}>Turkish</th><th style={{ ...th, width: "16%" }}></th></tr></thead>
            <tbody>
              {data.categories.map((c) => {
                const parts = data.parts.filter((p) => p.categoryId === c.id && keep(p));
                if (!keep(c) && parts.length === 0) return null;
                return [row("category", c, true), ...parts.map((p) => row("part", p, false))];
              })}
            </tbody>
          </table>
        </Card>
      </>)}
    </div>
  );
}

function CategoriesPage({ onSessionExpired }) {
  return <CategoriesTabs main={<CategoriesPageMain onSessionExpired={onSessionExpired} withHeader={false} />} onSessionExpired={onSessionExpired}
    header={(tabs) => <TopBar title="Categories" subtitle="Major categories and the real parts a supplier picks from within each" tabs={tabs} />} />;
}
function CategoriesPageMain({ onSessionExpired, withHeader = true }) {      // withHeader=false: CategoriesTabs draws the header (with the tabs under it)
  const [categories, setCategories] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [openCategory, setOpenCategory] = useState(null); // {id, nameEn}

  const [newCatId, setNewCatId] = useState("");
  const [newCatNameEn, setNewCatNameEn] = useState("");
  const [newCatNameAr, setNewCatNameAr] = useState("");
  const [newCatPhotoFile, setNewCatPhotoFile] = useState(null);
  const [newCatPhotoPreview, setNewCatPhotoPreview] = useState(null);
  const [isUploadingCatPhoto, setIsUploadingCatPhoto] = useState(false);
  const [isSubmittingCat, setIsSubmittingCat] = useState(false);
  const [replacingPhotoForCatId, setReplacingPhotoForCatId] = useState(null);
  const [pendingDeleteCat, setPendingDeleteCat] = useState(null); // {id, nameEn}
  const [inUseCat, setInUseCat] = useState(null);                 // {id, nameEn}: the window that shows what still uses a category
  const [pendingEditCat, setPendingEditCat] = useState(null); // the full category object
  const [isSavingCatEdit, setIsSavingCatEdit] = useState(false);
  const [catQuery, setCatQuery] = useState("");      // patch-categories-redesign
  const [showTurkish, setShowTurkish] = useState(false);      // patch-turkish-part-names

  const loadCategories = () => {
    setLoadState("loading");
    fetchCategories().then((c) => { setCategories(c); setLoadState("ready"); }).catch((e) => { setErrorMessage(e.message); setLoadState("error"); });
  };
  useEffect(loadCategories, []);

  const handleAddCategory = async () => {
    if (!newCatId.trim() || !newCatNameEn.trim()) {
      setErrorMessage("A real id (e.g. \"tires\") and an English name are required.");
      return;
    }
    // Both now required (new) -- nameAr was optional before this.
    if (!newCatNameAr.trim()) { setErrorMessage("An Arabic name is required."); return; }
    if (!newCatPhotoFile) { setErrorMessage("A photo is required."); return; }
    setIsSubmittingCat(true);
    setErrorMessage(null);
    try {
      const token = getStoredToken();
      // Real, required photo upload (new) -- happens first so a real
      // upload failure is caught before the category itself is
      // created, same reasoning as the Add Brand form above.
      setIsUploadingCatPhoto(true);
      const uploadResult = await uploadCatalogImage(token, newCatPhotoFile);
      setIsUploadingCatPhoto(false);
      await createCategory(token, newCatId.trim(), newCatNameEn.trim(), newCatNameAr.trim(), uploadResult.url, categories.length * 10 + 10);
      setNewCatId(""); setNewCatNameEn(""); setNewCatNameAr(""); setNewCatPhotoFile(null); setNewCatPhotoPreview(null);
      loadCategories();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSubmittingCat(false);
      setIsUploadingCatPhoto(false);
    }
  };

  const handleCatPhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewCatPhotoFile(file);
    setNewCatPhotoPreview(URL.createObjectURL(file));
  };

  // Real, new -- lets an admin replace an existing category's photo
  // at any time, confirmed with the person: previously only settable
  // once, at creation.
  const handleReplaceCategoryPhoto = async (categoryId, file) => {
    if (!file) return;
    setReplacingPhotoForCatId(categoryId);
    setErrorMessage(null);
    try {
      const token = getStoredToken();
      const uploadResult = await uploadCatalogImage(token, file);
      await updateCategoryPhoto(token, categoryId, uploadResult.url);
      loadCategories();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setReplacingPhotoForCatId(null);
    }
  };

  const handleDeleteCategory = async (id) => {
    try {
      await deleteCategory(getStoredToken(), id);
      loadCategories();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      if (err.payload && err.payload.inUse) { setInUseCat({ id, nameEn: pendingDeleteCat?.nameEn }); return; }          // products still use it: show WHICH, and offer to clear them
      setErrorMessage(err.message); // e.g. the real 409 messages for real products or attached parts
    } finally {
      setPendingDeleteCat(null);
    }
  };

  const handleMoveCategory = async (id, direction) => {
    try {
      const updated = await moveCategory(getStoredToken(), id, direction);
      setCategories(updated);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message); // e.g. the real "already the first/last" message
    }
  };

  const handleSaveCategoryEdit = async (values) => {
    setIsSavingCatEdit(true);
    setErrorMessage(null);
    try {
      await updateCategory(getStoredToken(), pendingEditCat.id, values.nameEn.trim(), values.nameAr.trim());
      setPendingEditCat(null);
      loadCategories();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSavingCatEdit(false);
    }
  };

  if (showTurkish) return <TurkishNamesPanel onBack={() => setShowTurkish(false)} onSessionExpired={onSessionExpired} />;
  if (openCategory) {
    return (
      <CategoryPartsPage
        category={openCategory}
        onBack={() => { setOpenCategory(null); loadCategories(); }}
        onSessionExpired={onSessionExpired}
      />
    );
  }

  // patch-categories-redesign: the add form in a gold card on top; the categories as photo cards (names, id, how many parts and products), a search,
  // the order arrows, a pencil to edit, and a "..." menu (Replace photo, Delete). A card opens its parts.
  const catQ = catQuery.trim().toLowerCase();
  const shownCategories = categories.filter((c) => !catQ || [c.id, c.nameEn, c.nameAr].some((v) => v && String(v).toLowerCase().includes(catQ)));
  const catSrc = (url) => (url.startsWith("http") ? url : `${API_BASE_URL}${url}`);
  return (
    <div>
      {withHeader && <TopBar title="Categories" subtitle="Major categories and the real parts a supplier picks from within each" />}
      <div style={{ padding: 24 }}>
        {errorMessage && !pendingEditCat && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px", marginBottom: 14 }}>{errorMessage}</div>}

        <div style={{ border: `1px solid ${C.signal}`, background: C.goldTint, borderRadius: 14, padding: 14, marginBottom: 14, boxShadow: `inset 4px 0 0 ${C.navy}` }}>      {/* patch-categories-navy (view A) */}
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
            <span style={{ ...disp, fontSize: 14.5, fontWeight: 800, color: C.ink }}>Add a category</span>
            <span style={{ ...body, fontSize: 11.5, color: C.muted }}>an id (small letters, e.g. tires), the name in English and Arabic, and a photo</span>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
            <TagInput tag="ID" label="Id" value={newCatId} onChange={setNewCatId} placeholder="id (e.g. tires)" width={150} />
            <TagInput tag="EN" label="English name" value={newCatNameEn} onChange={setNewCatNameEn} placeholder="English name" />
            <TagInput tag="AR" label="Arabic name" value={newCatNameAr} onChange={setNewCatNameAr} placeholder="Arabic name (required)" rtl />
            <label style={{ ...body, display: "flex", alignItems: "center", gap: 8, height: 40, boxSizing: "border-box", border: `1px dashed ${newCatPhotoFile ? C.gauge : C.lineStrong}`, borderRadius: 10, padding: "0 12px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", color: newCatPhotoFile ? C.gaugeInk : C.ink, background: "#fff" }}>
              {newCatPhotoPreview ? <img src={newCatPhotoPreview} alt="" style={{ width: 26, height: 26, borderRadius: 6, objectFit: "cover" }} /> : <ImagePlus size={15} color={C.muted} />}
              {newCatPhotoFile ? "Photo selected" : "Choose photo (required)"}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleCatPhotoSelect} style={{ display: "none" }} />
            </label>
            <button disabled={isSubmittingCat} onClick={handleAddCategory} style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 40, padding: "0 16px", borderRadius: 10, border: `1px solid ${isSubmittingCat ? "#D1D5DB" : C.signalDark}`, background: isSubmittingCat ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 800, cursor: isSubmittingCat ? "default" : "pointer" }}>
              <Plus size={15} /> {isUploadingCatPhoto ? "Uploading…" : "Add category"}
            </button>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14, padding: "10px 14px", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, boxShadow: "0 6px 16px rgba(7,32,47,0.18)" }}>
          <div>
            <div style={{ ...disp, fontSize: 16, fontWeight: 800, color: "#fff" }}>All categories</div>
            <div style={{ ...body, fontSize: 12, color: C.onNavyMuted, marginTop: 1 }}>{categories.length} {categories.length === 1 ? "category" : "categories"} · the order here is the order buyers see · open one for its parts</div>
          </div>
          <button type="button" onClick={() => setShowTurkish(true)} data-testid="open-turkish-names" style={{ ...body, marginLeft: "auto", height: 36, padding: "0 14px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.1)", fontSize: 12.5, fontWeight: 800, color: "#fff", cursor: "pointer" }}>🇹🇷 Turkish names</button>
          <div style={{ display: "flex", alignItems: "center", gap: 8, height: 36, boxSizing: "border-box", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.22)", borderRadius: 10, padding: "0 12px", width: 240 }}>
            <Search size={14} color={C.muted} />
            <input value={catQuery} onChange={(e) => setCatQuery(e.target.value)} placeholder="Search categories…" aria-label="Search categories" data-leap-plain="" style={{ ...body, fontSize: 12.5, border: "none", outline: "none", background: "none", width: "100%", color: "#fff" }} />
          </div>
        </div>

        {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 12 }}>Loading…</div>}
        {loadState === "ready" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 14 }}>
            {shownCategories.map((c) => {
              const i = categories.findIndex((x) => x.id === c.id);
              return (
                <div key={c.id} data-testid="category-card" style={cardStyle}>
                  <div onClick={() => setOpenCategory(c)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") setOpenCategory(c); }} style={{ cursor: "pointer", flex: 1 }}>
                    <div style={{ position: "relative", aspectRatio: "16 / 9", background: c.photoUrl ? C.canvas : `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, borderRadius: "13px 13px 0 0", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", borderBottom: `3px solid ${C.signal}` }}>
                      {c.photoUrl ? <img src={catSrc(c.photoUrl)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", opacity: replacingPhotoForCatId === c.id ? 0.4 : 1 }} /> : <ImagePlus size={22} color={C.muted} />}
                      <span style={{ ...mono, position: "absolute", left: 10, bottom: 8, fontSize: 10.5, fontWeight: 800, color: "#fff", background: "rgba(7,32,47,0.72)", borderRadius: 6, padding: "2px 7px" }}>{c.id}</span>
                    </div>
                    <div style={{ padding: "10px 14px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }}>
                      <div style={{ ...disp, fontSize: 15.5, fontWeight: 800, color: "#fff" }}>{c.nameEn}</div>
                      {c.nameAr && <div dir="rtl" style={{ ...body, fontSize: 12.5, color: C.onNavyMuted, marginTop: 2, textAlign: "left" }}>{c.nameAr}</div>}
                    </div>
                  </div>
                  <CardMenu label={`${c.nameEn} options`} items={[
                    { label: c.photoUrl ? "Replace photo" : "Add photo", icon: <ImagePlus size={14} color={C.navy} />, onFile: (file) => handleReplaceCategoryPhoto(c.id, file) },
                    { label: "Delete", danger: true, icon: <X size={14} color={C.red} />, onClick: () => setPendingDeleteCat({ id: c.id, nameEn: c.nameEn }) },
                  ]} />
                  <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 12px", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh, borderRadius: "0 0 14px 14px" }}>
                    {c.partCount === 0
                      ? <span style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.amberInk, background: C.amberBg, borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" }}>No parts yet</span>
                      : <span style={{ ...body, fontSize: 12, fontWeight: 800, color: C.navy }}>{c.partCount === undefined ? "" : `${c.partCount} ${c.partCount === 1 ? "part" : "parts"}`}{c.productCount === undefined ? "" : ` · ${c.productCount} ${c.productCount === 1 ? "product" : "products"}`}</span>}
                    <span style={{ marginLeft: "auto", display: "inline-flex", gap: 4, alignItems: "center" }}>
                      <button type="button" onClick={(e) => { e.stopPropagation(); setPendingEditCat(c); }} title="Edit names" aria-label={`Edit ${c.nameEn}`} style={{ width: 26, height: 26, borderRadius: 7, border: `1px solid ${C.line}`, background: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}><Pencil size={13} color={C.torque} /></button>
                      {!catQ && <OrderArrows onMove={(dir) => handleMoveCategory(c.id, dir)} isFirst={i === 0} isLast={i === categories.length - 1} />}
                    </span>
                  </div>
                </div>
              );
            })}
            {catQ && shownCategories.length === 0 && <div style={{ ...body, gridColumn: "1 / -1", fontSize: 13, color: C.muted, textAlign: "center", padding: 28, border: `1px dashed ${C.lineStrong}`, borderRadius: 12 }}>No category matches “{catQuery}”.</div>}
          </div>
        )}
      </div>
      <ConfirmDialog
        isOpen={!!pendingDeleteCat}
        title={`Delete "${pendingDeleteCat?.nameEn}"?`}
        onConfirm={() => handleDeleteCategory(pendingDeleteCat.id)}
        onCancel={() => setPendingDeleteCat(null)}
      />
      {inUseCat && <CategoryInUseDialog categoryId={inUseCat.id} categoryName={inUseCat.nameEn} onClose={() => setInUseCat(null)} onChanged={() => loadCategories()} onSessionExpired={onSessionExpired} />}
      <EditDialog
        isOpen={!!pendingEditCat}
        title={`Edit "${pendingEditCat?.nameEn}"`}
        fields={pendingEditCat ? [
          { key: "nameEn", label: "English name", value: pendingEditCat.nameEn },
          { key: "nameAr", label: "Arabic name", value: pendingEditCat.nameAr, dir: "rtl" },
        ] : []}
        onSave={handleSaveCategoryEdit}
        onCancel={() => setPendingEditCat(null)}
        errorMessage={errorMessage}
        isSaving={isSavingCatEdit}
      />
    </div>
  );
}

function CategoryPartsPage({ category, onBack, onSessionExpired }) {
  const [parts, setParts] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);

  const [newNameEn, setNewNameEn] = useState("");
  const [newNameAr, setNewNameAr] = useState("");
  const [newPartPhotoFile, setNewPartPhotoFile] = useState(null);
  const [newPartPhotoPreview, setNewPartPhotoPreview] = useState(null);
  const [isUploadingPartPhoto, setIsUploadingPartPhoto] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [replacingPhotoForPartId, setReplacingPhotoForPartId] = useState(null);
  const [pendingDeletePart, setPendingDeletePart] = useState(null); // {id, nameEn}
  const [inUsePart, setInUsePart] = useState(null);                 // {id, nameEn}: the window that shows what still uses a sub-category, and deletes it with its products
  const [pendingEditPart, setPendingEditPart] = useState(null); // the full part object
  const [isSavingPartEdit, setIsSavingPartEdit] = useState(false);
  // The weight and package size of the new part: the shipping cost of every product with this part uses them (all four required).
  const [newPartShipping, setNewPartShipping] = useState(emptyShipping());
  // The edit dialog starts over from these whenever it receives a NEW list, so the list must stay the same object between renders: otherwise everything the admin
  // typed disappears the moment a validation message makes the page re-render.
  const editFields = useMemo(() => (pendingEditPart ? [
    { key: "nameEn", label: "English name", value: pendingEditPart.nameEn },
    { key: "nameAr", label: "Arabic name (required)", value: pendingEditPart.nameAr, dir: "rtl" },
    ...SHIPPING_FIELDS.map(({ key, label }) => ({ key, label, value: pendingEditPart[key] ?? "" })),
  ] : []), [pendingEditPart]);

  const [visibility, setVisibility] = useState(null);      // patch-category-visibility: on sale / hidden per part
  const loadVisibility = () => { fetchCategoryVisibility(category.id, onSessionExpired).then(setVisibility).catch(() => setVisibility(null)); };
  const load = () => {
    setLoadState("loading");
    fetchPartsForCategory(category.id).then((p) => { setParts(p); setLoadState("ready"); }).catch((e) => { setErrorMessage(e.message); setLoadState("error"); });
    loadVisibility();
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAddPart = async () => {
    if (!newNameEn.trim()) {
      setErrorMessage("An English name is required.");
      return;
    }
    if (!newNameAr.trim()) {
      setErrorMessage("An Arabic name is required.");
      return;
    }
    const shipping = parseShipping(newPartShipping);
    if (shipping.error) {
      setErrorMessage(shipping.error);
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const token = getStoredToken();
      // Real, optional photo (new) -- unlike categories' own required
      // photo, kept optional here so this doesn't force a new
      // requirement onto an existing, already-working workflow.
      let photoUrl;
      if (newPartPhotoFile) {
        setIsUploadingPartPhoto(true);
        const uploadResult = await uploadImage(token, newPartPhotoFile);
        setIsUploadingPartPhoto(false);
        photoUrl = uploadResult.url;
      }
      await createPart(token, category.id, newNameEn.trim(), newNameAr.trim(), parts.length * 10 + 10, photoUrl, shipping.values);
      setNewPartShipping(emptyShipping()); setNewNameEn(""); setNewNameAr(""); setNewPartPhotoFile(null); setNewPartPhotoPreview(null);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSubmitting(false);
      setIsUploadingPartPhoto(false);
    }
  };

  const handlePartPhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewPartPhotoFile(file);
    setNewPartPhotoPreview(URL.createObjectURL(file));
  };

  // Real, new -- same real capability as categories' own
  // handleReplaceCategoryPhoto, for an existing part.
  const handleReplacePartPhoto = async (partId, file) => {
    if (!file) return;
    setReplacingPhotoForPartId(partId);
    setErrorMessage(null);
    try {
      const token = getStoredToken();
      const uploadResult = await uploadImage(token, file);
      await updatePartPhoto(token, partId, uploadResult.url);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setReplacingPhotoForPartId(null);
    }
  };

  const handleDeletePart = async (id) => {
    try {
      await deletePart(getStoredToken(), id);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      if (err.payload && err.payload.inUse) { setInUsePart({ id, nameEn: pendingDeletePart?.nameEn }); return; }          // products still use it: show WHICH, and offer to delete them with it
      setErrorMessage(err.message); // e.g. the real 409 "products still reference it" message
    } finally {
      setPendingDeletePart(null);
    }
  };

  const handleMovePart = async (id, direction) => {
    try {
      const updated = await movePart(getStoredToken(), id, direction);
      setParts(updated);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleSavePartEdit = async (values) => {
    setIsSavingPartEdit(true);
    setErrorMessage(null);
    try {
      // The weight and size are saved together with the names. All four empty (a part that has none yet, edited by name only) leaves them alone;
      // anything typed must be all four, each above zero.
      let shipping;
      if (!isShippingEmpty(values)) {
        const parsed = parseShipping(values);
        if (parsed.error) { setErrorMessage(parsed.error); setIsSavingPartEdit(false); return; }
        shipping = parsed.values;
      }
      await updatePart(getStoredToken(), pendingEditPart.id, values.nameEn.trim(), values.nameAr?.trim(), shipping);
      setPendingEditPart(null);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSavingPartEdit(false);
    }
  };

  // patch-categories-redesign: a navy band for the category (photo, names, how many parts); the add form in a gold card (names, the four shipping numbers
  // with their units, an optional photo); the parts as photo cards with their weight and size, a pencil to edit, and a "..." menu (photo, Delete).
  const partSrc = (url) => (url.startsWith("http") ? url : `${API_BASE_URL}${url}`);
  const withoutSize = parts.filter((p) => !describeShipping(p)).length;
  const UNITS = { weightKg: "kg", lengthCm: "cm", widthCm: "cm", heightCm: "cm" };
  return (
    <div>
      <div data-leap-header="" style={{ background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)`, padding: "18px 24px 20px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <button onClick={onBack} aria-label="Back" title="Back" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color="#fff" /></button>
          <div style={{ width: 56, height: 56, borderRadius: 12, overflow: "hidden", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.18)", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
            {category.photoUrl ? <img src={partSrc(category.photoUrl)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <ImagePlus size={20} color={C.onNavyMuted} />}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: C.signal }}>Categories</div>
            <div style={{ ...disp, fontSize: 22, fontWeight: 800, color: "#fff", letterSpacing: "-0.02em" }}>{category.nameEn} — Parts</div>
            <div style={{ ...body, fontSize: 12.5, color: C.onNavyMuted, marginTop: 2 }}>
              {category.nameAr && <><span dir="rtl" style={{ unicodeBidi: "isolate" }}>{category.nameAr}</span>{" · "}</>}{parts.length} {parts.length === 1 ? "part" : "parts"}{withoutSize > 0 ? ` · ${withoutSize} without weight or size` : ""}
            </div>
          </div>
        </div>
      </div>
      <div style={{ padding: 24 }}>
        {errorMessage && !pendingEditPart && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px", marginBottom: 14 }}>{errorMessage}</div>}

        <div style={{ border: `1px solid ${C.signal}`, background: C.goldTint, borderRadius: 14, padding: 14, marginBottom: 18, boxShadow: `inset 4px 0 0 ${C.navy}` }}>      {/* patch-categories-navy (view A) */}
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
            <span style={{ ...disp, fontSize: 14.5, fontWeight: 800, color: C.ink }}>Add a part to {category.nameEn}</span>
            <span style={{ ...body, fontSize: 11.5, color: C.muted }}>the name in English and Arabic, its weight and package size, and a photo if you have one</span>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
            <TagInput tag="EN" label="English name" value={newNameEn} onChange={setNewNameEn} placeholder="English part name" />
            <TagInput tag="AR" label="Arabic name" value={newNameAr} onChange={setNewNameAr} placeholder="Arabic name (required)" rtl />
          </div>
          {/* The weight and package size of the part: the shipping cost of every product with this part uses them automatically. */}
          <div style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.muted, letterSpacing: "0.06em", textTransform: "uppercase", margin: "12px 0 6px" }}>Weight and package size <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 600 }}>· used automatically in the shipping cost of every product with this part</span></div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
            {SHIPPING_FIELDS.map(({ key, label }) => (
              <TagInput key={key} ariaLabel={label} label={label.replace(/ \(.*\)$/, "")} value={newPartShipping[key]} onChange={(v) => setNewPartShipping((prev) => ({ ...prev, [key]: v }))} placeholder="0" inputMode="decimal" width={130} suffix={UNITS[key]} />
            ))}
            <label style={{ ...body, display: "flex", alignItems: "center", gap: 8, height: 40, boxSizing: "border-box", border: `1px dashed ${newPartPhotoFile ? C.gauge : C.lineStrong}`, borderRadius: 10, padding: "0 12px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", color: newPartPhotoFile ? C.gaugeInk : C.ink, background: "#fff" }}>
              {newPartPhotoPreview ? <img src={newPartPhotoPreview} alt="" style={{ width: 26, height: 26, borderRadius: 6, objectFit: "cover" }} /> : <ImagePlus size={15} color={C.muted} />}
              {newPartPhotoFile ? "Photo selected" : "Choose photo (optional)"}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePartPhotoSelect} style={{ display: "none" }} />
            </label>
            <button disabled={isSubmitting} onClick={handleAddPart} style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 40, padding: "0 16px", borderRadius: 10, border: `1px solid ${isSubmitting ? "#D1D5DB" : C.signalDark}`, background: isSubmitting ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 800, cursor: isSubmitting ? "default" : "pointer", marginLeft: "auto" }}>
              <Plus size={15} /> {isUploadingPartPhoto ? "Uploading…" : "Add part"}
            </button>
          </div>
        </div>

        {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 12 }}>Loading…</div>}
        {loadState === "ready" && parts.length === 0 && <div style={{ ...body, fontSize: 13, color: C.muted, textAlign: "center", padding: 28, border: `1px dashed ${C.lineStrong}`, borderRadius: 12 }}>No parts yet — suppliers can't submit anything under this category until you add at least one.</div>}
        {loadState === "ready" && visibility && <NoPartNotice noPart={visibility.noPart} />}      {/* patch-category-visibility */}
        {loadState === "ready" && parts.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 14 }}>
            {parts.map((p, i) => {
              const size = describeShipping(p);
              return (
                <div key={p.id} data-testid="part-card" style={cardStyle}>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8, padding: "0 14px 12px", flex: 1 }}>
                    <div aria-hidden="true" style={{ alignSelf: "stretch", margin: "0 -14px -38px", height: 62, borderRadius: "13px 13px 0 0", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }} />
                    <div style={{ width: 58, height: 58, borderRadius: 14, flexShrink: 0, position: "relative", background: "#fff", boxShadow: "0 4px 12px rgba(7,32,47,0.25)", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {p.photoUrl ? <img src={partSrc(p.photoUrl)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", opacity: replacingPhotoForPartId === p.id ? 0.4 : 1 }} /> : <ImagePlus size={18} color={C.muted} />}
                    </div>
                    <div style={{ minWidth: 0, maxWidth: "100%" }}>
                      <div style={{ ...disp, fontSize: 14.5, fontWeight: 800, color: C.ink }}>{p.nameEn}</div>
                      {p.nameAr && <div dir="rtl" style={{ ...body, fontSize: 12, color: C.muted, marginTop: 2, textAlign: "left" }}>{p.nameAr}</div>}
                      <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 7 }}>
                        {size ? (
                          <>
                            <span style={{ ...mono, fontSize: 11.5, fontWeight: 700, color: C.ink, background: C.surfaceHigh, border: `1px solid ${C.line}`, borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap" }}>{size.weight}</span>
                            <span style={{ ...mono, fontSize: 11.5, fontWeight: 700, color: C.ink, background: C.surfaceHigh, border: `1px solid ${C.line}`, borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap" }}>{size.size}</span>
                          </>
                        ) : (
                          <span style={{ ...body, fontSize: 11, fontWeight: 800, color: "#8A5A12", background: "#FDF3E1", borderRadius: 999, padding: "3px 10px", whiteSpace: "nowrap" }}>No weight or size yet</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <CardMenu label={`${p.nameEn} options`} items={[
                    { label: p.photoUrl ? "Replace photo" : "Add photo", icon: <ImagePlus size={14} color={C.navy} />, onFile: (file) => handleReplacePartPhoto(p.id, file) },
                    { label: "Delete", danger: true, icon: <X size={14} color={C.red} />, onClick: () => setPendingDeletePart({ id: p.id, nameEn: p.nameEn }) },
                  ]} />
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", padding: "9px 12px", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh, borderRadius: "0 0 14px 14px" }}>
                    <PartVisibility part={p} vis={visibility && visibility.parts ? visibility.parts[String(p.id)] : null} categoryId={category.id} onEdit={() => setPendingEditPart(p)} onFixed={loadVisibility} onSessionExpired={onSessionExpired} />      {/* patch-category-visibility */}
                    <span style={{ marginLeft: "auto", display: "inline-flex", gap: 4, alignItems: "center" }}>
                      <button type="button" onClick={() => setPendingEditPart(p)} title="Edit names, weight and size" aria-label={`Edit ${p.nameEn}`} style={{ width: 26, height: 26, borderRadius: 7, border: `1px solid ${C.line}`, background: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}><Pencil size={13} color={C.torque} /></button>
                      <OrderArrows onMove={(dir) => handleMovePart(p.id, dir)} isFirst={i === 0} isLast={i === parts.length - 1} />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <ConfirmDialog
        isOpen={!!pendingDeletePart}
        title={`Delete "${pendingDeletePart?.nameEn}"?`}
        onConfirm={() => handleDeletePart(pendingDeletePart.id)}
        onCancel={() => setPendingDeletePart(null)}
      />
      {inUsePart && <CategoryInUseDialog kind="part" categoryId={inUsePart.id} categoryName={inUsePart.nameEn} onClose={() => setInUsePart(null)} onChanged={() => load()} onSessionExpired={onSessionExpired} />}
      <EditDialog
        isOpen={!!pendingEditPart}
        title={`Edit "${pendingEditPart?.nameEn}"`}
        fields={editFields}
        onSave={handleSavePartEdit}
        onCancel={() => setPendingEditPart(null)}
        errorMessage={errorMessage}
        isSaving={isSavingPartEdit}
      />
    </div>
  );
}

// Real supplier <-> platform messaging (new). Bidirectional
// auto-translation (Chinese <-> English) -- see
// services/api/src/modules/supplier-messages/translate.js for the full
// honest state of that integration. Deliberately separate from the
// buyer Support Tickets page -- that system exists specifically to
// enforce buyers never contacting suppliers directly; this is a
// genuinely different relationship.
function SupplierMessagesPage({ onSessionExpired, initialSupplier }) {
  const [inbox, setInbox] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [openSupplier, setOpenSupplier] = useState(initialSupplier || null); // {supplierId, supplierName}
  const [inboxQuery, setInboxQuery] = useState(""); const [inboxFilter, setInboxFilter] = useState("all");      // patch-suppliers-redesign
  // patch-admin-messages-chat: the chat opens beside the list (no separate page); the list refreshes quietly (unread numbers)
  const msgNav = useContext(NavigationContext);
  const refreshInbox = () => fetchSupplierMessagesInbox(getStoredToken()).then((data) => setInbox(data)).catch(() => {});
  useAutoRefresh(refreshInbox);

  const load = () => {
    setLoadState("loading");
    fetchSupplierMessagesInbox(getStoredToken())
      .then((data) => { setInbox(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  // patch-admin-messages-chat: the open conversation is shown beside the list (SupplierChatPanel), not on its own page
  const openEntry = openSupplier ? inbox.find((x) => x.supplierId === openSupplier.supplierId) : null;

  // patch-suppliers-redesign: the inbox as cards (initials, name, country, unread count, who wrote last, when), with a search and All / Unread.
  const inQ = inboxQuery.trim().toLowerCase();
  const unreadTotal = inbox.filter((e) => e.unreadCount > 0).length;
  const shownInbox = inbox.filter((e) => (!inQ || [e.supplierName, e.country, e.lastMessagePreview].some((v) => v && String(v).toLowerCase().includes(inQ))) && (inboxFilter === "all" || e.unreadCount > 0));
  const initialsOf = (name) => String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const whenText = (at) => {
    const d = new Date(at); const now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const days = Math.floor((now - d) / 86400000);
    if (days < 7) return d.toLocaleDateString("en-GB", { weekday: "short" });
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };
  return (
    <div>
      <TopBar title="Supplier Messages" subtitle="Real bidirectional messaging with suppliers — Chinese and English, auto-translated both ways" />
      <div data-testid="supplier-messages-split" style={{ padding: 24, display: "flex", gap: 18, alignItems: "flex-start", flexWrap: "wrap" }}>      {/* patch-admin-messages-chat: the list (360px) and the chat beside it */}
        <div style={{ width: 360, maxWidth: "100%", flex: "none", height: "calc(100vh - 150px)", minHeight: 460, overflowY: "auto" }}>
        {errorMessage && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px", marginBottom: 16 }}>{errorMessage}</div>}
        {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 12 }}>Loading…</div>}
        {loadState === "ready" && inbox.length === 0 && (
          <div style={{ background: "#fff", border: `1px dashed ${C.lineStrong}`, borderRadius: 14, padding: 40, textAlign: "center" }}>
            <MessageSquare size={26} color={C.muted} />
            <div style={{ ...body, fontSize: 13.5, fontWeight: 700, color: C.muted, marginTop: 8 }}>No supplier messages yet.</div>
          </div>
        )}
        {loadState === "ready" && inbox.length > 0 && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
              <div data-leap-segments="" role="group" aria-label="Which conversations" style={{ display: "flex", gap: 2 }}>
                {[["all", `All (${inbox.length})`], ["unread", `Unread (${unreadTotal})`]].map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={inboxFilter === id} onClick={() => setInboxFilter(id)} style={{ ...body }}>{label}</button>
                ))}
              </div>
              <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, height: 38, boxSizing: "border-box", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: "0 12px", width: "100%" }}>
                <Search size={14} color={C.muted} />
                <input value={inboxQuery} onChange={(e) => setInboxQuery(e.target.value)} placeholder="Search suppliers or messages…" aria-label="Search conversations" data-leap-plain="" style={{ ...body, fontSize: 12.5, border: "none", outline: "none", background: "none", width: "100%", color: C.ink }} />
              </div>
            </div>
            <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.05)", overflow: "hidden" }}>
              {shownInbox.length === 0 && <div style={{ ...body, fontSize: 13, color: C.muted, textAlign: "center", padding: 28 }}>No conversation matches.</div>}
              {shownInbox.map((entry, i) => {
                const unread = entry.unreadCount > 0;
                return (
                  <div
                    key={entry.supplierId}
                    data-testid="inbox-row"
                    onClick={() => setOpenSupplier({ supplierId: entry.supplierId, supplierName: entry.supplierName })}
                    role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") setOpenSupplier({ supplierId: entry.supplierId, supplierName: entry.supplierName }); }}
                    style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", borderTop: i ? `1px solid ${C.line}` : "none", cursor: "pointer", background: openSupplier && openSupplier.supplierId === entry.supplierId ? "#EEF3F7" : unread ? "#FFFBF0" : "#fff", boxShadow: openSupplier && openSupplier.supplierId === entry.supplierId ? `inset 4px 0 0 ${C.signal}` : undefined, boxShadow: unread ? `inset 3px 0 0 ${C.signal}` : "none" }}
                  >
                    <span aria-hidden="true" style={{ width: 42, height: 42, borderRadius: 12, background: C.navy, color: C.signal, display: "flex", alignItems: "center", justifyContent: "center", ...body, fontWeight: 800, fontSize: 13.5, flexShrink: 0 }}>{initialsOf(entry.supplierName)}</span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ ...body, fontSize: 14, fontWeight: unread ? 800 : 700, color: C.ink }}>{entry.supplierName}</span>
                        {entry.country && <span style={{ ...body, fontSize: 11.5, color: C.muted }}><CountryFlag country={entry.country} /> {entry.country}</span>}
                      </div>
                      <div style={{ ...body, fontSize: 12.5, color: unread ? C.ink : C.muted, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {entry.lastSenderRole === "admin" && <span style={{ fontWeight: 700, color: C.amberInk }}>You: </span>}{entry.lastMessagePreview}
                      </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5, flexShrink: 0 }}>
                      <span style={{ ...body, fontSize: 11.5, fontWeight: unread ? 800 : 600, color: unread ? C.amberInk : C.muted, whiteSpace: "nowrap" }} title={new Date(entry.lastMessageAt).toLocaleString()}>{whenText(entry.lastMessageAt)}</span>
                      {unread ? <span style={{ ...mono, minWidth: 20, height: 20, borderRadius: 999, background: C.signal, color: C.onSignal, fontSize: 11, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", padding: "0 6px" }} aria-label={`${entry.unreadCount} unread`}>{entry.unreadCount}</span> : <ChevronRight size={15} color={C.muted} />}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
        </div>
        {openSupplier ? (
          <SupplierChatPanel key={openSupplier.supplierId} supplierId={openSupplier.supplierId} supplierName={openSupplier.supplierName}
            country={openEntry ? openEntry.country : null} onOpenSupplier={msgNav && msgNav.onOpenSupplier ? (id) => msgNav.onOpenSupplier(id) : null}
            onSessionExpired={onSessionExpired} onChanged={refreshInbox} />
        ) : loadState === "ready" && inbox.length > 0 ? (
          <div data-testid="supplier-chat-empty" style={{ ...body, width: 480, maxWidth: "100%", height: "calc(100vh - 150px)", minHeight: 460, borderRadius: 22, border: `1px dashed ${C.lineStrong}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, color: C.muted, fontSize: 13 }}>
            <MessageSquare size={28} color={C.muted} />
            Pick a conversation on the left
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SupplierMessageThreadPage({ supplierId, supplierName, onBack, onSessionExpired }) {
  const [messages, setMessages] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [showOriginalFor, setShowOriginalFor] = useState({});

  // Real, silent load -- used by both the very first load and every
  // background poll below. showErrors is false for a background poll:
  // a real transient failure there shouldn't blank out an already-
  // loaded thread with an error message.
  const load = (showErrors = true) => {
    fetchSupplierMessageThread(getStoredToken(), supplierId)
      .then(setMessages)
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        if (showErrors) setErrorMessage(err.message);
      });
  };

  // Real auto-refresh (new) -- mirrors the exact same proven pattern
  // just built for mobile's own ticket/return threads and this app's
  // own MessagesPage (the supplier-portal side of this identical real
  // conversation): an admin previously had to manually leave and
  // re-enter this thread to see whether a supplier had replied yet.
  // Polls every 20s while this thread is open.
  useEffect(() => {
    load(true);
    const interval = setInterval(() => load(false), 5000);
    return () => clearInterval(interval);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async () => {
    if (!input.trim() || isSending) return;
    setIsSending(true);
    setErrorMessage(null);
    try {
      await sendSupplierMessage(getStoredToken(), supplierId, input.trim());
      setInput("");
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSending(false);
    }
  };

  // patch-suppliers-redesign: a navy band (initials, name, "translated both ways"), the messages grouped by day with who wrote each and when,
  // the supplier's in the translation with "Show original", and the reply bar fixed at the bottom.
  const initials = String(supplierName || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const dayText = (d) => {
    const now = new Date(); const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === now.toDateString()) return "Today";
    if (d.toDateString() === y.toDateString()) return "Yesterday";
    return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  };
  let lastDay = null;
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: "100vh" }}>
      <div data-leap-header="" style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 24px", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)` }}>
        <button onClick={onBack} aria-label="Back" title="Back" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color="#fff" /></button>
        <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 12, background: C.signal, color: C.onSignal, display: "flex", alignItems: "center", justifyContent: "center", ...body, fontWeight: 800, fontSize: 14, flexShrink: 0 }}>{initials}</span>
        <div style={{ minWidth: 0 }}>
          <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: C.signal }}>Supplier Messages</div>
          <div style={{ ...disp, fontSize: 20, fontWeight: 800, color: "#fff", letterSpacing: "-0.01em" }}>{supplierName}</div>
        </div>
        <span style={{ ...body, marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: C.onNavyMuted, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 999, padding: "5px 12px" }}>
          <Globe size={13} color={C.onNavyMuted} /> English ⇄ 中文, translated automatically
        </span>
      </div>
      <div style={{ flex: 1, padding: "18px 24px", display: "flex", flexDirection: "column", gap: 10, overflowY: "auto", background: C.canvas }}>
        {errorMessage && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px" }}>{errorMessage}</div>}
        {messages === null && !errorMessage && <div style={{ ...body, fontSize: 13, color: C.muted }}>Loading…</div>}
        {messages !== null && messages.length === 0 && <div style={{ ...body, fontSize: 13, color: C.muted, textAlign: "center", padding: 30 }}>No messages yet. Write the first one below.</div>}
        {messages !== null && messages.map((m) => {
          const isMe = m.senderRole === "admin";
          // Admin's OWN messages show their own English original by default. A supplier's messages show the Chinese -> English TRANSLATION by
          // default, with a toggle to see the Chinese original (auto-translation isn't perfect, so admin can check it).
          const defaultText = isMe ? m.originalText : (m.translatedText || m.originalText);
          const showingOriginal = showOriginalFor[m.id] || false;
          const displayText = (!isMe && showingOriginal) ? m.originalText : defaultText;
          const canToggle = !isMe && m.translationStatus === "success";
          const at = new Date(m.createdAt);
          const day = Number.isNaN(at.getTime()) ? null : at.toDateString();
          const showDay = day && day !== lastDay;
          if (day) lastDay = day;
          const colors = msgColor(isMe ? "admin" : "supplier");
          return (
            <React.Fragment key={m.id}>
              {showDay && (
                <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "8px 0 2px" }}>
                  <span style={{ flex: 1, height: 1, background: C.line }} />
                  <span style={{ ...body, fontSize: 11, fontWeight: 800, color: C.muted, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 999, padding: "2px 10px" }}>{dayText(at)}</span>
                  <span style={{ flex: 1, height: 1, background: C.line }} />
                </div>
              )}
              <div style={{ alignSelf: isMe ? "flex-end" : "flex-start", maxWidth: "68%", display: "flex", flexDirection: "column", alignItems: isMe ? "flex-end" : "flex-start" }}>
                <span style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.muted, marginBottom: 3, letterSpacing: "0.04em" }}>
                  {isMe ? "LEAP" : supplierName.toUpperCase()}{day ? ` · ${at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : ""}
                </span>
                <div style={{ ...body, fontSize: 13.5, padding: "10px 14px", borderRadius: isMe ? "14px 14px 4px 14px" : "14px 14px 14px 4px", lineHeight: 1.5, background: colors.bg, color: colors.fg, boxShadow: "0 1px 2px rgba(11,49,70,0.08)", whiteSpace: "pre-wrap" }}>
                  {displayText}
                </div>
                {!isMe && m.translationStatus === "unavailable" && (
                  <div style={{ ...body, fontSize: 10.5, color: C.muted, marginTop: 3 }}>(auto-translation unavailable — showing original Chinese)</div>
                )}
                {canToggle && (
                  <button
                    onClick={() => setShowOriginalFor((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                    style={{ ...body, fontSize: 11, fontWeight: 700, color: C.torque, background: "none", border: "none", cursor: "pointer", padding: 0, marginTop: 4 }}
                  >
                    {showingOriginal ? "Show translation" : "Show original"}
                  </button>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>
      <div style={{ position: "sticky", bottom: 0, zIndex: 5, padding: "12px 24px 16px", borderTop: `1px solid ${C.line}`, background: "#fff" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", background: C.surfaceHigh, border: `1px solid ${C.line}`, borderRadius: 14, padding: "6px 6px 6px 16px" }}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="Type a message (English)…"
            aria-label="Message"
            data-leap-plain=""
            style={{ ...body, flex: 1, border: "none", background: "transparent", padding: "8px 0", fontSize: 13.5, outline: "none", color: C.ink }}
          />
          <button onClick={send} disabled={isSending || !input.trim()} aria-label="Send" style={{ ...body, height: 40, padding: "0 18px", borderRadius: 10, background: isSending || !input.trim() ? "#D1D5DB" : C.signal, border: "none", display: "inline-flex", alignItems: "center", gap: 7, color: C.onSignal, fontSize: 13, fontWeight: 800, cursor: isSending || !input.trim() ? "default" : "pointer" }}>
            <Send size={15} color={C.onSignal} /> {isSending ? "Sending…" : "Send"}
          </button>
        </div>
        <div style={{ ...body, fontSize: 11, color: C.muted, marginTop: 6 }}>Press Enter to send. The supplier reads your message in Chinese; the English original is kept.</div>
      </div>
    </div>
  );
}

// Real, admin-managed promo codes (migration 020) — a general
// promotions engine, deliberately expanded beyond "just referral
// rewards" once it became clear the actual need was broader: real
// event/campaign codes alongside real referral-generated ones, same
// underlying system either way.
function PromoCodesPage({ onSessionExpired }) {
  const [codes, setCodes] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);

  const [newCode, setNewCode] = useState("");
  const [newType, setNewType] = useState("percentage");
  const [newValue, setNewValue] = useState("");
  const [newMaxTotalUses, setNewMaxTotalUses] = useState("");
  const [newMaxUsesPerBuyer, setNewMaxUsesPerBuyer] = useState("1");
  const [newStartsAt, setNewStartsAt] = useState("");
  const [newExpiresAt, setNewExpiresAt] = useState("");
  // Real audience targeting (migration 021) -- combinable, AND logic.
  const [newRequireNewUser, setNewRequireNewUser] = useState(false);
  const [newMinTotalSpend, setNewMinTotalSpend] = useState("");
  const [newMinOrderCount, setNewMinOrderCount] = useState("");
  const [newMinInactiveDays, setNewMinInactiveDays] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [promoFilter, setPromoFilter] = useState("all");      // patch-support-navy: all | live | scheduled | off | referral
  const [promoQuery, setPromoQuery] = useState("");

  const load = () => {
    setLoadState("loading");
    fetchPromoCodes(getStoredToken())
      .then((data) => { setCodes(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCreate = async () => {
    if (!newCode.trim() || (newType !== "free_shipping" && !newValue)) {
      setErrorMessage("A code, and a value for percentage/flat codes, are required.");
      return;
    }
    if (newStartsAt && newExpiresAt && new Date(newStartsAt) >= new Date(newExpiresAt)) {
      setErrorMessage("The start date must be before the expiry date.");
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await createPromoCode(getStoredToken(), {
        code: newCode.trim().toUpperCase(),
        type: newType,
        value: newType === "free_shipping" ? null : Number(newValue),
        maxTotalUses: newMaxTotalUses ? Number(newMaxTotalUses) : null,
        maxUsesPerBuyer: Number(newMaxUsesPerBuyer) || 1,
        startsAt: newStartsAt ? new Date(newStartsAt).toISOString() : null,
        expiresAt: newExpiresAt ? new Date(newExpiresAt).toISOString() : null,
        requireNewUser: newRequireNewUser,
        minTotalSpend: newMinTotalSpend ? Number(newMinTotalSpend) : null,
        minOrderCount: newMinOrderCount ? Number(newMinOrderCount) : null,
        minInactiveDays: newMinInactiveDays ? Number(newMinInactiveDays) : null,
      });
      setNewCode(""); setNewValue(""); setNewMaxTotalUses(""); setNewMaxUsesPerBuyer("1"); setNewStartsAt(""); setNewExpiresAt("");
      setNewRequireNewUser(false); setNewMinTotalSpend(""); setNewMinOrderCount(""); setNewMinInactiveDays("");
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (code, isActive) => {
    try {
      await updatePromoCode(getStoredToken(), code, { isActive: !isActive });
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleDelete = async (code) => {
    try {
      await deletePromoCode(getStoredToken(), code);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message); // e.g. the real 409 "has redemptions" message
    }
  };

  // patch-support-navy (mockup): navy number cards that open a list, and a navy bar with the lists, a search and Export
  const isScheduled = (c) => Boolean(c.startsAt && new Date(c.startsAt) > new Date());
  const PROMO_LISTS = { all: () => true, live: (c) => c.isActive && !isScheduled(c), scheduled: isScheduled, off: (c) => !c.isActive, referral: (c) => c.source === "referral" };
  const pq = promoQuery.trim().toLowerCase();
  const shownCodes = codes.filter(PROMO_LISTS[promoFilter]).filter((c) => !pq || String(c.code).toLowerCase().includes(pq));
  const promoCount = (k) => codes.filter(PROMO_LISTS[k]).length;
  const usedAll = codes.reduce((n, c) => n + (Number(c.usedCount) || 0), 0);
  const promoKpis = [
    { id: "live", label: "Active now", value: promoCount("live"), note: "buyers can use them" },
    { id: "scheduled", label: "Scheduled", value: promoCount("scheduled"), note: "start later" },
    { id: "off", label: "Turned off", value: promoCount("off"), note: "not usable" },
    { id: "all", label: "Times used", value: usedAll.toLocaleString(), note: "all codes together" },
    { id: "referral", label: "From referrals", value: promoCount("referral"), note: "made by buyers' invites" },
  ];
  const filter = promoFilter; const setFilter = setPromoFilter;

  return (
    <div>
      <TopBar title="Promo Codes" subtitle="Real admin-created event/campaign codes, and real referral-generated rewards — one system" />
      {loadState === "ready" && (
        <div data-testid="promo-kpis" style={{ padding: "12px 20px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>      {/* patch-support-navy */}
          {promoKpis.map((k) => (
            <button key={k.id} type="button" aria-pressed={filter === k.id && k.id !== "all"} onClick={() => setFilter(k.id)} data-testid={`promo-kpi-${k.id}`}
              style={{ ...body, textAlign: "left", minWidth: 0, cursor: "pointer", border: "none", borderRadius: 12, padding: "9px 12px", color: "#fff",
                background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, boxShadow: filter === k.id && k.id !== "all" ? `0 0 0 2px ${C.signal}, 0 6px 16px rgba(7,32,47,.25)` : "0 6px 16px rgba(7,32,47,.18)" }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{k.label}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 2, minWidth: 0 }}>
                <span style={{ ...mono, fontSize: 20, fontWeight: 700, color: k.hot ? "#FF8A7A" : "#fff" }}>{k.value}</span>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: C.onNavyMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{k.note}</span>
              </div>
            </button>
          ))}
        </div>
      )}
      <div style={{ margin: "10px 20px 0", padding: "8px 10px", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>      {/* patch-support-navy */}
        <div role="group" aria-label="Which codes" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {[["all", "All"], ["live", "Active"], ["scheduled", "Scheduled"], ["off", "Off"], ["referral", "Referral"]].map(([id, label]) => {
            const active = promoFilter === id;
            return (
              <button key={id} type="button" aria-pressed={active} onClick={() => setPromoFilter(id)}
                style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 10px", borderRadius: 8, border: "none", cursor: "pointer", whiteSpace: "nowrap",
                  background: active ? C.signal : "transparent", color: active ? C.onSignal : "#C9D6E0", fontSize: 12.5, fontWeight: 700 }}>
                {label}
                <span aria-hidden="true" style={{ ...mono, fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "1px 7px", background: false ? C.red : active ? C.navy : "rgba(255,255,255,0.12)", color: false ? "#fff" : active ? C.signal : "#fff" }}>{loadState === "ready" ? promoCount(id) : "…"}</span>
              </button>
            );
          })}
        </div>
        <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}>
          <input type="search" value={promoQuery} onChange={(e) => setPromoQuery(e.target.value)} placeholder="🔎 Search a code…" aria-label="Search codes"
            style={{ ...body, height: 32, width: 200, maxWidth: "100%", boxSizing: "border-box", padding: "0 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.22)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 12.5, outline: "none" }} />
        {/* Real export (new) -- same reusable exportToExcel() util
            already used for Orders/Suppliers/Payouts/Returns/Audit
            Log/Tickets, just never added here. */}
        <button
          disabled={codes.length === 0}
          onClick={() => exportToExcel({
            filename: `promo-codes-${new Date().toISOString().slice(0, 10)}`,
            sheetName: "Promo Codes",
            columns: [
              { header: "Code", key: "code", width: 18 },
              { header: "Source", key: "source", width: 12 },
              { header: "Type", key: "type", width: 14 },
              { header: "Value", key: "value", width: 12 },
              { header: "Used", key: "usedCount", width: 10 },
              { header: "Active", key: "isActive", width: 10 },
              { header: "Max total uses", key: "maxTotalUses", width: 14 },
              { header: "Max per buyer", key: "maxUsesPerBuyer", width: 14 },
              { header: "Starts", key: "startsAt", width: 16 },
              { header: "Expires", key: "expiresAt", width: 16 },
            ],
            rows: codes.map((c) => ({
              code: c.code, source: c.source === "referral" ? "Referral" : "Admin",
              type: c.type, value: c.type === "free_shipping" ? "—" : c.value,
              usedCount: c.usedCount,
              isActive: c.isActive ? "Yes" : "No",
              maxTotalUses: c.maxTotalUses ?? "Unlimited", maxUsesPerBuyer: c.maxUsesPerBuyer,
              startsAt: c.startsAt ? new Date(c.startsAt).toLocaleDateString() : "—",
              expiresAt: c.expiresAt ? new Date(c.expiresAt).toLocaleDateString() : "—",
            })),
          })}
          style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 32, padding: "0 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.1)", color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: codes.length === 0 ? "default" : "pointer", opacity: codes.length === 0 ? 0.5 : 1 }}
        >
          <Download size={13} /> Export
        </button>
        </span>
      </div>
      <div style={{ padding: "14px 20px 24px" }}>
        {errorMessage && <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 16 }}>{errorMessage}</div>}
        <Card>
          <div style={{ padding: 18 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>      {/* patch-support-navy */}
              <span style={{ width: 30, height: 30, borderRadius: 9, background: C.navy, display: "flex", alignItems: "center", justifyContent: "center", ...mono, fontSize: 16, fontWeight: 800, color: C.signal }}>+</span>
              <span style={{ ...disp, fontSize: 14.5, fontWeight: 800, color: C.ink }}>Create a code</span>
            </div>
            <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap", alignItems: "center", border: `1px solid ${C.signal}`, background: C.goldTint, borderRadius: 12, padding: 12, boxShadow: `inset 4px 0 0 ${C.navy}` }}>
              <input value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="Code (e.g. SUMMER10)" style={{ ...body, flex: 1, minWidth: 140, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <select value={newType} onChange={(e) => setNewType(e.target.value)} style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }}>
                <option value="percentage">% off</option>
                <option value="flat">$ off</option>
                <option value="free_shipping">Free shipping</option>
              </select>
              {newType !== "free_shipping" && (
                <input value={newValue} onChange={(e) => setNewValue(e.target.value)} type="number" placeholder={newType === "percentage" ? "10 (%)" : "5.00 ($)"} style={{ ...body, width: 100, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              )}
              <input value={newMaxTotalUses} onChange={(e) => setNewMaxTotalUses(e.target.value)} type="number" placeholder="Max total uses (blank = ∞)" style={{ ...body, width: 160, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <input value={newMaxUsesPerBuyer} onChange={(e) => setNewMaxUsesPerBuyer(e.target.value)} type="number" placeholder="Max per buyer" style={{ ...body, width: 110, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ ...body, fontSize: 10, color: C.muted }}>Starts (blank = now)</span>
                <input value={newStartsAt} onChange={(e) => setNewStartsAt(e.target.value)} type="date" style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ ...body, fontSize: 10, color: C.muted }}>Expires (blank = never)</span>
                <input value={newExpiresAt} onChange={(e) => setNewExpiresAt(e.target.value)} type="date" style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 11px", fontSize: 13 }} />
              </div>
              <button disabled={isSubmitting} onClick={handleCreate} style={{ ...body, display: "flex", alignItems: "center", gap: 5, padding: "8px 14px", borderRadius: 8, border: "none", background: isSubmitting ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 700, cursor: isSubmitting ? "default" : "pointer" }}>
                <Check size={13} /> Create
              </button>
            </div>

            <div style={{ display: "flex", gap: 8, marginBottom: 18, flexWrap: "wrap", alignItems: "center", padding: "10px 12px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, borderRadius: 12 }}>      {/* patch-support-navy */}
              <span style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>Who can use it (optional, combinable):</span>
              <label style={{ ...body, display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, color: "#fff" }}>
                <input type="checkbox" checked={newRequireNewUser} onChange={(e) => setNewRequireNewUser(e.target.checked)} />
                New users only
              </label>
              <input value={newMinTotalSpend} onChange={(e) => setNewMinTotalSpend(e.target.value)} type="number" placeholder="Min lifetime spend ($)" style={{ ...body, width: 160, border: `1px solid ${C.line}`, borderRadius: 8, padding: "7px 10px", fontSize: 12.5 }} />
              <input value={newMinOrderCount} onChange={(e) => setNewMinOrderCount(e.target.value)} type="number" placeholder="Min real orders" style={{ ...body, width: 130, border: `1px solid ${C.line}`, borderRadius: 8, padding: "7px 10px", fontSize: 12.5 }} />
              <input value={newMinInactiveDays} onChange={(e) => setNewMinInactiveDays(e.target.value)} type="number" placeholder="Inactive days (win-back)" style={{ ...body, width: 170, border: `1px solid ${C.line}`, borderRadius: 8, padding: "7px 10px", fontSize: 12.5 }} />
            </div>

            {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 12 }}>Loading…</div>}
            {loadState === "ready" && shownCodes.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 20, textAlign: "center" }}>{codes.length === 0 ? "No promo codes yet." : "No code in this list."}</div>}
            {/* patch-support-redesign: each code as a coupon card: the code, where it came from, what it gives, how much it has been used, its dates and audience */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: 14 }}>
            {loadState === "ready" && shownCodes.map((c) => {
              const scheduled = c.startsAt && new Date(c.startsAt) > new Date();
              const full = c.maxTotalUses && c.usedCount >= c.maxTotalUses;
              const near = c.maxTotalUses && c.usedCount / c.maxTotalUses >= 0.8;
              const pct = c.maxTotalUses ? Math.min(100, (c.usedCount / c.maxTotalUses) * 100) : null;
              return (
              <div key={c.code} data-testid="promo-card" style={{ display: "flex", background: "#fff", border: `1px solid ${c.isActive ? C.line : C.lineStrong}`, borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.05)", overflow: "hidden", opacity: c.isActive ? 1 : 0.72 }}>
                <div style={{ width: 112, flexShrink: 0, background: c.isActive ? `linear-gradient(160deg, ${C.navyDeep}, ${C.navy} 70%, ${C.navySoft})` : "#8A93A0", color: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "12px 8px", borderRight: "2px dashed rgba(255,255,255,0.0)", position: "relative" }}>
                  <div style={{ ...mono, fontSize: 22, fontWeight: 800, color: c.isActive ? C.signal : "#fff", lineHeight: 1 }}>{c.type === "percentage" ? `${c.value}%` : c.type === "flat" ? `$${c.value}` : "🚚"}</div>
                  <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: c.isActive ? C.onNavyMuted : "#fff", marginTop: 4 }}>{c.type === "free_shipping" ? "shipping" : "off"}</div>
                  <span aria-hidden="true" style={{ position: "absolute", right: -8, top: -8, width: 16, height: 16, borderRadius: "50%", background: C.canvas }} />
                  <span aria-hidden="true" style={{ position: "absolute", right: -8, bottom: -8, width: 16, height: 16, borderRadius: "50%", background: C.canvas }} />
                </div>
                <div style={{ flex: 1, minWidth: 0, padding: "12px 14px", borderLeft: `2px dashed ${C.line}` }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ ...mono, fontSize: 16, fontWeight: 800, color: C.ink, letterSpacing: "0.04em" }}>{c.code}</span>
                    <PlateChip small>{c.source === "referral" ? "Referral" : "Admin"}</PlateChip>
                    {!c.isActive && <span style={{ ...body, fontSize: 10.5, fontWeight: 700, color: C.muted, border: `1px solid ${C.line}`, borderRadius: 6, padding: "2px 7px" }}>Inactive</span>}
                    {scheduled && (
                      <span style={{ ...body, fontSize: 10.5, fontWeight: 700, color: C.torque, border: `1px solid ${C.torque}`, borderRadius: 6, padding: "2px 7px" }}>Scheduled</span>
                    )}
                  </div>
                  <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 4 }}>
                    {c.type === "percentage" && `${c.value}% off`}
                    {c.type === "flat" && `$${c.value} off`}
                    {c.type === "free_shipping" && "Free shipping"}
                    {" · "}
                    <span style={{ fontWeight: full ? 700 : 400, color: full ? C.red : (near ? C.amber : C.muted) }}>
                      {c.usedCount} used
                    </span>
                    {" · "}Max {c.maxTotalUses ?? "∞"} uses total, {c.maxUsesPerBuyer} per buyer
                  </div>
                  {pct !== null && <div style={{ height: 5, borderRadius: 3, background: "#E8EBEF", overflow: "hidden", marginTop: 6 }}><div style={{ height: "100%", width: `${pct}%`, background: full ? C.red : near ? C.amber : C.gauge }} /></div>}
                  {(c.startsAt || c.expiresAt) && <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 6 }}>{c.startsAt && `Starts ${new Date(c.startsAt).toLocaleDateString()}`}{c.startsAt && c.expiresAt ? " · " : ""}{c.expiresAt && `Expires ${new Date(c.expiresAt).toLocaleDateString()}`}</div>}
                  {(c.requireNewUser || c.minTotalSpend != null || c.minOrderCount != null || c.minInactiveDays != null) && (
                    <div style={{ ...body, fontSize: 11.5, fontWeight: 600, color: C.torqueInk, background: C.torqueBg, borderRadius: 8, padding: "4px 8px", marginTop: 6 }}>
                      Targets: {[
                        c.requireNewUser && "new users only",
                        c.minTotalSpend != null && `$${c.minTotalSpend}+ lifetime spend`,
                        c.minOrderCount != null && `${c.minOrderCount}+ real orders`,
                        c.minInactiveDays != null && `inactive ${c.minInactiveDays}+ days`,
                      ].filter(Boolean).join(" · ")}
                    </div>
                  )}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
                    <button onClick={() => handleToggleActive(c.code, c.isActive)} style={{ ...body, fontSize: 12, fontWeight: 800, height: 30, padding: "0 12px", borderRadius: 8, border: `1px solid ${c.isActive ? C.line : C.gauge}`, background: c.isActive ? "#fff" : C.gaugeBg, color: c.isActive ? C.ink : C.gaugeInk, cursor: "pointer" }}>
                      {c.isActive ? "Deactivate" : "Activate"}
                    </button>
                    <button onClick={() => handleDelete(c.code)} title="Delete" aria-label={`Delete ${c.code}`} style={{ marginLeft: "auto", width: 30, height: 30, borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}><X size={14} color={C.red} /></button>
                  </div>
                </div>
              </div>
              );
            })}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

// Real payouts (migration 024) -- CONFIRMED SCOPE: no automatic payout
// schedule (real timing varies per supplier based on individual
// agreements) -- instead, a real "amount currently owed" per supplier
// (delivered, past the real return window, no return case ever filed),
// and a real, manual "Record payout" action an owner/admin triggers
// whenever it's actually time to pay a given supplier.
// Real product reviews moderation (migration 025) -- the same real
// quality gate every product listing already goes through. CONFIRMED
// SCOPE: whether a review requires a real verified purchase is
// admin-decided, not hardcoded either way.
function StarRatingDisplay({ rating }) {
  return (
    <div style={{ display: "flex", gap: 2 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={14} fill={n <= rating ? C.amber : "none"} color={n <= rating ? C.amber : C.line} />
      ))}
    </div>
  );
}

function ReviewsPage({ onSessionExpired }) {
  const [activeTab, setActiveTab] = useState("pending");
  const [reviews, setReviews] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [actioningId, setActioningId] = useState(null);
  const [requireVerified, setRequireVerified] = useState(false);
  const [isSavingSetting, setIsSavingSetting] = useState(false);

  const load = () => {
    setLoadState("loading");
    // Real, defensive clearing on every tab switch -- avoids briefly
    // showing the real previous tab's stale reviews while the new
    // tab's real data is still in flight. The render logic itself is
    // ALSO defensive (see the flagReasons fallback below), since React
    // can still render once with the new activeTab before this state
    // update takes effect -- belt and suspenders, not just one fix.
    setReviews([]);
    const fetchReviews = activeTab === "pending" ? fetchPendingReviews(getStoredToken()) : fetchFlaggedReviews(getStoredToken());
    Promise.all([fetchReviews, fetchRequireVerifiedPurchase(getStoredToken())])
      .then(([reviewData, settingData]) => {
        setReviews(reviewData);
        setRequireVerified(settingData.requireVerifiedPurchase);
        setLoadState("ready");
      })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleModerate = async (reviewId, action) => {
    setActioningId(reviewId);
    setErrorMessage(null);
    try {
      await moderateReview(getStoredToken(), reviewId, action);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setActioningId(null);
    }
  };

  // Real dismiss-flags action (migration 033) -- clears the real flags
  // on this review without changing its real status at all. To hide
  // the review instead, the existing real "Reject" action (above) is
  // reused directly, since a rejected review is already correctly
  // hidden from public view -- no separate "hide" action needed.
  const handleDismissFlags = async (reviewId) => {
    setActioningId(reviewId);
    setErrorMessage(null);
    try {
      await dismissReviewFlags(getStoredToken(), reviewId);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setActioningId(null);
    }
  };

  const handleToggleRequireVerified = async () => {
    setIsSavingSetting(true);
    setErrorMessage(null);
    try {
      const result = await updateRequireVerifiedPurchase(getStoredToken(), !requireVerified);
      setRequireVerified(result.requireVerifiedPurchase);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSavingSetting(false);
    }
  };

  // patch-support-redesign: the "verified purchase" setting as a switch card, Pending / Flagged, then the reviews as cards (stars, the words in a
  // quote, the photos that open large, who and when, the reports in red), with the decisions at the bottom of each card.
  return (
    <div>
      <TopBar title="Reviews" subtitle={loadState === "ready" ? `${reviews.length} ${activeTab} review${reviews.length === 1 ? "" : "s"}` : "Loading…"} />
      <div style={{ padding: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 14, boxShadow: "0 8px 24px rgba(7,32,47,0.22)", padding: "14px 16px", marginBottom: 12 }}>      {/* patch-support-navy */}
          <span style={{ width: 40, height: 40, borderRadius: 11, background: C.signal, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Check size={18} color={C.onSignal} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>Review rule</div>
            <div style={{ ...body, fontSize: 13.5, fontWeight: 800, color: "#fff" }}>Require verified purchase to review</div>
            <div style={{ ...body, fontSize: 12, color: C.onNavyMuted, marginTop: 2 }}>When on, only buyers who actually received the product can submit a review.</div>
          </div>
          <button
            onClick={handleToggleRequireVerified}
            disabled={isSavingSetting}
            aria-pressed={requireVerified}
            style={{ ...body, display: "inline-flex", alignItems: "center", gap: 8, height: 34, padding: "0 6px 0 12px", borderRadius: 999, border: `1px solid ${requireVerified ? C.gauge : C.lineStrong}`, background: requireVerified ? C.gaugeBg : "#fff", color: requireVerified ? C.gaugeInk : C.muted, fontSize: 12.5, fontWeight: 800, cursor: isSavingSetting ? "default" : "pointer" }}
          >{requireVerified ? "On" : "Off"}<span aria-hidden="true" style={{ width: 36, height: 22, borderRadius: 20, background: requireVerified ? C.gauge : "#D1D5DB", position: "relative", display: "inline-block" }}><span style={{ position: "absolute", top: 2, left: requireVerified ? 16 : 2, width: 18, height: 18, borderRadius: "50%", background: "#fff", transition: "left 0.15s" }} /></span></button>
        </div>

        <div style={{ marginBottom: 16, padding: "8px 10px", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>      {/* patch-support-navy */}
          <div role="group" aria-label="Which reviews" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {[["pending", "Pending"], ["flagged", "Reported"]].map(([id, label]) => {
              const active = activeTab === id;
              return (
                <button key={id} type="button" aria-pressed={active} onClick={() => setActiveTab(id)}
                  style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 12px", borderRadius: 8, border: "none", cursor: "pointer", whiteSpace: "nowrap", background: active ? C.signal : "transparent", color: active ? C.onSignal : "#C9D6E0", fontSize: 12.5, fontWeight: 700 }}>
                  {label}
                  {active && loadState === "ready" && <span aria-hidden="true" style={{ ...mono, fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "1px 7px", background: C.navy, color: C.signal }}>{reviews.length}</span>}
                </button>
              );
            })}
          </div>
          <span style={{ marginLeft: "auto", ...body, fontSize: 12, color: C.onNavyMuted }}>{activeTab === "pending" ? "New reviews wait here until you approve them" : "Reviews buyers reported as wrong or rude"}</span>
        </div>

        {errorMessage && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "9px 12px", marginBottom: 16 }}>{errorMessage}</div>}
        {loadState === "loading" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading…</div></Card>}
        {loadState === "error" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>Couldn't load reviews: {errorMessage}</div></Card>}
        {loadState === "ready" && reviews.length === 0 && (
          <div style={{ padding: 36, textAlign: "center", ...body, fontSize: 13, color: C.muted, background: "#fff", border: `1px dashed ${C.lineStrong}`, borderRadius: 14 }}>
            {activeTab === "pending" ? "Nothing awaiting review right now." : "No reviews have been reported."}
          </div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(380px, 1fr))", gap: 14 }}>
        {loadState === "ready" && reviews.map((r) => (
          <div key={r.id} data-testid="review-card" style={{ background: "#fff", border: `1px solid ${activeTab === "flagged" ? "#EBC2BD" : C.line}`, borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.05)", display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 16px", borderRadius: "14px 14px 0 0", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, boxShadow: activeTab === "flagged" ? `inset 0 -3px 0 ${C.red}` : `inset 0 -3px 0 ${C.signal}` }}>      {/* patch-support-navy */}
              <div style={{ ...body, flex: 1, minWidth: 0, fontSize: 14, fontWeight: 800, color: "#fff" }}>{r.productName}</div>
              <StarRatingDisplay rating={r.rating} />
            </div>
            <div style={{ padding: "12px 16px 14px", flex: 1 }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <div style={{ ...body, flex: 1, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted }}>{r.isVerifiedPurchase ? "Verified buyer" : "Review"}</div>
                <span style={{ ...mono, fontSize: 13, fontWeight: 800, color: r.rating >= 4 ? C.gaugeInk : r.rating <= 2 ? C.redInk : C.amberInk, background: r.rating >= 4 ? C.gaugeBg : r.rating <= 2 ? C.redBg : C.amberBg, borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap" }}>{r.rating}.0 ★</span>
              </div>
              <div style={{ height: 8 }} />
              {r.comment && <div style={{ ...body, fontSize: 13, color: C.ink, lineHeight: 1.5, background: C.surfaceHigh, borderLeft: `3px solid ${C.signal}`, borderRadius: "0 8px 8px 0", padding: "8px 12px", marginBottom: 8 }}>{r.comment}</div>}
              {r.photos && r.photos.length > 0 && (
                <div style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                  {r.photos.map((url, i) => (
                    <EnlargeablePhoto key={i} src={`${API_BASE_URL}${url}`} style={{ width: 64, height: 64, borderRadius: 10, objectFit: "cover", border: `1px solid ${C.line}`, display: "block" }} />
                  ))}
                </div>
              )}
              <div style={{ ...body, fontSize: 11.5, color: C.muted, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                {r.buyerName || "Buyer"} · {new Date(r.createdAt).toLocaleDateString()}
                {r.isVerifiedPurchase && (
                  <span style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.gaugeInk, background: C.gaugeBg, padding: "2px 8px", borderRadius: 999 }}>
                    ✓ Verified Purchase
                  </span>
                )}
              </div>
              {activeTab === "flagged" && (
                <div style={{ marginTop: 10, padding: 10, background: C.redBg, borderRadius: 10 }}>
                  <div style={{ ...body, fontSize: 12, fontWeight: 800, color: C.red, marginBottom: 4 }}>
                    Reported {r.flagCount} time{r.flagCount === 1 ? "" : "s"}
                  </div>
                  {(r.flagReasons || []).map((reason, i) => (
                    <div key={i} style={{ ...body, fontSize: 12, color: C.ink }}>“{reason}”</div>
                  ))}
                </div>
              )}
            </div>
            <div style={{ display: "flex", gap: 8, padding: "10px 16px", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh, borderRadius: "0 0 14px 14px" }}>
              {activeTab === "pending" ? (
                <>
                  <button
                    disabled={actioningId === r.id}
                    onClick={() => handleModerate(r.id, "approve")}
                    style={{ ...body, flex: 1, height: 36, borderRadius: 10, border: "none", background: C.navy, color: C.signal, fontSize: 13, fontWeight: 800, cursor: "pointer", opacity: actioningId === r.id ? 0.6 : 1 }}
                  >Approve</button>
                  <button
                    disabled={actioningId === r.id}
                    onClick={() => handleModerate(r.id, "reject")}
                    style={{ ...body, height: 36, padding: "0 16px", borderRadius: 10, border: `1px solid #EBC2BD`, background: "#fff", color: C.red, fontSize: 13, fontWeight: 800, cursor: "pointer", opacity: actioningId === r.id ? 0.6 : 1 }}
                  >Reject</button>
                </>
              ) : (
                <>
                  <button
                    disabled={actioningId === r.id}
                    onClick={() => handleDismissFlags(r.id)}
                    style={{ ...body, flex: 1, height: 36, borderRadius: 10, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, fontSize: 13, fontWeight: 800, cursor: "pointer", opacity: actioningId === r.id ? 0.6 : 1 }}
                  >Dismiss</button>
                  <button
                    disabled={actioningId === r.id}
                    onClick={() => handleModerate(r.id, "reject")}
                    style={{ ...body, height: 36, padding: "0 16px", borderRadius: 10, border: "none", background: C.red, color: "#fff", fontSize: 13, fontWeight: 800, cursor: "pointer", opacity: actioningId === r.id ? 0.6 : 1 }}
                  >Hide review</button>
                </>
              )}
            </div>
          </div>
        ))}
        </div>
      </div>
    </div>
  );
}

function PayoutsPage({ onSessionExpired }) {
  const [owed, setOwed] = useState([]);
  const [payoutMethods, setPayoutMethods] = useState({}); // supplierId -> payout method (or null)
  const [history, setHistory] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [payingSupplierId, setPayingSupplierId] = useState(null);
  const [payPanel, setPayPanel] = useState(null);      // patch-admin-pay-panel: the supplier being paid through the panel
  const [paidNote, setPaidNote] = useState(null);
  const payoutsNav = useContext(NavigationContext);      // patch-admin-changes-waiting: "Review the change" opens the supplier

  const load = () => {
    setLoadState("loading");
    Promise.all([fetchPayoutsOwed(getStoredToken()), fetchPayoutHistory(getStoredToken())])
      .then(async ([owedData, historyData]) => {
        setOwed(owedData);
        setHistory(historyData);
        // Real payout method per supplier currently owed (migration
        // 034) -- fetched alongside, so an admin can see (or confirm
        // the real absence of) where the money is supposed to go,
        // right next to the amount and the Record payout action.
        const methods = {};
        await Promise.all(owedData.map(async (o) => {
          try {
            methods[o.supplierId] = await fetchSupplierPayoutMethod(getStoredToken(), o.supplierId);
          } catch {
            methods[o.supplierId] = null;
          }
        }));
        setPayoutMethods(methods);
        setLoadState("ready");
      })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => Promise.all([fetchPayoutsOwed(getStoredToken()), fetchPayoutHistory(getStoredToken())]).then(([owedData, historyData]) => { setIfChanged(setOwed)(owedData); setIfChanged(setHistory)(historyData); }), { enabled: loadState === "ready" });

  const handleRecordPayout = async (supplierId) => {
    // patch-admin-pay-panel: a supplier paid in yuan is paid through the panel (bank or Alipay, with the reference or the receipt)
    const owedRow = owed.find((x) => x.supplierId === supplierId);
    if (owedRow && (owedRow.currencyCode || "CNY") === "CNY") { setPaidNote(null); setPayPanel(supplierId); return; }
    setPayingSupplierId(supplierId);
    setErrorMessage(null);
    try {
      await recordPayout(getStoredToken(), supplierId);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setPayingSupplierId(null);
    }
  };

  const totalOwed = owed.reduce((s, o) => s + o.amountOwed, 0);

  return (
    <div>
      <TopBar title="Commission & payouts" subtitle="Recorded manually per supplier, based on each supplier's own payment agreement — no fixed platform-wide schedule" />
      <div style={{ padding: 24 }} data-payouts-body="">
        <ChinaPayouts onSessionExpired={onSessionExpired} onChanged={load} />      {/* patch-china-payouts */}
        {/* patch-financial-redesign: the numbers on top */}
        {(() => {
          const since = Date.now() - 30 * 86400000;
          // patch-owed-usd: every supplier is owed and paid in their OWN currency (CNY, SAR, TRY); the totals are in US dollars at today's rate
          // (the server sends usdPerUnit with each row), with the real split by currency under them. A currency with no rate is left out of the
          // dollar total and named on its own.
          const SYMS = { CNY: "¥", SAR: "SAR ", TRY: "₺", USD: "$" };
          const ownTxt = (n, c) => `${SYMS[c] || `${c} `}${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
          const usdTxt = (n) => `$${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
          const sum = (list, amt) => {
            const by = {}; let usd = 0; const noRate = new Set();
            for (const x of list) {
              const c = x.currencyCode || "CNY"; const a = Number(amt(x) || 0); if (!(a > 0)) continue;
              by[c] = (by[c] || 0) + a;
              if (c === "USD") usd += a; else if (Number(x.usdPerUnit) > 0) usd += a * Number(x.usdPerUnit); else noRate.add(c);
            }
            return { usd, split: Object.entries(by).map(([c, n]) => ownTxt(n, c)).join(" + "), noRate: [...noRate], any: Object.keys(by).length > 0 };
          };
          const recent = history.filter((p) => new Date(p.createdAt).getTime() >= since);
          const owedSum = sum(owed, (o) => (o.payNow !== undefined ? o.payNow : o.amountOwed));
          const notDueSum = sum(owed, (o) => o.notDue && o.notDue.amount);
          const paidSum = sum(recent, (p) => p.amount);
          const notDueCount = owed.reduce((n, o) => n + ((o.notDue && o.notDue.count) || 0), 0);
          const nextDue = owed.map((o) => o.notDue && o.notDue.nextDueAt).filter(Boolean).sort()[0];
          const noBank = loadState === "ready" ? owed.filter((o) => !payoutMethods[o.supplierId]).length : 0;
          const rateLine = Object.entries(owed.concat(history).reduce((m, x) => { if (x.currencyCode && x.currencyCode !== "USD" && Number(x.usdPerUnit) > 0) m[x.currencyCode] = Number(x.usdPerUnit); return m; }, {}))
            .map(([c, r]) => `1 ${c} = $${r.toFixed(4)}`).join(" · ");
          const tile = (label, value, split, sub, tone, money = true) => (
            <div key={label} style={{ background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, border: "none", borderRadius: 14, padding: "14px 16px", boxShadow: "0 6px 16px rgba(7,32,47,0.18)", minWidth: 0 }}>
              <div style={{ ...body, fontSize: 11, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.signal }}>{label}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginTop: 2 }}>
                <span style={{ ...mono, fontSize: 24, fontWeight: 800, color: tone === "gold" ? C.signal : tone === "red" ? "#FF8A7A" : "#fff" }}>{value}</span>
                {money && <span style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.onNavyMuted, border: "1px solid rgba(255,255,255,0.2)", borderRadius: 999, padding: "1px 7px", whiteSpace: "nowrap" }}>USD · today's rate</span>}
              </div>
              {split && <div style={{ ...mono, fontSize: 11.5, color: "#DCE5EC", marginTop: 3, overflowWrap: "anywhere" }}>{split}</div>}
              {sub && <div style={{ ...body, fontSize: 11.5, color: C.onNavyMuted }}>{sub}</div>}
            </div>
          );
          const money = (s0) => (s0.any ? `≈ ${usdTxt(s0.usd)}` : "$0");
          const missing = (s0) => (s0.noRate.length ? ` · ${s0.noRate.join(", ")} has no rate yet, not in the total` : "");
          return (
            <>
              <div data-testid="payout-kpis" style={{ display: "grid", gridTemplateColumns: "1.3fr repeat(3, minmax(0, 1fr))", gap: 12, marginBottom: 8 }}>
                {tile("Currently owed", money(owedSum), owedSum.split, `${owed.length} supplier${owed.length === 1 ? "" : "s"} · each is paid in their own currency${missing(owedSum)}`, "gold")}
                {tile("Not due yet", money(notDueSum), notDueSum.split, notDueCount ? `${notDueCount} order${notDueCount === 1 ? "" : "s"}${nextDue ? `, next due ${new Date(nextDue).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}${missing(notDueSum)}` : "nothing waiting")}
                {tile("Paid in the last 30 days", money(paidSum), paidSum.split, `${recent.length} payout${recent.length === 1 ? "" : "s"}${missing(paidSum)}`)}
                {tile("Without a bank account", noBank, null, noBank ? "they cannot be paid yet" : "every supplier owed has one", noBank ? "red" : null, false)}
              </div>
              <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 16 }}>
                Dollar figures use today's exchange rates{rateLine ? ` (${rateLine})` : ""}. They are for comparing only: each supplier is paid the exact amount in their own currency.
              </div>
            </>
          );
        })()}

        {loadState === "loading" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading…</div></Card>}
        {loadState === "error" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>Couldn't load payouts: {errorMessage}</div></Card>}
        {errorMessage && loadState === "ready" && (
          <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 16 }}>{errorMessage}</div>
        )}

        {loadState === "ready" && (
          <>
            <PayoutChangesWarning owed={owed} onOpenSupplier={(id) => payoutsNav?.onOpenSupplier(id)} />      {/* patch-admin-changes-waiting */}
            <Card
              title="Amount owed"
              style={{ marginBottom: 16 }}
              action={
                owed.length > 0 && (
                  <button
                    onClick={() => exportToExcel({
                      filename: `payouts-owed-${new Date().toISOString().slice(0, 10)}`,
                      sheetName: "Amount Owed",
                      columns: [
                        { header: "Supplier", key: "supplierName", width: 30 },
                        { header: "Currency", key: "currencyCode", width: 10 },
                        { header: "Amount owed", key: "amountOwed", width: 16 },
                        { header: "Amount owed (USD, today's rate)", key: "amountOwedUsd", width: 22 },
                        { header: "Eligible orders", key: "eligibleSubOrderCount", width: 16 },
                        { header: "Payout method", key: "payoutMethod", width: 40 },
                      ],
                      rows: owed.map((o) => {
                        const method = payoutMethods[o.supplierId];
                        return {
                          supplierName: o.supplierName,
                          currencyCode: o.currencyCode || "CNY",
                          amountOwed: o.amountOwed,
                          amountOwedUsd: Number(o.usdPerUnit) > 0 ? Number((o.amountOwed * Number(o.usdPerUnit)).toFixed(2)) : "",
                          eligibleSubOrderCount: o.eligibleSubOrderCount,
                          payoutMethod: method ? `${method.bankName} — ${method.accountNumber} (${method.accountHolderName})` : "None on file",
                        };
                      }),
                    })}
                    style={{ ...body, display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                  >
                    <Download size={14} /> Export
                  </button>
                )
              }
            >
              {owed.length === 0 ? (
                <div style={{ padding: 24, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Nothing is currently owed to any supplier.</div>
              ) : (
                // migration 122: each supplier's payment terms, owed now, to recover, pay this time, not due yet; "Details" lists the orders
                <>
                  {paidNote && <div data-testid="pay-done" style={{ ...body, margin: "0 0 10px", background: C.gaugeBg, color: C.gaugeInk, borderRadius: 10, padding: "9px 12px", fontSize: 12.5, fontWeight: 700 }}>✓ {paidNote}</div>}
                  <OwedSuppliersTable owed={owed} payoutMethods={payoutMethods} payingSupplierId={payingSupplierId} onRecord={handleRecordPayout} onSessionExpired={onSessionExpired} />
                  {payPanel && <PayPanel supplierId={payPanel} onClose={() => setPayPanel(null)} onSessionExpired={onSessionExpired}
                    onPaid={(r) => { setPayPanel(null); setPaidNote(`${r.supplierName}: ¥${Number(r.amount).toFixed(2)} marked as paid by ${r.method === "alipay" ? "Alipay" : "bank transfer"}. The supplier was told.`); load(); }} />}
                </>
              )}
            </Card>

            <Card
              title="Payout history"
              action={
                history.length > 0 && (
                  <button
                    onClick={() => exportToExcel({
                      filename: `payout-history-${new Date().toISOString().slice(0, 10)}`,
                      sheetName: "Payout History",
                      columns: [
                        { header: "Supplier", key: "supplierName", width: 30 },
                        { header: "Currency", key: "currencyCode", width: 10 },
                        { header: "Amount", key: "amount", width: 14 },
                        { header: "Amount (USD, today's rate)", key: "amountUsd", width: 22 },
                        { header: "Orders covered", key: "subOrderCount", width: 16 },
                        { header: "Date", key: "date", width: 16 },
                        { header: "Notes", key: "notes", width: 40 },
                      ],
                      rows: history.map((p) => ({
                        supplierName: p.supplierName,
                        currencyCode: p.currencyCode,
                        amount: p.amount,
                        amountUsd: p.currencyCode === "USD" ? p.amount : Number(p.usdPerUnit) > 0 ? Number((p.amount * Number(p.usdPerUnit)).toFixed(2)) : "",
                        subOrderCount: p.subOrderCount,
                        date: new Date(p.createdAt).toLocaleDateString(),
                        notes: p.notes || "",
                      })),
                    })}
                    style={{ ...body, display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                  >
                    <Download size={14} /> Export
                  </button>
                )
              }
            >
              {history.length === 0 ? (
                <div style={{ padding: 24, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>No payouts recorded yet.</div>
              ) : (
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr>{[["Supplier"], ["Amount", "right"], ["In USD", "right"], ["Orders covered", "right"], ["Date"], ["Notes"]].map(([h, al]) => <th key={h} style={{ ...body, textAlign: al || "left", background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", padding: "9px 12px", whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
                  <tbody>
                    {history.map((p) => (
                      <tr key={p.id}>
                        <Td style={{ fontWeight: 600 }}><span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><span aria-hidden="true" style={{ width: 28, height: 28, borderRadius: 8, background: C.navy, color: C.signal, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10.5, fontWeight: 800 }}>{String(p.supplierName || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("")}</span>{p.supplierName}</span></Td>
                        <Td align="right" style={{ ...mono, fontWeight: 800, whiteSpace: "nowrap" }}>{({ CNY: "¥", SAR: "SAR ", TRY: "₺", USD: "$" })[p.currencyCode] || `${p.currencyCode} `}{p.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Td>
                        <Td align="right" style={{ ...mono, color: C.muted, whiteSpace: "nowrap" }}>{p.currencyCode === "USD" ? `$${p.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : Number(p.usdPerUnit) > 0 ? `≈ $${(p.amount * Number(p.usdPerUnit)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "no rate"}</Td>
                        <Td align="right" style={{ color: C.muted }}>{p.subOrderCount}</Td>
                        <Td style={{ color: C.muted }}>{new Date(p.createdAt).toLocaleDateString()}</Td>
                        <Td style={{ color: C.muted }}>{p.notes || "—"}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

function TicketsPage({ onOpenTicket, onSessionExpired }) {
  const [tickets, setTickets] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const priorityColor = { high: C.red, medium: C.amber, low: C.muted };
  const [filter, setFilter] = useState("all");          // the status buttons: all | open | in_progress | resolved
  const [query, setQuery] = useState("");      // patch-support-navy: search by ticket, subject, buyer or order

  useEffect(() => {
    fetchTickets(getStoredToken())
      .then((data) => { setTickets(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  }, [onSessionExpired]);
  useAutoRefresh(() => fetchTickets(getStoredToken()).then(setIfChanged(setTickets)), { enabled: loadState === "ready" });

  const openCount = tickets.filter(t => t.status !== "resolved").length;
  // The status buttons above the table: each shows how many tickets it holds (the page refreshes itself, so the numbers follow), and the table and Export show only that status.
  const TICKET_FILTERS = [
    { id: "all", label: "All", tone: "ink" },
    { id: "open", label: "Open", tone: "red" },
    { id: "in_progress", label: "In progress", tone: "blue" },
    { id: "resolved", label: "Resolved", tone: "green" },
  ];
  const countOf = (id) => (id === "all" ? tickets.length : tickets.filter((t) => t.status === id).length);
  const tq = query.trim().toLowerCase();
  const shown = (filter === "all" ? tickets : filter === "high" ? tickets.filter((t) => t.status !== "resolved" && t.priority === "high") : tickets.filter((t) => t.status === filter))
    .filter((t) => !tq || [t.id, t.subject, t.buyerId, t.guestEmail, t.orderId].some((v) => String(v || "").toLowerCase().includes(tq)));      // patch-support-navy
  // patch-support-navy (mockup): navy number cards and a navy filter bar, like Returns
  const highOpen = tickets.filter((t) => t.status !== "resolved" && t.priority === "high").length;
  const ticketKpis = [
    { id: "open", label: "Open", value: countOf("open"), note: "waiting for you", hot: countOf("open") > 0 },
    { id: "in_progress", label: "In progress", value: countOf("in_progress"), note: "being handled", hot: false },
    { id: "high", label: "High priority", value: highOpen, note: "not resolved yet", hot: highOpen > 0 },
    { id: "resolved", label: "Resolved", value: countOf("resolved"), note: "closed tickets", hot: false },
  ];
  const th = (label, align = "left") => <th style={{ ...body, background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", textAlign: align, padding: "9px 12px", whiteSpace: "nowrap" }}>{label}</th>;
  const filterLabel = (TICKET_FILTERS.find((f) => f.id === filter) || { label: "High priority" }).label;

  return (
    <div>
      <TopBar title="Support tickets" subtitle={loadState === "ready" ? `${openCount} open · buyer ↔ platform only` : "Loading…"} />
      {loadState === "ready" && (
        <div data-testid="ticket-kpis" style={{ padding: "12px 20px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>      {/* patch-support-navy */}
          {ticketKpis.map((k) => (
            <button key={k.id} type="button" aria-pressed={filter === k.id && k.id !== "all"} onClick={() => setFilter(k.id)} data-testid={`ticket-kpi-${k.id}`}
              style={{ ...body, textAlign: "left", minWidth: 0, cursor: "pointer", border: "none", borderRadius: 12, padding: "9px 12px", color: "#fff",
                background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, boxShadow: filter === k.id && k.id !== "all" ? `0 0 0 2px ${C.signal}, 0 6px 16px rgba(7,32,47,.25)` : "0 6px 16px rgba(7,32,47,.18)" }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{k.label}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 2, minWidth: 0 }}>
                <span style={{ ...mono, fontSize: 20, fontWeight: 700, color: k.hot ? "#FF8A7A" : "#fff" }}>{k.value}</span>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: C.onNavyMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{k.note}</span>
              </div>
            </button>
          ))}
        </div>
      )}
      <div style={{ margin: "10px 20px 0", padding: "8px 10px", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>      {/* patch-support-navy */}
        <div role="group" aria-label="Filter tickets by status" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {TICKET_FILTERS.map(({ id, label }) => {
            const active = filter === id;
            return (
              <button key={id} type="button" aria-pressed={active} onClick={() => setFilter(id)}
                style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 10px", borderRadius: 8, border: "none", cursor: "pointer", whiteSpace: "nowrap",
                  background: active ? C.signal : "transparent", color: active ? C.onSignal : "#C9D6E0", fontSize: 12.5, fontWeight: 700 }}>
                {label}
                <span aria-hidden="true" data-testid={`ticket-count-${id}`} style={{ ...mono, fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "1px 7px", background: id === "open" && countOf("open") > 0 && !active ? C.red : active ? C.navy : "rgba(255,255,255,0.12)", color: id === "open" && countOf("open") > 0 && !active ? "#fff" : active ? C.signal : "#fff" }}>{loadState === "ready" ? countOf(id) : "…"}</span>
              </button>
            );
          })}
        </div>
        <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="🔎 Search ticket, subject, buyer, order…" aria-label="Search tickets"
            style={{ ...body, height: 32, width: 260, maxWidth: "100%", boxSizing: "border-box", padding: "0 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.22)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 12.5, outline: "none" }} />
        {/* Real export (new) -- same reusable exportToExcel() util
            already used for Orders/Suppliers/Payouts/Returns/Audit Log,
            just never added here. */}
        <button
          disabled={shown.length === 0}
          onClick={() => exportToExcel({
            filename: `support-tickets-${filter === "all" ? "" : `${filter.replace("_", "-")}-`}${new Date().toISOString().slice(0, 10)}`,
            sheetName: "Support Tickets",
            columns: [
              { header: "Ticket", key: "id", width: 14 },
              { header: "Subject", key: "subject", width: 30 },
              { header: "Buyer", key: "buyer", width: 30 },
              { header: "Order", key: "orderId", width: 16 },
              { header: "Priority", key: "priority", width: 12 },
              { header: "Status", key: "status", width: 16 },
              { header: "Updated", key: "updatedAt", width: 16 },
            ],
            rows: shown.map((t) => ({
              id: t.id, subject: t.subject, buyer: t.buyerId || t.guestEmail || "—",
              orderId: t.orderId || "—", priority: t.priority, status: t.status,
              updatedAt: new Date(t.updatedAt).toLocaleDateString(),
            })),
          })}
          style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 32, padding: "0 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.1)", color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: shown.length === 0 ? "default" : "pointer", opacity: shown.length === 0 ? 0.5 : 1 }}
        >
          <Download size={13} /> Export
        </button>
        </span>
      </div>
      <div style={{ padding: "14px 20px 24px" }}>
        {loadState === "loading" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading tickets…</div></Card>}
        {loadState === "error" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>Couldn't load tickets: {errorMessage}</div></Card>}
        {loadState === "ready" && (
          <Card>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>{th("Ticket")}{th("Subject")}{th("Buyer")}{th("Order")}{th("Priority")}{th("Status")}{th("Updated")}</tr></thead>
              <tbody>
                {shown.length === 0 && (
                  <tr><td colSpan={7} style={{ ...body, textAlign: "center", color: C.muted, fontSize: 13, padding: 32 }}>{tq ? "No ticket matches your search." : tickets.length === 0 || filter === "all" ? "No support tickets." : `No ${filterLabel.toLowerCase()} tickets.`}</td></tr>
                )}
                {shown.map(t => (
                  <tr key={t.id} onClick={() => onOpenTicket(t.id)} style={{ cursor: "pointer", boxShadow: t.status === "open" ? `inset 3px 0 0 ${C.red}` : t.status === "in_progress" ? `inset 3px 0 0 ${C.torque}` : "none" }}>      {/* patch-support-navy: a colour edge by status */}
                    <Td><PlateChip small>{t.id}</PlateChip></Td>
                    <Td style={{ fontWeight: 600 }}>{t.subject}</Td>
                    <Td>{t.buyerId || t.guestEmail || "—"}</Td>
                    <Td style={{ color: C.muted }}>{t.orderId || "—"}</Td>
                    <Td><span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 800, textTransform: "capitalize", color: priorityColor[t.priority] || C.muted, background: t.priority === "high" ? C.redBg : t.priority === "medium" ? C.amberBg : "#EEEFF1", borderRadius: 999, padding: "3px 10px" }}><div style={{ width: 7, height: 7, borderRadius: "50%", background: priorityColor[t.priority] }} />{t.priority}</span></Td>
                    <Td>
                      {t.status === "open" && <Badge label="Open" color={C.red} bg={C.redBg} />}
                      {t.status === "in_progress" && <Badge label="In progress" color={C.torque} bg={C.torqueBg} />}
                      {t.status === "resolved" && <Badge label="Resolved" color={C.gauge} bg={C.gaugeBg} />}
                    </Td>
                    <Td style={{ color: C.muted }}>{new Date(t.updatedAt).toLocaleString()}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </div>
  );
}

function TicketDetailPage({ ticketId, onBack, onSessionExpired }) {
  const [ticket, setTicket] = useState(null);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [isSending, setIsSending] = useState(false);

  const load = () => {
    fetchTicketById(getStoredToken(), ticketId)
      .then((data) => { setTicket(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, [ticketId]); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => fetchTicketById(getStoredToken(), ticketId).then(setIfChanged(setTicket)), { enabled: loadState === "ready" });

  const handleReply = async () => {
    if (!replyText.trim()) return;
    setIsSending(true);
    try {
      await replyToTicket(getStoredToken(), ticketId, replyText.trim());
      setReplyText("");
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSending(false);
    }
  };

  const [confirmingResolve, setConfirmingResolve] = useState(false);
  const TICKET_STEPS = ["open", "in_progress", "resolved"];
  const TICKET_RANK = { open: 0, in_progress: 1, resolved: 2 };      // a status only moves forward: open, then in progress, then resolved

  const handleStatusChange = async (status) => {
    try {
      await updateTicketStatus(getStoredToken(), ticketId, status);
      load();
      setConfirmingResolve(false);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  if (loadState === "loading") {
    return (
      <div>
        <div data-leap-header="" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "24px 32px", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)` }}>
          <button onClick={onBack} aria-label="Back" title="Back" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color="#fff" /></button>
          <div style={{ ...disp, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: "#fff" }}>Ticket</div>
        </div>
        <div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading ticket…</div>
      </div>
    );
  }
  if (loadState === "error") {
    return (
      <div>
        <div data-leap-header="" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "24px 32px", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)` }}>
          <button onClick={onBack} aria-label="Back" title="Back" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color="#fff" /></button>
          <div style={{ ...disp, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: "#fff" }}>Ticket</div>
        </div>
        <div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>Couldn't load this ticket: {errorMessage}</div>
      </div>
    );
  }

  // patch-support-redesign: a navy band (subject, ticket number, status, buyer, order); the conversation grouped by day with who wrote and when,
  // the reply bar under it; beside it the buyer and order card and the status as a step bar.
  const statusMeta = { open: ["Open", C.red, C.redBg], in_progress: ["In progress", C.torque, C.torqueBg], resolved: ["Resolved", C.gauge, C.gaugeBg] }[ticket.status] || [ticket.status, C.muted, "#EEEFF1"];
  const who = ticket.buyerId || ticket.guestEmail || "Buyer";
  const dayText = (d) => { const now = new Date(); const y = new Date(now); y.setDate(now.getDate() - 1); return d.toDateString() === now.toDateString() ? "Today" : d.toDateString() === y.toDateString() ? "Yesterday" : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }); };
  let lastDay = null;
  const first = ticket.messages[0]; const lastMsg = ticket.messages[ticket.messages.length - 1];
  return (
    <div>
      <div data-leap-header="" style={{ padding: "22px 32px 24px", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <button onClick={onBack} aria-label="Back" title="Back" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color="#fff" /></button>
          <span style={{ width: 46, height: 46, borderRadius: 12, background: C.signal, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><LifeBuoy size={22} color={C.onSignal} /></span>
          <div style={{ minWidth: 0, flex: "1 1 320px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div style={{ ...disp, fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em", color: "#fff" }}>{ticket.subject}</div>
              <PlateChip>{ticket.id}</PlateChip>
              <Badge label={statusMeta[0]} color={statusMeta[1]} bg={statusMeta[2]} />
            </div>
            <div style={{ ...body, fontSize: 12.5, color: C.onNavyMuted, marginTop: 6 }}>
              {ticket.messages.length} {ticket.messages.length === 1 ? "message" : "messages"}{first ? ` · opened ${new Date(first.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}{lastMsg ? ` · last ${new Date(lastMsg.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
            </div>
          </div>
        </div>
      </div>
      <div style={{ padding: 24, display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(280px, 1fr)", gap: 18, alignItems: "start" }}>
        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.05)", overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }}>      {/* patch-support-navy */}
            <span style={{ width: 4, height: 18, borderRadius: 2, background: C.signal }} />
            <span style={{ ...disp, fontSize: 15, fontWeight: 800, color: "#fff" }}>Conversation</span>
            <span style={{ ...body, marginLeft: "auto", fontSize: 11.5, color: C.onNavyMuted }}>Leap in gold · the buyer in green</span>
          </div>
          <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10, background: C.canvas, minHeight: 220 }}>
            {ticket.messages.map((m, i) => {
              const at = new Date(m.createdAt); const day = at.toDateString(); const showDay = day !== lastDay; lastDay = day;
              const mine = m.senderRole === "admin";
              return (
                <React.Fragment key={i}>
                  {showDay && (
                    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "4px 0" }}>
                      <span style={{ flex: 1, height: 1, background: C.line }} />
                      <span style={{ ...body, fontSize: 11, fontWeight: 800, color: C.muted, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 999, padding: "2px 10px" }}>{dayText(at)}</span>
                      <span style={{ flex: 1, height: 1, background: C.line }} />
                    </div>
                  )}
                  <div style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "75%", display: "flex", flexDirection: "column", alignItems: mine ? "flex-end" : "flex-start" }}>
                    <div style={{
                      ...body, fontSize: 13.5, lineHeight: 1.5, padding: "10px 14px", borderRadius: mine ? "14px 14px 4px 14px" : "14px 14px 14px 4px", whiteSpace: "pre-wrap",
                      background: msgColor(m.senderRole).bg,
                      color: msgColor(m.senderRole).fg, boxShadow: "0 1px 2px rgba(11,49,70,0.08)",
                    }}>{m.message}</div>
                    <div style={{ ...body, fontSize: 10.5, fontWeight: 700, color: C.muted, marginTop: 3, textAlign: mine ? "right" : "left" }}>
                      {mine ? "Platform" : "Buyer"} · {at.toLocaleString()}
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
          <div style={{ padding: "12px 16px", borderTop: `1px solid ${C.line}`, background: "#fff" }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", background: C.surfaceHigh, border: `1px solid ${C.line}`, borderRadius: 12, padding: "5px 5px 5px 14px" }}>
              <input
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleReply()}
                placeholder="Reply to the buyer…"
                data-leap-plain=""
                style={{ ...body, flex: 1, border: "none", background: "transparent", outline: "none", padding: "8px 0", fontSize: 13.5, color: C.ink }}
              />
              <button
                disabled={isSending}
                onClick={handleReply}
                style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 38, padding: "0 18px", borderRadius: 9, border: "none", background: C.signal, color: C.onSignal, fontSize: 13, fontWeight: 800, cursor: isSending ? "default" : "pointer", opacity: isSending ? 0.6 : 1 }}
              >Send</button>
            </div>
            {errorMessage && <div role="alert" style={{ ...body, fontSize: 12, color: C.redInk, marginTop: 6 }}>{errorMessage}</div>}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, color: "#fff", borderRadius: 14, boxShadow: "0 8px 24px rgba(7,32,47,0.22)", padding: 16 }}>      {/* patch-support-navy */}
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span aria-hidden="true" style={{ width: 42, height: 42, borderRadius: 12, background: msgColor("buyer").bg, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", ...body, fontWeight: 800, fontSize: 15, flexShrink: 0 }}>{String(who).charAt(0).toUpperCase()}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>Buyer</div>
                <div style={{ ...body, fontSize: 13.5, fontWeight: 700, color: "#fff", wordBreak: "break-all" }}>{ticket.buyerId || ticket.guestEmail}</div>
                {!ticket.buyerId && ticket.guestEmail && <div style={{ ...body, fontSize: 11.5, color: C.onNavyMuted }}>guest (not logged in)</div>}
              </div>
            </div>
            {ticket.orderId && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.14)" }}>
                <span style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>Related order</span>
                <PlateChip small>{ticket.orderId}</PlateChip>
              </div>
            )}
          </div>
          <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.05)", overflow: "hidden" }}>
            <div style={{ ...disp, fontSize: 15, fontWeight: 800, color: "#fff", padding: "12px 16px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, display: "flex", alignItems: "center", gap: 10 }}><span style={{ width: 4, height: 18, borderRadius: 2, background: C.signal }} />Status</div>
            <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
              {TICKET_STEPS.map((s, i) => {
                const current = ticket.status === s;
                const behind = TICKET_RANK[s] < TICKET_RANK[ticket.status];
                const canPress = TICKET_RANK[s] > TICKET_RANK[ticket.status];
                return (
                  <button
                    key={s}
                    data-testid={`ticket-status-${s}`}
                    disabled={!canPress}
                    aria-current={current ? "step" : undefined}
                    title={behind ? "A ticket's status only moves forward and can't be undone" : undefined}
                    onClick={() => (s === "resolved" ? setConfirmingResolve(true) : handleStatusChange(s))}
                    style={{
                      ...body, display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 10, fontSize: 13, fontWeight: 700, textAlign: "left", cursor: canPress ? "pointer" : "not-allowed",
                      border: current ? `2px solid ${C.signal}` : behind ? `1px dashed ${C.line}` : `1px solid ${C.line}`,
                      background: current ? C.goldTint : behind ? "#F1F3F5" : "#fff",
                      color: behind ? C.muted : C.ink, opacity: behind ? 0.75 : 1,
                    }}
                  >
                    <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11.5, fontWeight: 900, background: behind ? C.navy : current ? C.signal : C.canvas, color: behind ? "#fff" : current ? C.onSignal : C.muted }}>{behind ? "✓" : i + 1}</span>
                    {s === "open" ? "Open" : s === "in_progress" ? "In progress" : "Resolved"}
                    {canPress && <span style={{ marginLeft: "auto", fontSize: 11.5, fontWeight: 800, color: C.torque }}>Move here →</span>}
                  </button>
                );
              })}
              {confirmingResolve && (
                <div data-testid="ticket-resolve-confirm" role="alertdialog" style={{ ...body, border: `1px solid #EBC2BD`, borderRadius: 10, padding: 10, background: C.redBg }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>Resolved can't be undone.</div>
                  <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>Mark this ticket as resolved?</div>
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button data-testid="ticket-resolve-yes" onClick={() => handleStatusChange("resolved")} style={{ ...body, padding: "7px 12px", borderRadius: 8, border: "none", background: C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Yes, resolve</button>
                    <button data-testid="ticket-resolve-no" onClick={() => setConfirmingResolve(false)} style={{ ...body, padding: "7px 12px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Cancel</button>
                  </div>
                </div>
              )}
            </div>
            <div style={{ ...body, fontSize: 11.5, color: C.muted, padding: "0 12px 12px" }}>Status only moves forward and can't be undone.</div>
          </div>
        </div>
      </div>
    </div>
  );
}

const RETURN_STATUS_META = {
  awaiting: { label: "Awaiting reply", color: C.amber, bg: C.amberBg },
  in_progress: { label: "In progress", color: C.torque, bg: C.torqueBg },
  approved: { label: "Approved", color: C.gauge, bg: C.gaugeBg },
  rejected: { label: "Rejected", color: C.red, bg: C.redBg },
  completed: { label: "Completed", color: C.gauge, bg: C.gaugeBg },
  cancelled: { label: "Cancelled by the buyer", color: C.muted, bg: "#EEEFF1" },      // patch-return-limits
};
function getReturnStatusMeta(status) {
  return RETURN_STATUS_META[status] || { label: status || "Unknown", color: C.muted, bg: "#EEEFF1" };
}

// Returns (patch-returns-flow, migration 146): the list with what needs the admin, and the case page where the admin approves with the refund
// and says where the part goes; then the part is received (back to stock) and the money goes back.
// Who wrote a message, by colour, everywhere (patch-message-colors): Leap golden yellow, supplier navy blue, hub red, buyer green.
const MSG_COLORS = {
  admin: { bg: "#F9B317", fg: "#0B3146", sub: "rgba(11,49,70,0.72)" },
  supplier: { bg: "#0B3146", fg: "#FFFFFF", sub: "rgba(255,255,255,0.78)" },
  hub: { bg: "#C0362C", fg: "#FFFFFF", sub: "rgba(255,255,255,0.8)" },
  buyer: { bg: "#1E9D6B", fg: "#FFFFFF", sub: "rgba(255,255,255,0.8)" },
  other: { bg: "#F5F6F8", fg: "#14171C", sub: "#636B78" },
};
const msgColor = (role) => MSG_COLORS[role] || MSG_COLORS.other;
const RETURN_REASON_LABELS = { wrong_part: "Wrong part", damaged: "Arrived damaged", doesnt_fit: "Doesn't fit the car", not_as_described: "Not as described", other: "Other" };
const RETURN_REFUND_META = {
  waiting_part: { label: "Refund when the part arrives", color: C.amber, bg: C.amberBg },
  pending: { label: "To refund", color: C.red, bg: C.redBg },
  failed: { label: "Refund failed", color: C.red, bg: C.redBg },
  auto_done: { label: "Refunded", color: C.gauge, bg: C.gaugeBg },
  manual_done: { label: "Refunded by hand", color: C.gauge, bg: C.gaugeBg },
};
const returnReasonText = (c) => (c.reasonCode && c.reasonCode !== "other" ? RETURN_REASON_LABELS[c.reasonCode] : c.reason);
const returnMoney = (n) => `$${Number(n || 0).toFixed(2)}`;
const returnWaitingPart = (c) => c.status === "approved" && c.sendBack === true && !c.receivedAt;
const returnRefundOpen = (c) => ["pending", "failed"].includes(c.refundStatus) && !c.refundedAt;
const RETURN_FILTERS = {
  needs: (c) => ["awaiting", "in_progress"].includes(c.status) || returnRefundOpen(c) || c.unreadSupplier > 0 || c.unreadBuyer > 0 || c.unreadHub > 0,
  part: returnWaitingPart,
  done: (c) => ["completed", "rejected", "cancelled"].includes(c.status),      // patch-return-limits
  all: () => true,
};

function ReturnsPage({ onOpenCase, onSessionExpired }) {
  const [cases, setCases] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [filter, setFilter] = useState("needs");
  const [query, setQuery] = useState("");      // patch-returns-navy: search by case, order, buyer, supplier or part

  useEffect(() => {
    fetchReturnCases(getStoredToken())
      .then((data) => { setCases(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  }, [onSessionExpired]);
  useAutoRefresh(() => fetchReturnCases(getStoredToken()).then(setIfChanged(setCases)), { enabled: loadState === "ready" });

  // patch-returns-navy (mockup A): two more lists, opened from the number cards
  const FILTERS = { ...RETURN_FILTERS, awaiting: (c) => c.status === "awaiting", refund: returnRefundOpen };
  const overdue = cases.filter((c) => c.overdue);
  const q = query.trim().toLowerCase();
  const found = (c) => !q || [c.id, c.orderId, c.buyerEmail, c.guestEmail, c.supplierName, c.items].some((v) => String(v || "").toLowerCase().includes(q));
  // patch-return-limits: the Rules tab has no list
  const shown = cases.filter(FILTERS[filter] || (() => false)).filter(found).sort((a, b) => Number(Boolean(b.overdue)) - Number(Boolean(a.overdue)));
  const count = (k) => cases.filter(FILTERS[k]).length;
  const refundOpen = cases.filter(returnRefundOpen);
  const refundSum = refundOpen.reduce((s, c) => s + Number(c.refundAmount || 0), 0);
  const now = new Date();
  const doneMonth = cases.filter((c) => FILTERS.done(c) && c.updatedAt && new Date(c.updatedAt).getMonth() === now.getMonth() && new Date(c.updatedAt).getFullYear() === now.getFullYear()).length;
  const ago = (t) => {
    const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000));
    return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
  };
  const kpis = [
    { id: "needs", label: "Needs you", value: count("needs"), note: overdue.length ? `${overdue.length} waited 48h+` : "nothing overdue", hot: overdue.length > 0 },
    { id: "awaiting", label: "Awaiting reply", value: count("awaiting"), note: "new, not answered yet", hot: false },
    { id: "part", label: "Part coming back", value: count("part"), note: "on its way back", hot: false },
    { id: "refund", label: "Refunds to send", value: refundOpen.length, note: refundOpen.length ? `${returnMoney(refundSum)} in total` : "all sent", hot: refundOpen.length > 0 },
    { id: "done", label: "Done this month", value: doneMonth, note: "completed or rejected", hot: false },
  ];
  const tabs = [["needs", "Needs you"], ["part", "Waiting for the part"], ["done", "Done"], ["all", "All"], ["rules", "⚙ Rules"]];      // patch-return-limits
  const th = (label, align = "left") => <th style={{ ...body, background: C.navy, color: "#C9D6E0", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", textAlign: align, padding: "8px 12px", whiteSpace: "nowrap" }}>{label}</th>;
  const tag = (text, fg, bg, title) => <span title={title} style={{ ...body, fontSize: 10.5, fontWeight: 800, color: fg, background: bg, borderRadius: 999, padding: "2px 7px", whiteSpace: "nowrap" }}>{text}</span>;
  const ell = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };

  return (
    <div>
      <TopBar title="Returns & disputes" subtitle={loadState === "ready" ? `${cases.length} cases · ${count("needs")} need you` : "Loading…"} />
      {loadState === "ready" && (
        <div data-testid="returns-kpis" style={{ padding: "12px 20px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
          {kpis.map((k) => (
            <button key={k.id} type="button" aria-pressed={filter === k.id} onClick={() => setFilter(k.id)} data-testid={`returns-kpi-${k.id}`}
              style={{ ...body, textAlign: "left", minWidth: 0, cursor: "pointer", border: "none", borderRadius: 12, padding: "9px 12px", color: "#fff",
                background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, boxShadow: filter === k.id ? `0 0 0 2px ${C.signal}, 0 6px 16px rgba(7,32,47,.25)` : "0 6px 16px rgba(7,32,47,.18)" }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal, ...ell }}>{k.label}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 2, minWidth: 0 }}>
                <span style={{ ...mono, fontSize: 20, fontWeight: 700, color: k.hot ? "#FF8A7A" : "#fff" }}>{k.value}</span>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: C.onNavyMuted, ...ell }}>{k.note}</span>
              </div>
            </button>
          ))}
        </div>
      )}
      <div style={{ margin: "10px 20px 0", padding: "8px 10px", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div role="group" aria-label="Filter returns" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {tabs.map(([id, label]) => {
            const active = filter === id; const n = id === "rules" ? null : count(id); const red = id === "needs" && overdue.length > 0;
            return (
              <button key={id} type="button" aria-pressed={active} onClick={() => setFilter(id)}
                style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 10px", borderRadius: 8, border: "none", cursor: "pointer", whiteSpace: "nowrap",
                  background: active ? C.signal : "transparent", color: active ? C.onSignal : "#C9D6E0", fontSize: 12.5, fontWeight: 700 }}>
                {label}
                {n !== null && <span aria-hidden="true" style={{ ...mono, fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "1px 7px", background: red ? C.red : active ? C.navy : "rgba(255,255,255,0.12)", color: red ? "#fff" : active ? C.signal : "#fff" }}>{n}</span>}{/* // patch-return-limits */}
              </button>
            );
          })}
        </div>
        {filter !== "rules" && <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}>{/* // patch-return-limits: no search or Export on the Rules tab */}
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="🔎 Search case, order, buyer…" aria-label="Search returns"
            style={{ ...body, height: 32, width: 270, maxWidth: "100%", boxSizing: "border-box", padding: "0 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.22)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 12.5, outline: "none" }} />
          <button
            disabled={cases.length === 0}
            onClick={() => exportToExcel({
              filename: `returns-${new Date().toISOString().slice(0, 10)}`,
              sheetName: "Returns",
              columns: [
                { header: "Case", key: "id", width: 14 },
                { header: "Order", key: "orderId", width: 16 },
                { header: "Buyer", key: "buyer", width: 30 },
                { header: "Supplier", key: "supplier", width: 24 },
                { header: "Parts", key: "items", width: 34 },
                { header: "Reason", key: "reason", width: 30 },
                { header: "Status", key: "status", width: 16 },
                { header: "Refund", key: "refund", width: 22 },
                { header: "Updated", key: "updatedAt", width: 16 },
              ],
              rows: cases.map((c) => ({
                id: c.id, orderId: c.orderId, buyer: c.buyerEmail || c.guestEmail || "—", supplier: c.supplierName || "", items: c.items || "",
                reason: returnReasonText(c), status: getReturnStatusMeta(c.status).label,
                refund: c.refundAmount ? `${returnMoney(c.refundAmount)} · ${(RETURN_REFUND_META[c.refundStatus] || { label: "" }).label}` : "",
                updatedAt: new Date(c.updatedAt).toLocaleDateString(),
              })),
            })}
            style={{ ...toolbarButtonStyle(cases.length === 0), height: 32, flexShrink: 0, background: "rgba(255,255,255,0.1)", color: "#fff", border: "1px solid rgba(255,255,255,0.25)" }}
          >
            <Download size={13} /> Export
          </button>
        </span>}{/* // patch-return-limits */}
      </div>
      <div style={{ padding: "12px 20px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
        {loadState === "loading" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading return cases…</div></Card>}
        {loadState === "error" && <Card><div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>Couldn't load return cases: {errorMessage}</div></Card>}
        {loadState === "ready" && filter === "rules" && <ReturnRulesCard onSessionExpired={onSessionExpired} />}{/* // patch-return-limits */}
        {loadState === "ready" && filter !== "rules" && (
          <Card style={{ minWidth: 0, overflow: "hidden" }}>
            <table data-testid="returns-table" style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
              <colgroup><col style={{ width: 150 }} /><col style={{ width: "26%" }} /><col style={{ width: "22%" }} /><col style={{ width: "14%" }} /><col style={{ width: "13%" }} /><col style={{ width: 86 }} /><col /></colgroup>
              <thead><tr>{th("Case")}{th("Part · supplier → buyer")}{th("Reason")}{th("Status")}{th("Refund")}{th("Updated")}{th("")}</tr></thead>
              <tbody>
                {shown.length === 0 && (
                  <tr><td colSpan={7} style={{ ...body, textAlign: "center", color: C.muted, fontSize: 13, padding: 32 }}>{q ? "No case matches your search." : filter === "needs" ? "Nothing waits for you." : "No return cases here."}</td></tr>
                )}
                {shown.map((c) => {
                  const meta = getReturnStatusMeta(c.status);
                  const refund = RETURN_REFUND_META[c.refundStatus];
                  const who = [c.unreadHub ? "hub" : "", c.unreadSupplier ? "supplier" : "", c.unreadBuyer ? "buyer" : ""].filter(Boolean);
                  return (
                    <tr key={c.id} onClick={() => onOpenCase(c.id)} style={{ cursor: "pointer", background: c.overdue ? "#FFF6F4" : undefined }}>
                      <Td>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <PlateChip small>{c.id}</PlateChip>
                          {c.overdue && tag("48h+", "#fff", C.red, "Waiting more than 48 hours")}
                        </span>
                        <div style={{ ...body, fontSize: 11, color: C.muted, marginTop: 3, ...ell }}>order {c.orderId}</div>
                      </Td>
                      <Td style={{ minWidth: 0 }}>
                        <div style={{ ...body, fontSize: 12.5, fontWeight: 700, ...ell }}>{c.items || "—"}</div>
                        <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 2, ...ell }}>{c.supplierName || "—"} → {c.buyerEmail || c.guestEmail || "—"}</div>
                      </Td>
                      <Td style={{ minWidth: 0 }}>
                        <div style={{ ...body, fontSize: 12.5, ...ell }}>{returnReasonText(c) || "—"}</div>
                        {(who.length > 0 || c.source === "hub" || (c.needsCheck && ["awaiting", "in_progress"].includes(c.status))) && (
                          <div style={{ display: "flex", gap: 4, marginTop: 3, overflow: "hidden" }}>
                            {who.length > 0 && tag(`New message${who.length > 1 ? "s" : ""} · ${who.join(" + ")}`, C.onSignal, C.signal, `${(c.unreadHub || 0) + (c.unreadSupplier || 0) + (c.unreadBuyer || 0)} new`)}
                            {c.source === "hub" && tag("From the hub", C.torqueInk, C.torqueBg, "The hub found this problem at inspection")}
                            {c.needsCheck && ["awaiting", "in_progress"].includes(c.status) && tag("Check the buyer first", C.onSignal, C.amberBg, "This buyer is over the return limit: Leap checks first")}{/* // patch-return-limits */}
                          </div>
                        )}
                      </Td>
                      <Td style={{ overflow: "hidden" }}>
                        <Badge label={meta.label} color={meta.color} bg={meta.bg} />
                        {returnWaitingPart(c) && <div style={{ ...body, fontSize: 11.5, color: C.amberInk, marginTop: 3, ...ell }}>Part on its way back</div>}
                        {c.supplierAnswer && ["awaiting", "in_progress"].includes(c.status) && <div style={{ ...body, fontSize: 11.5, fontWeight: 700, color: c.supplierAnswer === "accept" ? C.gaugeInk : C.redInk, marginTop: 3, ...ell }}>{c.supplierAnswer === "accept" ? "Supplier accepts" : "Supplier does not accept"}</div>}
                      </Td>
                      <Td style={{ overflow: "hidden" }}>{c.refundAmount > 0 && refund ? <><div style={{ ...mono, fontSize: 12.5, fontWeight: 700 }}>{returnMoney(c.refundAmount)}</div><div style={{ marginTop: 2, ...ell }}><Badge label={refund.label} color={refund.color} bg={refund.bg} /></div></> : <span style={{ color: C.muted }}>—</span>}</Td>
                      <Td style={{ color: C.muted, whiteSpace: "nowrap", fontSize: 12 }}><span title={new Date(c.updatedAt).toLocaleString()}>{ago(c.updatedAt)}</span></Td>
                      <Td align="right" style={{ padding: "8px 10px 8px 0" }}><ChevronRight size={15} color={C.muted} /></Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </div>
  );
}

function ReturnCaseDetailPage({ caseId, onBack, onSessionExpired }) {
  const [returnCase, setReturnCase] = useState(null);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [buyerReply, setBuyerReply] = useState("");
  const [supplierReply, setSupplierReply] = useState("");
  const [hubReply, setHubReply] = useState("");      // the conversation with the hub (migration 149)
  const [askNote, setAskNote] = useState("");        // ask the supplier again after a refusal (migration 150)
  const [isSending, setIsSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hubs, setHubs] = useState([]);
  const [approveOpen, setApproveOpen] = useState(false);
  const [form, setForm] = useState({ amount: "", sendBack: true, hubId: "", refundWhen: "on_receipt", note: "", costBearer: "supplier", overruleReason: "" });
  const [reference, setReference] = useState("");

  const load = () => {
    fetchReturnCaseById(getStoredToken(), caseId)
      .then((data) => { setReturnCase(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, [caseId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { fetchHubLocations().then(setHubs).catch(() => {}); }, []);
  useAutoRefresh(() => fetchReturnCaseById(getStoredToken(), caseId).then(setIfChanged(setReturnCase)), { enabled: loadState === "ready" && !approveOpen });

  const run = async (fn, done) => {
    setBusy(true); setActionError(null); setNotice(null);
    try { await fn(); if (done) setNotice(done); load(); return true; }
    catch (err) { if (err instanceof SessionExpiredError) { onSessionExpired(); return false; } setActionError(err.message); load(); return false; }
    finally { setBusy(false); }
  };

  const sendBuyerReply = async () => {
    if (!buyerReply.trim()) return;
    setIsSending(true);
    try { await replyToReturnCaseBuyer(getStoredToken(), caseId, buyerReply.trim()); setBuyerReply(""); load(); }
    catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setActionError(err.message); }
    finally { setIsSending(false); }
  };
  const sendHubReply = async () => {
    if (!hubReply.trim()) return;
    setIsSending(true);
    try { await replyToReturnCaseHub(getStoredToken(), caseId, hubReply.trim()); setHubReply(""); load(); }
    catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setActionError(err.message); }
    finally { setIsSending(false); }
  };
  const sendSupplierReply = async () => {
    if (!supplierReply.trim()) return;
    setIsSending(true);
    try { await replyToReturnCaseSupplier(getStoredToken(), caseId, supplierReply.trim()); setSupplierReply(""); load(); }
    catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setActionError(err.message); }
    finally { setIsSending(false); }
  };

  const header = (extra) => (
    <div data-leap-header="" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "24px 32px", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)` }}>
      <button onClick={onBack} aria-label="Back" title="Back" style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={18} color="#fff" /></button>
      {extra || <div style={{ ...disp, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: "#fff" }}>Return case</div>}
    </div>
  );
  if (loadState === "loading") return <div>{header()}<div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.muted }}>Loading…</div></div>;
  if (loadState === "error") return <div>{header()}<div style={{ padding: 32, textAlign: "center", ...body, fontSize: 13, color: C.red }}>Couldn't load this case: {errorMessage}</div></div>;

  const rc = returnCase;
  const meta = getReturnStatusMeta(rc.status);
  const refundMeta = RETURN_REFUND_META[rc.refundStatus];
  const usableHubs = hubs.filter((h) => h.address && String(h.address).trim());
  const openApprove = () => {
    const preferred = usableHubs.find((h) => h.id === rc.orderHubId) || usableHubs[0];
    setForm({ amount: Number(rc.partValue || 0).toFixed(2), sendBack: true, hubId: preferred ? preferred.id : "", refundWhen: "on_receipt", note: "", costBearer: "supplier", overruleReason: "" });
    setActionError(null);
    setApproveOpen(true);
  };
  const steps = [
    { label: "Filed", done: true, at: rc.createdAt },
    { label: "Approved", done: ["approved", "completed"].includes(rc.status) && Boolean(rc.decidedAt), at: rc.decidedAt, off: rc.status === "rejected" },
    ...(rc.sendBack !== false ? [{ label: "Part received", done: Boolean(rc.receivedAt), at: rc.receivedAt, off: rc.status === "rejected" }] : []),
    { label: "Refunded", done: Boolean(rc.refundedAt) || (rc.decidedAt && !(rc.refundAmount > 0)), at: rc.refundedAt, off: rc.status === "rejected" },
    { label: rc.status === "rejected" ? "Rejected" : rc.status === "cancelled" ? "Cancelled by the buyer" : "Completed", done: ["completed", "rejected", "cancelled"].includes(rc.status), at: rc.cancelledAt || null, bad: ["rejected", "cancelled"].includes(rc.status) },      // patch-return-limits
  ];
  const btn = (tone) => ({
    ...body, height: 40, padding: "0 16px", borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: busy ? "default" : "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, opacity: busy ? 0.6 : 1,
    ...(tone === "gold" ? { border: `1px solid ${C.signalDark}`, background: C.signal, color: C.onSignal, boxShadow: SHADOW.goldRaised }
      : tone === "red" ? { border: `1px solid ${C.red}`, background: C.redBg, color: C.redInk }
      : tone === "green" ? { border: `1px solid ${C.gauge}`, background: C.gaugeBg, color: C.gaugeInk }
      : { border: `1px solid ${C.lineStrong}`, background: "#fff", color: C.ink }),
  });
  const label = { ...body, fontSize: 11.5, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: "0.06em" };
  const thread = (title, messages, other, value, setValue, send, placeholder) => (
    <Card title={title}>
      <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10, maxHeight: 320, overflowY: "auto" }}>
        {messages.map((m, i) => (
          <div key={i} style={{ ...body, fontSize: 12.5, lineHeight: 1.5, padding: "9px 12px", borderRadius: 10, whiteSpace: "pre-line", maxWidth: "88%", alignSelf: m.senderRole === "admin" ? "flex-end" : "flex-start", background: msgColor(m.senderRole).bg, color: msgColor(m.senderRole).fg }}>
            <div style={{ fontWeight: 800, fontSize: 10.5, color: msgColor(m.senderRole).sub, marginBottom: 2 }}>{({ admin: "Leap (sent by us)", buyer: "Buyer (customer)", supplier: "Supplier", hub: "Hub" })[m.senderRole] || other} · {new Date(m.createdAt).toLocaleString()}</div>
            <TranslatedMessage m={m} />      {/* patch-returns-translate: "Translated from Arabic · Show original" */}
          </div>
        ))}
        {messages.length === 0 && <div style={{ ...body, fontSize: 12, color: C.muted, textAlign: "center", padding: 12 }}>No messages yet.</div>}
      </div>
      <div style={{ padding: 12, borderTop: `1px solid ${C.line}`, display: "flex", gap: 8 }}>
        <input value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder={placeholder} style={{ ...body, flex: 1, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 10px", fontSize: 12.5 }} />
        <button disabled={isSending} onClick={send} style={{ ...body, padding: "8px 14px", borderRadius: 8, border: "none", background: C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 700, cursor: isSending ? "default" : "pointer" }}>Send</button>
      </div>
    </Card>
  );

  return (
    <div>
      {header(<>
        <div style={{ ...disp, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: "#fff" }}>{returnReasonText(rc)}</div>
        <PlateChip>{rc.id}</PlateChip>
        <Badge label={meta.label} color={meta.color} bg={meta.bg} />
        {rc.overdue && <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: "#fff", background: C.red, borderRadius: 999, padding: "4px 10px" }}>Waiting more than 48 hours</span>}
      </>)}
      <div style={{ padding: "20px 24px 0" }}>
        <Card>
          <div style={{ display: "flex", padding: "16px 20px", gap: 0 }}>
            {steps.map((s, i) => (
              <div key={s.label} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "flex-start", position: "relative", minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", width: "100%" }}>
                  <span style={{ width: 26, height: 26, borderRadius: "50%", flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, ...body,
                    background: s.bad ? C.red : s.done ? C.gauge : s.off ? C.canvas : "#fff", color: s.done || s.bad ? "#fff" : C.muted, border: s.done || s.bad ? "none" : `1.5px solid ${C.lineStrong}` }}>{s.bad ? <X size={14} /> : s.done ? <Check size={14} /> : i + 1}</span>
                  {i < steps.length - 1 && <span style={{ flex: 1, height: 2, margin: "0 8px", background: steps[i + 1].done ? C.gauge : C.line }} />}
                </div>
                <div style={{ ...body, fontSize: 12.5, fontWeight: 800, color: s.done ? C.ink : C.muted, marginTop: 8 }}>{s.label}</div>
                <div style={{ ...body, fontSize: 11.5, color: C.muted }}>{s.at ? new Date(s.at).toLocaleDateString() : " "}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
      {(notice || actionError) && (
        <div style={{ padding: "14px 24px 0" }}>
          <div role={actionError ? "alert" : "status"} style={{ ...body, fontSize: 13, borderRadius: 10, padding: "10px 14px", background: actionError ? C.redBg : C.gaugeBg, color: actionError ? C.redInk : C.gaugeInk }}>{actionError || notice}</div>
        </div>
      )}
      <div style={{ padding: 24, display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
        {/* patch-return-lanes: the three conversations in one view across the page; the decision cards below it */}
        <div style={{ flex: "1 1 100%", minWidth: 0 }}>
          <ReturnLanes rc={rc} isSending={isSending} replies={{
            B: { value: buyerReply, setValue: setBuyerReply, send: sendBuyerReply, placeholder: "Reply to the buyer (in English)" },
            S: { value: supplierReply, setValue: setSupplierReply, send: sendSupplierReply, placeholder: "Message the supplier (in English)" },
            H: { value: hubReply, setValue: setHubReply, send: sendHubReply, placeholder: "Message the hub" },
          }} />
          <div style={{ ...body, fontSize: 11.5, color: C.muted, padding: "6px 4px 0" }}>
            {rc.source === "hub"
              ? "The hub's report opened the hub and supplier conversations at the same time. The supplier's replies and the hub's replies reach Leap only. The buyer sees only their own conversation."
              : "The buyer's first request opened the supplier conversation too (without who they are). After that, the buyer's messages and the supplier's replies reach Leap only."}
          </div>
        </div>
        <div style={{ flex: "1 1 100%", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16, minWidth: 0, alignItems: "start" }}>
          {rc.buyerLimits && <BuyerLimitsCard caseId={caseId} rc={rc} onChanged={load} onSessionExpired={onSessionExpired} />}{/* // patch-return-limits */}
          <Card title="Supplier's answer">
            <div style={{ padding: 16, ...body, fontSize: 13, lineHeight: 1.5 }}>
              {rc.supplierAnswer ? (
                <>
                  <Badge label={rc.supplierAnswer === "accept" ? "Accepts the return" : "Does not accept"} color={rc.supplierAnswer === "accept" ? C.gauge : C.red} bg={rc.supplierAnswer === "accept" ? C.gaugeBg : C.redBg} />
                  {rc.supplierAnswerNote && <div style={{ marginTop: 8, color: C.ink }}>“{rc.supplierAnswerNote}”</div>}
                  <div style={{ marginTop: 6, fontSize: 11.5, color: C.muted }}>{new Date(rc.supplierAnsweredAt).toLocaleString()} · after seeing the part, the reason and the buyer's photos{rc.supplierAskCount > 1 ? ` · request ${rc.supplierAskCount}` : ""}</div>
                  {rc.supplierAnswer === "decline" && ["awaiting", "in_progress"].includes(rc.status) && (
                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${C.line}`, display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: C.ink }}>Ask the supplier again</div>
                      <textarea value={askNote} onChange={(e) => setAskNote(e.target.value)} rows={2} maxLength={1000} placeholder="What they should look at again, e.g. “see photo 2: the crack is at the factory weld”" style={{ ...body, padding: "8px 10px", borderRadius: 10, border: `1px solid ${C.lineStrong}`, fontSize: 13, resize: "vertical" }} />
                      <button type="button" disabled={busy || askNote.trim().length < 3} onClick={async () => { if (await run(() => askSupplierAgain(getStoredToken(), caseId, askNote.trim()), "Sent. The supplier can answer again.")) setAskNote(""); }} style={{ ...btn(), opacity: busy || askNote.trim().length < 3 ? 0.5 : 1 }}><RotateCcw size={14} />Ask again</button>
                    </div>
                  )}
                </>
              ) : <span style={{ color: C.muted }}>{["awaiting", "in_progress"].includes(rc.status)
                  ? <>Not answered yet{rc.supplierAskCount > 1 ? ` (request ${rc.supplierAskCount}, sent ${new Date(rc.supplierAskedAt).toLocaleDateString()})` : ""}. The supplier sees the part, the reason and the photos in the supplier portal, and can accept or not.{rc.supplierRemindedAt ? ` A reminder went out on ${new Date(rc.supplierRemindedAt).toLocaleString()} (48 hours without an answer).` : " If they do not answer in 48 hours, they get a reminder and you are told."}</>
                  : "The supplier did not answer."}</span>}
            </div>
          </Card>
          {rc.canApprove && (
            <Card title="Your decision">
              <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ ...body, fontSize: 12.5, color: C.muted, lineHeight: 1.5 }}>Approve to refund the buyer and tell them where to send the part (or that they can keep it). The supplier is told; you choose who pays (the supplier, or Leap).</div>
                <button type="button" disabled={busy} onClick={openApprove} style={btn("gold")}><Check size={15} />Approve and refund…</button>
                <div style={{ display: "flex", gap: 8 }}>
                  {rc.status === "awaiting" && <button type="button" disabled={busy} onClick={() => run(() => updateReturnCaseStatus(getStoredToken(), caseId, "in_progress"), "Marked as in progress.")} style={{ ...btn(), flex: 1 }}>Mark in progress</button>}
                  <button type="button" disabled={busy} onClick={() => run(() => updateReturnCaseStatus(getStoredToken(), caseId, "rejected"), "Rejected. The buyer was told.")} style={{ ...btn("red"), flex: 1 }}><X size={15} />Reject</button>
                </div>
              </div>
            </Card>
          )}
          {rc.faultCase && ["awaiting", "in_progress"].includes(rc.status) && (
            <Card title="Your decision">
              <div style={{ padding: 16, ...body, fontSize: 12.5, color: C.ink, lineHeight: 1.5 }}>This return comes from a fault the hub found. Decide it in <b>Flagged shipments</b>: the refund or the free replacement is chosen there, and this case follows by itself.</div>
            </Card>
          )}
          {rc.decidedAt && rc.sendBack !== null && (
            <Card title="The part">
              <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                {rc.sendBack ? (
                  <>
                    <div style={label}>The buyer sends it to</div>
                    <div style={{ ...body, fontSize: 13.5, fontWeight: 800, color: C.ink }}>{rc.returnHub?.name || rc.returnHub?.id}</div>
                    <div style={{ ...body, fontSize: 12.5, color: C.muted, marginTop: -6 }}>{rc.returnHub?.address}</div>
                    <div style={{ ...body, fontSize: 12.5 }}>Return code on the parcel: <PlateChip small>{rc.id}</PlateChip></div>
                    {rc.receivedAt ? (
                      <Badge label={`Received ${new Date(rc.receivedAt).toLocaleDateString()} · ${rc.receivedCondition === "good" ? `back to stock (${rc.restockedQty || 0})` : "damaged, not restocked"}`} color={rc.receivedCondition === "good" ? C.gauge : C.amber} bg={rc.receivedCondition === "good" ? C.gaugeBg : C.amberBg} />
                    ) : rc.status === "approved" ? (
                      <>
                        <div style={{ ...body, fontSize: 12, color: C.muted }}>Not received yet. The hub marks it received in the hub portal; you can also do it here.</div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button type="button" disabled={busy} onClick={() => run(() => markReturnReceived(getStoredToken(), caseId, "good"), "Received. The part is back in stock.")} style={{ ...btn("green"), flex: 1 }}><Package size={15} />Received · back to stock</button>
                          <button type="button" disabled={busy} onClick={() => run(() => markReturnReceived(getStoredToken(), caseId, "damaged"), "Received as damaged. Not put back in stock.")} style={{ ...btn(), flex: 1 }}>Received · damaged</button>
                        </div>
                      </>
                    ) : null}
                  </>
                ) : (
                  <div style={{ ...body, fontSize: 13, color: C.ink }}>The buyer keeps the part; nothing comes back.</div>
                )}
              </div>
            </Card>
          )}
          {rc.refundAmount > 0 && (
            <Card title="Refund">
              <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                  <b style={{ ...mono, fontSize: 20, color: C.ink }}>{returnMoney(rc.refundAmount)}</b>
                  {refundMeta && <Badge label={refundMeta.label} color={refundMeta.color} bg={refundMeta.bg} />}
                </div>
                <div style={{ ...body, fontSize: 12, color: C.muted }}>The buyer gets this part's share of what they paid (its shipping included), through the way they paid.</div>
                {rc.refundError && <div style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 8, padding: "8px 10px" }}>{rc.refundError}</div>}
                {rc.refundReference && <div style={{ ...body, fontSize: 12.5 }}>Reference: <span style={mono}>{rc.refundReference}</span>{rc.refundedAt && <> · {new Date(rc.refundedAt).toLocaleString()}</>}</div>}
                {["pending", "failed"].includes(rc.refundStatus) && !rc.refundedAt && (
                  <>
                    <button type="button" disabled={busy} onClick={() => run(() => retryReturnRefund(getStoredToken(), caseId), "Refunded automatically.")} style={btn()}><RotateCcw size={14} />{rc.refundStatus === "failed" ? "Try again" : "Refund automatically now"}</button>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Payment reference (Stripe / PayPal)" style={{ ...body, flex: 1, minWidth: 0, height: 40, border: `1px solid ${C.lineStrong}`, borderRadius: 10, padding: "0 10px", fontSize: 12.5 }} />
                      <button type="button" disabled={busy || reference.trim().length < 3} onClick={async () => { if (await run(() => markReturnRefunded(getStoredToken(), caseId, reference.trim()), "Marked as refunded. The buyer was told.")) setReference(""); }} style={btn("gold")}>Mark refunded</button>
                    </div>
                  </>
                )}
                {rc.refundStatus === "waiting_part" && <div style={{ ...body, fontSize: 12.5, color: C.amberInk }}>Goes out by itself as soon as the part is received.</div>}
              </div>
            </Card>
          )}
          <Card title="Case details">
            <div style={{ padding: 16, display: "grid", gridTemplateColumns: "110px 1fr", rowGap: 10, columnGap: 12, alignItems: "center" }}>
              <span style={label}>Buyer</span><span style={{ ...body, fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }}>{rc.buyerEmail || rc.guestEmail || "—"}</span>
              <span style={label}>Order</span><span><PlateChip small>{rc.orderId}</PlateChip></span>
              <span style={label}>Supplier</span><span style={{ ...body, fontSize: 13 }}>{rc.supplierName || "—"}</span>
              <span style={label}>Part</span><span style={{ ...body, fontSize: 13 }}>{rc.items || "—"}</span>
              <span style={label}>Value</span><span style={{ ...mono, fontSize: 13 }}>{returnMoney(rc.partValue)}</span>
              {rc.costBearer && <><span style={label}>Who pays</span><span style={{ ...body, fontSize: 13 }}>{rc.costBearer === "leap" ? "Leap (the supplier is paid as usual)" : "The supplier (not paid for this part)"}</span></>}
              {rc.overruleReason && <><span style={label}>Our reason</span><span style={{ ...body, fontSize: 13 }}>{rc.overruleReason}</span></>}
              <span style={label}>Reason</span><span style={{ ...body, fontSize: 13 }}>{returnReasonText(rc)}</span>
              <span style={label}>Filed</span><span style={{ ...body, fontSize: 13 }}>{new Date(rc.createdAt).toLocaleString()}</span>
            </div>
            {rc.photos && rc.photos.length > 0 && (
              <div style={{ padding: "0 16px 16px" }}>
                <div style={{ ...label, marginBottom: 8 }}>Buyer's photos</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {rc.photos.map((url, i) => {
                    const src = /^(https?:|data:|blob:)/.test(url) ? url : `${API_BASE_URL}${url}`;
                    return <a key={i} href={src} target="_blank" rel="noreferrer"><img src={src} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} style={{ width: 72, height: 72, borderRadius: 10, objectFit: "cover", border: `1px solid ${C.line}` }} /></a>;
                  })}
                </div>
              </div>
            )}
          </Card>
          {!rc.canApprove && !["completed"].includes(rc.status) && (
            <Card title="Change the status by hand">
              <div style={{ padding: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
                {(rc.refundedAt || rc.receivedAt ? ["completed"] : rc.status === "approved" ? ["rejected", "completed"] : ["awaiting", "in_progress", "rejected", "completed"]).filter((s) => s !== rc.status).map((s) => (
                  <button key={s} type="button" disabled={busy} onClick={() => run(() => updateReturnCaseStatus(getStoredToken(), caseId, s), `Now ${getReturnStatusMeta(s).label.toLowerCase()}.`)} style={{ ...btn(), height: 34, fontSize: 12.5 }}>{getReturnStatusMeta(s).label}</button>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {approveOpen && (() => {
        const max = Number(rc.partValue || 0);
        const amount = Number(form.amount);
        const amountBad = form.amount === "" || !Number.isFinite(amount) || amount < 0 || amount > max + 0.001;
        const hub = usableHubs.find((h) => h.id === form.hubId);
        const hubBad = form.sendBack && !hub;
        const reasonBad = rc.supplierAnswer === "decline" && form.overruleReason.trim().length < 3;
        const choice = (on, onClick, title, sub) => (
          <button type="button" aria-pressed={on} onClick={onClick} style={{ ...body, flex: 1, textAlign: "left", padding: "12px 14px", borderRadius: 12, cursor: "pointer", border: `1.5px solid ${on ? C.signalDark : C.line}`, background: on ? C.goldTint : "#fff" }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>{title}</div>
            <div style={{ fontSize: 12, color: C.muted, marginTop: 2, lineHeight: 1.4 }}>{sub}</div>
          </button>
        );
        const submit = async () => {
          const ok = await run(() => approveReturnCase(getStoredToken(), caseId, { amount, sendBack: form.sendBack, hubId: form.sendBack ? form.hubId : null, refundWhen: form.sendBack ? form.refundWhen : "now", note: form.note, costBearer: form.costBearer, overruleReason: form.overruleReason }),
            form.sendBack ? `Approved. The buyer was sent ${hub?.name}'s address and the return code ${rc.id}.` : "Approved. The buyer was told they can keep the part.");
          if (ok) setApproveOpen(false);
        };
        return (
          <div onClick={() => !busy && setApproveOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(7,32,47,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 20 }}>
            <div role="dialog" aria-modal="true" aria-label={`Approve return ${rc.id}`} onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 16, width: 560, maxWidth: "100%", maxHeight: "90vh", overflow: "auto", boxShadow: "0 20px 50px rgba(0,0,0,0.3)" }}>
              <div style={{ padding: "20px 24px 14px", borderBottom: `1px solid ${C.line}` }}>
                <div style={{ ...disp, fontSize: 19, fontWeight: 800, color: C.ink }}>Approve return {rc.id}</div>
                <div style={{ ...body, fontSize: 12.5, color: C.muted, marginTop: 4 }}>{rc.items} · {rc.supplierName}</div>
              </div>
              <div style={{ padding: "16px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.ink }}>Refund (up to {returnMoney(max)})</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ ...mono, fontSize: 15, color: C.muted }}>$</span>
                    <input type="number" min="0" step="0.01" max={max} value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} style={{ ...mono, width: 140, height: 40, padding: "0 10px", borderRadius: 10, border: `1px solid ${amountBad ? C.red : C.lineStrong}`, fontSize: 14 }} />
                    <span style={{ ...body, fontSize: 12, color: C.muted }}>{max === 0 ? "A free replacement: nothing to refund." : "0 = approve without money back."}</span>
                  </div>
                </label>
                <div>
                  <div style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.ink, marginBottom: 8 }}>The part</div>
                  <div style={{ display: "flex", gap: 10 }}>
                    {choice(form.sendBack, () => setForm((f) => ({ ...f, sendBack: true })), "The buyer sends it back", "To a hub, with the return code on the parcel. In good condition it goes back to stock.")}
                    {choice(!form.sendBack, () => setForm((f) => ({ ...f, sendBack: false })), "The buyer keeps it", "Not worth shipping back (cheap, or broken).")}
                  </div>
                </div>
                {form.sendBack && (
                  <>
                    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <span style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.ink }}>Send it to</span>
                      <select value={form.hubId} onChange={(e) => setForm((f) => ({ ...f, hubId: e.target.value }))} style={{ ...body, height: 40, padding: "0 10px", borderRadius: 10, border: `1px solid ${hubBad ? C.red : C.lineStrong}`, fontSize: 13 }}>
                        {!hub && <option value="">Choose a hub…</option>}
                        {usableHubs.map((h) => <option key={h.id} value={h.id}>{h.name} · {h.region}</option>)}
                      </select>
                      {hub && <span style={{ ...body, fontSize: 12, color: C.muted }}>{hub.address}</span>}
                      {usableHubs.length === 0 && <span style={{ ...body, fontSize: 12, color: C.redInk }}>No hub has an address yet. Add one in Hubs.</span>}
                    </label>
                    {amount > 0 && (
                      <div>
                        <div style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.ink, marginBottom: 8 }}>When the money goes back</div>
                        <div style={{ display: "flex", gap: 10 }}>
                          {choice(form.refundWhen === "on_receipt", () => setForm((f) => ({ ...f, refundWhen: "on_receipt" })), "When the part arrives", "Safer: only once the hub has it.")}
                          {choice(form.refundWhen === "now", () => setForm((f) => ({ ...f, refundWhen: "now" })), "Now", "Before the part comes back.")}
                        </div>
                      </div>
                    )}
                  </>
                )}
                <div>
                  <div style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.ink, marginBottom: 8 }}>Who pays for this return</div>
                  <div style={{ display: "flex", gap: 10 }}>
                    {choice(form.costBearer === "supplier", () => setForm((f) => ({ ...f, costBearer: "supplier" })), "The supplier", "The supplier is not paid for this part.")}
                    {choice(form.costBearer === "leap", () => setForm((f) => ({ ...f, costBearer: "leap" })), "Leap", "The supplier is paid as usual; Leap bears the cost.")}
                  </div>
                </div>
                {rc.supplierAnswer === "decline" && (
                  <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <span style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.ink }}>Why you approve although the supplier did not accept <span style={{ color: C.red }}>*</span></span>
                    <span style={{ ...body, fontSize: 12, color: C.muted }}>The supplier said: “{rc.supplierAnswerNote}”. Your reason is sent to them.</span>
                    <textarea value={form.overruleReason} onChange={(e) => setForm((f) => ({ ...f, overruleReason: e.target.value }))} rows={2} maxLength={1000} style={{ ...body, padding: "8px 10px", borderRadius: 10, border: `1px solid ${reasonBad ? C.red : C.lineStrong}`, fontSize: 13, resize: "vertical" }} />
                  </label>
                )}
                <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.ink }}>A note to the buyer (optional)</span>
                  <textarea value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} rows={2} maxLength={2000} placeholder="Sent after the instructions" style={{ ...body, padding: "8px 10px", borderRadius: 10, border: `1px solid ${C.lineStrong}`, fontSize: 13, resize: "vertical" }} />
                </label>
                <div style={{ ...body, fontSize: 12.5, color: C.ink, background: C.surfaceHigh, border: `1px solid ${C.line}`, borderRadius: 10, padding: "10px 14px", lineHeight: 1.55 }}>
                  <b>The buyer will be told:</b>{" "}
                  {form.sendBack
                    ? <>send the part to {hub ? `${hub.name}, ${hub.address}` : "…"}, with the return code <b>{rc.id}</b> on the parcel.{amount > 0 && !amountBad ? (form.refundWhen === "now" ? ` ${returnMoney(amount)} is refunded now.` : ` ${returnMoney(amount)} is refunded when it arrives.`) : ""}</>
                    : <>they can keep the part.{amount > 0 && !amountBad ? ` ${returnMoney(amount)} is refunded now.` : ""}</>}
                  {" "}The supplier is told too{form.costBearer === "leap" ? ", and is paid for this part as usual (Leap pays)" : ", and is not paid for this part"}{rc.supplierAnswer === "decline" ? ", with your reason" : ""}. The refund follows Orders › Rules (step 5): automatic, or by you.
                </div>
                {actionError && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "8px 12px" }}>{actionError}</div>}
              </div>
              <div style={{ padding: "14px 24px 20px", display: "flex", justifyContent: "flex-end", gap: 10, borderTop: `1px solid ${C.line}` }}>
                <button type="button" disabled={busy} onClick={() => setApproveOpen(false)} style={btn()}>Back</button>
                <button type="button" disabled={busy || amountBad || hubBad || reasonBad} onClick={submit} style={{ ...btn("gold"), opacity: busy || amountBad || hubBad || reasonBad ? 0.5 : 1 }}>
                  <Check size={15} />{amount > 0 && !amountBad ? `Approve and refund ${returnMoney(amount)}` : "Approve"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// Real admin team & permissions management (migration 022), owner-only.
// CONFIRMED SCOPE, 2 real scenarios validated before building: one real
// "owner" admin manages permissions for every other admin account;
// page-level access control (can a given admin see a given page,
// yes/no), not finer view-vs-edit control within a page.
// patch-settings-navy: every Settings section in a white card with a navy head (gold mark, white title, its buttons on the right)
function SettingsCard({ title, action, style, children }) {
  return (
    <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.05), 0 6px 16px rgba(11,49,70,0.06)", overflow: "hidden", display: "flex", flexDirection: "column", minWidth: 0, ...style }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 46, boxSizing: "border-box", padding: "8px 16px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }}>
        <span aria-hidden="true" style={{ width: 4, height: 18, borderRadius: 2, background: C.signal, flexShrink: 0 }} />
        <span style={{ ...disp, fontSize: 14.5, fontWeight: 800, color: "#fff" }}>{title}</span>
        {action ? <div style={{ marginLeft: "auto" }}>{action}</div> : null}
      </div>
      {children}
    </div>
  );
}

function TeamPermissionsSection({ currentUser, onSessionExpired }) {
  const [admins, setAdmins] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [editingPages, setEditingPages] = useState({}); // { [userId]: Set<pageId> }

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newName, setNewName] = useState("");
  const [newPages, setNewPages] = useState(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);

  const load = () => {
    setLoadState("loading");
    fetchAdminUsers(getStoredToken())
      .then((data) => {
        setAdmins(data);
        const initialEditing = {};
        data.forEach((a) => { initialEditing[a.id] = new Set(a.isOwner ? [] : a.allowedPages); });
        setEditingPages(initialEditing);
        setLoadState("ready");
      })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!currentUser.isOwner) {
    return (
      <SettingsCard title="Team & permissions" style={{ flex: 1 }}>
        <div style={{ padding: 20, ...body, fontSize: 12.5, color: C.muted }}>
          Only the owner account can manage other admins' permissions.
        </div>
      </SettingsCard>
    );
  }

  const togglePageForUser = (userId, pageId) => {
    setEditingPages((prev) => {
      const next = new Set(prev[userId]);
      if (next.has(pageId)) next.delete(pageId); else next.add(pageId);
      return { ...prev, [userId]: next };
    });
  };

  const handleSavePermissions = async (userId) => {
    try {
      await updateAdminPermissions(getStoredToken(), userId, Array.from(editingPages[userId] || []));
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleDelete = async (userId) => {
    try {
      await deleteAdminUser(getStoredToken(), userId);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };

  const handleCreate = async () => {
    if (!newEmail.trim() || newPassword.length < 8) {
      setErrorMessage("A valid email and a password of at least 8 characters are required.");
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await createAdminUser(getStoredToken(), {
        email: newEmail.trim(), password: newPassword, name: newName.trim() || null,
        allowedPages: Array.from(newPages),
      });
      setNewEmail(""); setNewPassword(""); setNewName(""); setNewPages(new Set()); setShowCreateForm(false);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // patch-settings-redesign: each admin is a card (initials, name, how many pages), the pages are pill switches; "Add admin" opens a gold card
  const initials = (a) => String(a.name || a.email || "?").split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const pagePill = (n, checked, onChange) => (
    <label key={n.id} style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, cursor: "pointer", padding: "5px 11px 5px 8px", borderRadius: 999,
      border: `1px solid ${checked ? C.navy : C.line}`, background: checked ? C.navy : "#fff", color: checked ? "#fff" : C.ink }}>
      <input type="checkbox" checked={checked} onChange={onChange} data-leap-plain="" style={{ margin: 0, accentColor: C.signal, width: 13, height: 13 }} />
      {n.label}
    </label>
  );
  const team = loadState === "ready" ? admins : [];
  const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  return (
    <SettingsCard title="Team & permissions" style={{ flex: 1 }}>
      <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
        {errorMessage && <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10 }}>{errorMessage}</div>}
        {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: 12 }}>Loading…</div>}
        {loadState === "ready" && (
          <div style={{ ...body, fontSize: 12.5, color: C.muted }}>
            <b style={{ color: C.ink }}>{team.length}</b> {team.length === 1 ? "admin" : "admins"} · the owner sees every page; every other admin sees only the pages switched on below.
          </div>
        )}
        {team.map((a) => {
          const chosen = editingPages[a.id] || new Set();
          const changed = !a.isOwner && !sameSet(chosen, new Set(a.allowedPages || []));
          return (
            <div key={a.id} style={{ border: `1px solid ${a.isOwner ? C.navyDeep : C.line}`, background: a.isOwner ? `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})` : "#fff", boxShadow: a.isOwner ? "0 6px 16px rgba(7,32,47,0.18)" : `inset 4px 0 0 ${C.navy}`, borderRadius: 12, padding: 14 }}>      {/* patch-settings-navy */}
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ width: 40, height: 40, borderRadius: "50%", background: a.isOwner ? C.signal : C.navy, color: a.isOwner ? C.onSignal : "#fff", display: "flex", alignItems: "center", justifyContent: "center", ...body, fontWeight: 800, fontSize: 14, flexShrink: 0 }}>{initials(a)}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ ...body, fontWeight: 800, fontSize: 14, color: a.isOwner ? "#fff" : C.ink }}>{a.name || a.email}</div>
                  <div style={{ ...body, fontSize: 12, color: a.isOwner ? C.onNavyMuted : C.muted }}>{a.email}</div>
                </div>
                {a.isOwner ? (
                  <PlateChip small>Owner — full access</PlateChip>
                ) : (
                  <>
                    <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: chosen.size ? C.ink : C.red, background: chosen.size ? C.surfaceHigh : C.redBg, border: `1px solid ${C.line}`, borderRadius: 999, padding: "3px 10px" }}>{chosen.size} of {NAV.length} pages</span>
                    <button onClick={() => handleDelete(a.id)} style={{ width: 30, height: 30, borderRadius: 8, background: "#fff", border: `1px solid ${C.line}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }} title="Remove admin">
                      <X size={15} color={C.red} />
                    </button>
                  </>
                )}
              </div>
              {!a.isOwner && (
                <>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12, paddingTop: 12, borderTop: `1px dashed ${C.line}` }}>
                    {NAV.map((n) => pagePill(n, chosen.has(n.id), () => togglePageForUser(a.id, n.id)))}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
                    <button onClick={() => handleSavePermissions(a.id)} style={{ ...body, padding: "7px 14px", borderRadius: 8, border: "none", background: changed ? C.signal : C.surfaceHigh, color: changed ? C.onSignal : C.muted, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>
                      Save permissions
                    </button>
                    {changed && <span style={{ ...body, fontSize: 11.5, fontWeight: 700, color: C.amberInk }}>Not saved yet</span>}
                  </div>
                </>
              )}
            </div>
          );
        })}

        {!showCreateForm ? (
          <button onClick={() => setShowCreateForm(true)} style={{ ...body, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "14px", borderRadius: 12, border: `1.5px dashed ${C.signal}`, background: C.goldTint, color: C.ink, fontSize: 13, fontWeight: 800, cursor: "pointer" }}>
            <Plus size={15} /> Add admin
          </button>
        ) : (
          <div style={{ padding: 16, background: C.goldTint, border: `1px solid ${C.signal}`, borderRadius: 12, boxShadow: `inset 4px 0 0 ${C.navy}` }}>      {/* patch-settings-navy */}
            <div style={{ ...disp, fontSize: 15, fontWeight: 800, color: C.ink, marginBottom: 10 }}>New admin</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8, marginBottom: 12 }}>
              <input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="Email" style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 10px", fontSize: 12.5, background: "#fff" }} />
              <input value={newPassword} onChange={(e) => setNewPassword(e.target.value)} type="password" placeholder="Password (min 8 chars)" style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 10px", fontSize: 12.5, background: "#fff" }} />
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name (optional)" style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 10px", fontSize: 12.5, background: "#fff" }} />
            </div>
            <div style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.muted, marginBottom: 8 }}>Pages this admin can access: <span style={{ color: C.ink }}>{newPages.size} of {NAV.length}</span></div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
              {NAV.map((n) => pagePill(n, newPages.has(n.id), () => setNewPages((prev) => {
                const next = new Set(prev);
                if (next.has(n.id)) next.delete(n.id); else next.add(n.id);
                return next;
              })))}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button disabled={isSubmitting} onClick={handleCreate} style={{ ...body, padding: "8px 16px", borderRadius: 8, border: "none", background: isSubmitting ? "#D1D5DB" : C.navy, color: "#fff", fontSize: 12.5, fontWeight: 800, cursor: isSubmitting ? "default" : "pointer" }}>
                Create admin
              </button>
              <button onClick={() => setShowCreateForm(false)} style={{ ...body, padding: "8px 14px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", color: C.muted, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </SettingsCard>
  );
}

// Real, admin-editable per-category commission rates (migration 024) --
// replaces what was previously a hardcoded, fake display-only card.
// These real rates are what the Payouts page actually calculates from.
function CommissionRulesSection({ onSessionExpired }) {
  const [categories, setCategories] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const load = () => {
    setLoadState("loading");
    fetchCategories()
      .then((data) => { setCategories(data); setLoadState("ready"); })
      .catch((err) => { setErrorMessage(err.message); setLoadState("error"); });
  };
  useEffect(load, []);

  const startEditing = (cat) => { setEditingId(cat.id); setEditValue(String(cat.commissionPercent)); };

  const handleSave = async (categoryId) => {
    const value = Number(editValue);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      setErrorMessage("Commission must be a real number between 0 and 100.");
      return;
    }
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await updateCategoryCommission(getStoredToken(), categoryId, value);
      setEditingId(null);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // patch-settings-redesign: one tile per category with its share as a big number and a bar; click a tile to change it
  const ready = loadState === "ready" ? categories : [];
  const rates = ready.map((c) => Number(c.commissionPercent) || 0);
  const avg = rates.length ? rates.reduce((x, y) => x + y, 0) / rates.length : 0;
  const top = Math.max(30, ...rates);
  const fmtP = (v) => `${Number.isInteger(v) ? v : v.toFixed(1)}%`;
  return (
    <SettingsCard title="Commission rules" style={{ flex: 1 }}>
      <div style={{ padding: 16 }}>
        {errorMessage && <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 12 }}>{errorMessage}</div>}
        {loadState === "loading" && <div style={{ padding: 20, ...body, fontSize: 12.5, color: C.muted }}>Loading…</div>}
        {loadState === "ready" && ready.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
            {[["Categories", ready.length], ["Average", fmtP(avg)], ["Lowest", fmtP(Math.min(...rates))], ["Highest", fmtP(Math.max(...rates))]].map(([k, v]) => (
              <div key={k} style={{ flex: "1 1 120px", background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 12, padding: "10px 14px", boxShadow: "0 6px 16px rgba(7,32,47,0.18)" }}>      {/* patch-settings-navy */}
                <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>{k}</div>
                <div style={{ ...mono, fontSize: 20, fontWeight: 800, color: "#fff" }}>{v}</div>
              </div>
            ))}
          </div>
        )}
        {loadState === "ready" && ready.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>There are no categories yet (Categories page).</div>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
          {ready.map((c) => {
            const v = Number(c.commissionPercent) || 0;
            const editing = editingId === c.id;
            return (
              <div key={c.id} style={{ border: `1px solid ${editing ? C.signal : C.line}`, background: editing ? C.goldTint : "#fff", borderRadius: 12, padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                  <span style={{ ...body, fontSize: 13, fontWeight: 800, color: C.ink }}>{c.nameEn}</span>
                  {!editing && (
                    <button onClick={() => startEditing(c)} title={`Change the commission of ${c.nameEn}`} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 7, cursor: "pointer", padding: 5, display: "flex" }}><Pencil size={12} color={C.muted} /></button>
                  )}
                </div>
                {editing ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10 }}>
                    <input
                      type="number" value={editValue} onChange={(e) => setEditValue(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") handleSave(c.id); if (e.key === "Escape") setEditingId(null); }}
                      min={0} max={100} step={0.5}
                      style={{ ...mono, width: 70, border: `1px solid ${C.line}`, borderRadius: 7, padding: "6px 8px", fontSize: 14, fontWeight: 800, background: "#fff" }}
                      autoFocus
                    />
                    <span style={{ ...body, fontSize: 13, fontWeight: 800 }}>%</span>
                    <button disabled={isSaving} onClick={() => handleSave(c.id)} style={{ ...body, padding: "6px 12px", borderRadius: 7, border: "none", background: C.navy, color: "#fff", fontSize: 11.5, fontWeight: 800, cursor: "pointer" }}>Save</button>
                    <button onClick={() => setEditingId(null)} style={{ ...body, padding: "6px 10px", borderRadius: 7, border: `1px solid ${C.line}`, background: "#fff", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}>Cancel</button>
                  </div>
                ) : (
                  <button onClick={() => startEditing(c)} style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "block", width: "100%", textAlign: "left", marginTop: 6 }}>
                    <div style={{ ...mono, fontSize: 26, fontWeight: 800, color: C.ink }}>{c.commissionPercent}%</div>
                    <div style={{ height: 6, borderRadius: 3, background: "#E8EBEF", marginTop: 6, overflow: "hidden" }}>
                      <div style={{ width: `${Math.min(100, (v / top) * 100)}%`, height: "100%", borderRadius: 3, background: v > avg + 0.001 ? C.signal : C.navySoft }} />
                    </div>
                    <div style={{ ...body, fontSize: 11, color: C.muted, marginTop: 6 }}>On a 100 sale: Leap keeps {fmtP(v).replace("%", "")}, the supplier gets {(100 - v).toFixed(Number.isInteger(v) ? 0 : 1)}</div>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </SettingsCard>
  );
}

// Real, admin-configurable return window (migration 024), constrained
// to the confirmed 3-7 real day range -- this determines both the real
// deadline for a buyer to file a return, and when an order genuinely
// becomes eligible for payout on the Payouts page.
function ReturnWindowSection({ onSessionExpired }) {
  const [days, setDays] = useState(null);
  const [loadState, setLoadState] = useState("loading");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [savedMessage, setSavedMessage] = useState(null);

  useEffect(() => {
    fetchReturnWindow(getStoredToken())
      .then((data) => { setDays(data.returnWindowDays); setLoadState("ready"); })
      .catch((err) => { setErrorMessage(err.message); setLoadState("error"); });
  }, []);

  const handleChange = async (value) => {
    setDays(value);
    setIsSaving(true);
    setErrorMessage(null);
    setSavedMessage(null);
    try {
      await updateReturnWindow(getStoredToken(), value);
      setSavedMessage("Saved.");
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // patch-settings-redesign: the days as chips, and a line showing what happens on which day
  return (
    <SettingsCard title="Return window" style={{ flex: 1 }}>
      <div style={{ padding: 20 }}>
        <div style={{ ...body, fontSize: 12.5, color: C.muted, marginBottom: 14 }}>
          How many days after delivery a buyer can file a return. This also determines when an order becomes eligible for payout on the Payouts page.
        </div>
        {errorMessage && <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 12 }}>{errorMessage}</div>}
        {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading…</div>}
        {loadState === "ready" && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }} role="radiogroup" aria-label="Return window">
              {[3, 4, 5, 6, 7].map((d) => {
                const on = d === days;
                return (
                  <button key={d} type="button" role="radio" aria-checked={on} disabled={isSaving} onClick={() => !on && handleChange(d)}
                    style={{ ...body, minWidth: 76, padding: "10px 14px", borderRadius: 12, border: `1px solid ${on ? C.navy : C.line}`, background: on ? C.navy : "#fff", color: on ? "#fff" : C.ink, cursor: isSaving ? "default" : "pointer", textAlign: "center" }}>
                    <div style={{ ...mono, fontSize: 20, fontWeight: 800, color: on ? C.signal : C.ink }}>{d}</div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: on ? C.onNavyMuted : C.muted }}>days</div>
                  </button>
                );
              })}
              {isSaving && <span style={{ ...body, fontSize: 12, color: C.muted }}>Saving…</span>}
              {!isSaving && savedMessage && <span style={{ ...body, fontSize: 12, fontWeight: 700, color: C.gauge }}>✓ {savedMessage}</span>}
            </div>
            <div style={{ marginTop: 22, background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 12, padding: "16px 18px", boxShadow: "0 6px 16px rgba(7,32,47,0.18)" }}>      {/* patch-settings-navy */}
              <div style={{ position: "relative", height: 4, background: "rgba(255,255,255,0.2)", borderRadius: 2, margin: "8px 6px 0" }}>
                <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "100%", background: `linear-gradient(90deg, ${C.gauge}, ${C.signal})`, borderRadius: 2 }} />
                {[["0%", C.gauge], ["100%", C.signal]].map(([x, c]) => <span key={x} style={{ position: "absolute", left: x, top: -5, width: 14, height: 14, marginLeft: -7, borderRadius: "50%", background: c, border: "2px solid #fff", boxShadow: "0 0 0 1px rgba(11,49,70,0.15)" }} />)}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 12, ...body, fontSize: 12 }}>
                <div><b style={{ color: "#fff" }}>Day 0 · Delivered</b><div style={{ color: C.onNavyMuted }}>The buyer can ask for a return</div></div>
                <div style={{ textAlign: "right" }}><b style={{ color: C.signal }}>Day {days} · Window closes</b><div style={{ color: C.onNavyMuted }}>No more returns; the supplier's money can be paid out</div></div>
              </div>
            </div>
          </>
        )}
      </div>
    </SettingsCard>
  );
}

// Real, new -- the admin-editable text shown at the bottom of every
// real order receipt PDF (see services/api's own order/routes.js GET
// /order/:id/receipt). Confirmed with the person against a real
// rendered mockup before building.
function ReceiptFooterSection() {
  const [footerNoteEn, setFooterNoteEn] = useState("");
  const [footerNoteAr, setFooterNoteAr] = useState("");
  const [loadState, setLoadState] = useState("loading");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [savedMessage, setSavedMessage] = useState(null);

  useEffect(() => {
    fetchReceiptFooter(getStoredToken())
      .then((data) => { setFooterNoteEn(data.footerNoteEn ?? ""); setFooterNoteAr(data.footerNoteAr ?? ""); setLoadState("ready"); })
      .catch((err) => { setErrorMessage(err.message); setLoadState("error"); });
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    setErrorMessage(null);
    setSavedMessage(null);
    try {
      const data = await updateReceiptFooter(getStoredToken(), footerNoteEn, footerNoteAr);
      setFooterNoteEn(data.footerNoteEn ?? "");
      setFooterNoteAr(data.footerNoteAr ?? "");
      setSavedMessage("Saved.");
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // patch-settings-redesign: English and Arabic side by side with a length bar, and a small receipt that shows the note where it prints
  const bar = (n) => (
    <div style={{ marginTop: 6 }}>
      <div style={{ height: 5, borderRadius: 3, background: "#E8EBEF", overflow: "hidden" }}><div style={{ width: `${Math.min(100, (n / 500) * 100)}%`, height: "100%", background: n > 450 ? C.amber : C.gauge, transition: "width 0.15s" }} /></div>
      <div style={{ ...body, display: "flex", justifyContent: "space-between", fontSize: 10.5, marginTop: 3, color: C.muted }}><span style={{ fontWeight: 700, color: n > 450 ? C.amberInk : C.gaugeInk }}>{500 - n} characters left</span><span style={mono}>{n}/500</span></div>
    </div>
  );
  const receipt = (lang, note) => (
    <div style={{ flex: "1 1 220px", minWidth: 0 }}>
      <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: C.signal, marginBottom: 6 }}>{lang === "ar" ? "Arabic receipt" : "English receipt"}</div>
      <div dir={lang === "ar" ? "rtl" : "ltr"} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: 14, boxShadow: "0 6px 18px rgba(11,49,70,0.08)", ...body, fontSize: 11, color: C.ink }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: 12 }}><span>LEAP</span><span dir="ltr" style={{ ...mono, color: C.muted, fontWeight: 600, unicodeBidi: "isolate" }}>#LP-10482</span></div>
        {[0, 1, 2].map((i) => <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 8 }}><span style={{ height: 6, width: `${60 - i * 12}%`, background: "#E8EBEF", borderRadius: 3 }} /><span style={{ height: 6, width: 34, background: "#E8EBEF", borderRadius: 3 }} /></div>)}
        <div style={{ borderTop: `1px dashed ${C.line}`, marginTop: 12, paddingTop: 10, textAlign: "center", color: note.trim() ? C.ink : C.muted, fontStyle: note.trim() ? "normal" : "italic", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {note.trim() || (lang === "ar" ? "لا توجد ملاحظة" : "No footer note")}
        </div>
      </div>
    </div>
  );
  const box = { ...body, width: "100%", boxSizing: "border-box", border: `1px solid ${C.line}`, borderRadius: 10, padding: "9px 12px", fontSize: 13, resize: "vertical", background: "#fff" };
  return (
    <SettingsCard title="Receipt footer" style={{ flex: 1 }}>
      <div style={{ padding: 20 }}>
        <div style={{ ...body, fontSize: 12.5, color: C.muted, marginBottom: 14 }}>
          Shown at the bottom of every order receipt PDF a buyer downloads -- the English or Arabic version below is used depending on which language the receipt was requested in. Leave either blank for no footer note in that language.
        </div>
        {errorMessage && <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 12 }}>{errorMessage}</div>}
        {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading…</div>}
        {loadState === "ready" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
              <div>
                <label style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.ink, display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}><PlateChip small>EN</PlateChip>English</label>
                <textarea value={footerNoteEn} onChange={(e) => setFooterNoteEn(e.target.value)} maxLength={500} rows={3} placeholder="e.g. Thank you for shopping with Leap Auto Parts." style={box} />
                {bar(footerNoteEn.length)}
              </div>
              <div>
                <label style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.ink, display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}><PlateChip small>AR</PlateChip>Arabic</label>
                <textarea value={footerNoteAr} onChange={(e) => setFooterNoteAr(e.target.value)} maxLength={500} rows={3} dir="rtl" placeholder="مثال: شكرا لتسوقكم مع ليب لقطع السيارات" style={box} />
                {bar(footerNoteAr.length)}
              </div>
            </div>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 18, background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 12, padding: 16 }}>      {/* patch-settings-navy */}
              {receipt("en", footerNoteEn)}
              {receipt("ar", footerNoteAr)}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 16 }}>
              <button
                disabled={isSaving}
                onClick={handleSave}
                style={{ ...body, padding: "9px 18px", borderRadius: 8, border: "none", background: isSaving ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 800, cursor: isSaving ? "default" : "pointer" }}
              >
                {isSaving ? "Saving…" : "Save"}
              </button>
              {!isSaving && savedMessage && <span style={{ ...body, fontSize: 12, fontWeight: 700, color: C.gauge }}>✓ {savedMessage}</span>}
            </div>
          </div>
        )}
      </div>
    </SettingsCard>
  );
}

// The moving announcement line at the top of the website's HOME page (and nowhere else): up to 5 announcements, each with English text (required) and Arabic text (optional:
// without it the Arabic site shows the English). The English site scrolls it from right to left and the Arabic site from left to right: the preview below shows both.
const MAX_ANNOUNCEMENTS = 5;
const ANNOUNCEMENT_MAX_LENGTH = 150;

function AnnouncementsSection({ onSessionExpired }) {
  const [rows, setRows] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [savedMessage, setSavedMessage] = useState(null);

  useEffect(() => {
    fetchAnnouncements()
      .then((data) => { setRows(data.announcements ?? []); setLoadState("ready"); })
      .catch((err) => { setErrorMessage(err.message); setLoadState("error"); });
  }, []);

  const change = (index, field, value) => { setSavedMessage(null); setRows((cur) => cur.map((r, i) => (i === index ? { ...r, [field]: value } : r))); };
  const remove = (index) => { setSavedMessage(null); setRows((cur) => cur.filter((_, i) => i !== index)); };
  const add = () => { setSavedMessage(null); setRows((cur) => (cur.length >= MAX_ANNOUNCEMENTS ? cur : [...cur, { en: "", ar: "" }])); };

  const handleSave = async () => {
    setIsSaving(true);
    setErrorMessage(null);
    setSavedMessage(null);
    try {
      // a row left completely empty is simply not saved
      const toSave = rows.filter((r) => r.en.trim() !== "" || (r.ar || "").trim() !== "");
      const data = await updateAnnouncements(getStoredToken(), toSave);
      setRows(data.announcements ?? []);
      setSavedMessage("Saved. The home page shows the change within about a minute.");
    } catch (err) {
      if (err instanceof SessionExpiredError) { onSessionExpired(); return; }
      setErrorMessage(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const preview = rows.filter((r) => r.en.trim() !== "");
  const strip = (lang) => {
    const texts = preview.map((r) => (lang === "ar" && (r.ar || "").trim() !== "" ? r.ar : r.en));
    const copy = (key, hidden) => (
      <div key={key} aria-hidden={hidden || undefined} style={{ display: "flex", gap: 28, padding: "0 14px", minWidth: 560, flex: "none", alignItems: "center" }}>
        {texts.map((t, i) => (<span key={i} style={{ display: "contents" }}><span>{t}</span><span style={{ opacity: 0.55 }}>●</span></span>))}
      </div>
    );
    return (
      <div className={lang === "ar" ? "leap-ann-ar" : "leap-ann-en"} dir={lang === "ar" ? "rtl" : "ltr"} data-testid={`announcement-preview-${lang}`}
        style={{ ...body, background: C.signal, color: C.onSignal, borderRadius: 8, overflow: "hidden", height: 32, lineHeight: "32px", fontSize: 12.5, fontWeight: 600 }}>
        <div className="leap-ann-track" style={{ display: "flex", width: "max-content", whiteSpace: "nowrap" }}>{copy("a", false)}{copy("b", true)}</div>
      </div>
    );
  };

  return (
    <SettingsCard title="Home page announcements" style={{ flex: 1, minWidth: 420 }}>
      <style>{`
        @keyframes leapAnnRtl { from { transform: translateX(0) } to { transform: translateX(-50%) } }
        @keyframes leapAnnLtr { from { transform: translateX(0) } to { transform: translateX(50%) } }
        .leap-ann-en .leap-ann-track { animation: leapAnnRtl 22s linear infinite }
        .leap-ann-ar .leap-ann-track { animation: leapAnnLtr 22s linear infinite }
        @media (prefers-reduced-motion: reduce) { .leap-ann-track { animation: none !important } }
      `}</style>
      <div style={{ padding: 20 }}>
        <div style={{ ...body, fontSize: 12.5, color: C.muted, marginBottom: 14 }}>
          A line of moving text at the top of the website's home page only (no other page shows it). Up to {MAX_ANNOUNCEMENTS}. English is required; if the Arabic is empty, the Arabic site shows the English text. The English site moves it from right to left, the Arabic site from left to right.
        </div>
        {errorMessage && <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 12 }}>{errorMessage}</div>}
        {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading…</div>}
        {loadState === "ready" && (
          <div>
            {rows.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.muted, marginBottom: 12 }}>No announcements: the home page shows no bar.</div>}
            {rows.map((row, i) => (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "22px minmax(0,1fr) minmax(0,1fr) 28px", gap: 8, alignItems: "center", marginBottom: 8 }}>
                <span style={{ ...body, fontSize: 12, color: C.muted, textAlign: "center" }}>{i + 1}</span>
                <input aria-label={`Announcement ${i + 1}, English`} value={row.en} maxLength={ANNOUNCEMENT_MAX_LENGTH} onChange={(e) => change(i, "en", e.target.value)} placeholder="English"
                  style={{ ...body, boxSizing: "border-box", width: "100%", border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 10px", fontSize: 13 }} />
                <input aria-label={`Announcement ${i + 1}, Arabic`} dir="rtl" value={row.ar || ""} maxLength={ANNOUNCEMENT_MAX_LENGTH} onChange={(e) => change(i, "ar", e.target.value)} placeholder="Arabic (optional)"
                  style={{ ...body, boxSizing: "border-box", width: "100%", border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 10px", fontSize: 13 }} />
                <button aria-label={`Remove announcement ${i + 1}`} onClick={() => remove(i)} style={{ ...body, border: "none", background: "none", color: C.muted, cursor: "pointer", fontSize: 18, padding: 0 }}>×</button>
              </div>
            ))}
            <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "12px 0 16px" }}>
              <button onClick={add} disabled={rows.length >= MAX_ANNOUNCEMENTS}
                style={{ ...body, padding: "7px 14px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12.5, fontWeight: 600, cursor: rows.length >= MAX_ANNOUNCEMENTS ? "not-allowed" : "pointer", opacity: rows.length >= MAX_ANNOUNCEMENTS ? 0.5 : 1 }}>
                Add announcement
              </button>
              <span style={{ ...body, fontSize: 12, color: C.muted }}>{rows.length} of {MAX_ANNOUNCEMENTS}</span>
            </div>

            <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.navy, marginBottom: 4 }}>Preview: English site (right to left)</div>
            <div style={{ marginBottom: 10 }}>{preview.length > 0 ? strip("en") : <div style={{ ...body, fontSize: 12, color: C.muted }}>Nothing to show yet.</div>}</div>
            <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.navy, marginBottom: 4 }}>Preview: Arabic site (left to right)</div>
            <div style={{ marginBottom: 16 }}>{preview.length > 0 ? strip("ar") : <div style={{ ...body, fontSize: 12, color: C.muted }}>Nothing to show yet.</div>}</div>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button disabled={isSaving} onClick={handleSave}
                style={{ ...body, padding: "8px 16px", borderRadius: 8, border: "none", background: isSaving ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 700, cursor: isSaving ? "not-allowed" : "pointer" }}>
                {isSaving ? "Saving…" : "Save"}
              </button>
              {!isSaving && savedMessage && <span style={{ ...body, fontSize: 12, color: C.gauge }}>{savedMessage}</span>}
            </div>
          </div>
        )}
      </div>
    </SettingsCard>
  );
}

// Real, exact set of every action type this codebase actually logs
// (confirmed by grepping every real logAdminAction(...) call site, not
// guessed) -- used to populate a real filter dropdown rather than free
// text an admin would have to already know the exact internal string for.
const AUDIT_ACTION_TYPES = [
  'admin_account_created', 'admin_account_removed', 'admin_permissions_changed',
  'category_commission_changed', 'announcements_changed', 'version_created', 'version_updated', 'version_photo_changed', 'version_deleted', 'vehicle_import', 'fx_rate_mode_changed', 'fx_rate_set_manual',
  'payout_recorded', 'promo_code_created', 'require_verified_purchase_toggled',
  'return_window_changed', 'review_approve', 'review_dismiss_flags', 'review_reject',
  'supplier_verification',
  // Hub staff account management (migration 089)
  'hub_staff_created', 'hub_staff_updated', 'hub_staff_disabled', 'hub_staff_enabled', 'hub_staff_password_reset',
  // Supplier payment terms (migration 122)
  'supplier_payment_terms_changed',
  // Partner delivery drivers (migration 120)
  'delivery_driver_created', 'delivery_driver_updated', 'delivery_driver_disabled', 'delivery_driver_enabled', 'delivery_driver_password_reset',
  // Resolving a flagged hub shipment (migration 090)
  'flagged_shipment_resolved', 'fault_case_created', 'fault_case_refund_confirmed', 'fault_case_refund_issued', 'supplier_return_address_updated', 'order_address_english_updated', 'fault_case_replacement_confirmed', 'fault_case_supplier_payment_released', 'fault_case_closed_manually',
  // Real catalog/fitment reference-data and product-listing moderation
  // actions (new) -- confirmed genuinely missing from the audit trail
  // entirely before this, despite this page's own scope already
  // covering the conceptually adjacent "review moderation" (a
  // different, real system -- buyer reviews, not product listings).
  'brand_created', 'brand_deleted', 'model_created', 'model_deleted',
  'generation_created', 'generation_deleted', 'engine_created', 'engine_deleted',
  'transmission_created', 'transmission_deleted',
  'category_created', 'category_deleted', 'part_created', 'part_deleted',
  'product_approved', 'product_rejected', 'product_bulk_moderated',
  // Real promo code and fee component actions (new) -- only creation
  // was logged for either before this, not editing (activating/
  // deactivating a code, changing a fee's real value) or deleting.
  'promo_code_updated', 'promo_code_deleted',
  'fee_component_created', 'fee_component_updated', 'fee_component_deleted', 'fee_component_reordered',
  // Real "send test email" action (new) -- lets an admin verify SMTP
  // configuration works, tracked in the audit trail like every other
  // real settings action here.
  'test_email_sent',
];

function AuditLogSection({ currentUser, onSessionExpired }) {
  const [entries, setEntries] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  // Real filters (new) -- closes a real gap: this previously always
  // fetched the same fixed 200 most-recent entries with no way to
  // narrow by action type or real date range, even though the backend
  // already supported an action filter (just never wired up here) and
  // now also supports a real date range.
  const [actionFilter, setActionFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const load = () => {
    if (!currentUser.isOwner) return;
    setLoadState("loading");
    fetchAuditLog(getStoredToken(), { action: actionFilter || undefined, startDate: startDate || undefined, endDate: endDate || undefined })
      .then((data) => { setEntries(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, [actionFilter, startDate, endDate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real, owner-only section (migration 036) -- who did what across
  // the whole real platform is sensitive enough that it shouldn't be
  // visible to every admin, only the one account with full real
  // oversight, matching the same real restriction already used for
  // admin account management just above.
  if (!currentUser.isOwner) return null;

  return (
    <SettingsCard
      title="Audit log"
      style={{ flex: 1, minWidth: 420 }}
      action={
        entries.length > 0 && (
          <button
            onClick={() => exportToExcel({
              filename: `audit-log-${new Date().toISOString().slice(0, 10)}`,
              sheetName: "Audit Log",
              columns: [
                { header: "Date/time", key: "createdAt", width: 22 },
                { header: "Admin", key: "adminEmail", width: 28 },
                { header: "Action", key: "action", width: 28 },
                { header: "Target type", key: "targetType", width: 16 },
                { header: "Target ID", key: "targetId", width: 20 },
                { header: "Details", key: "details", width: 50 },
              ],
              rows: entries.map((e) => ({
                createdAt: new Date(e.createdAt).toLocaleString(),
                adminEmail: e.adminEmail,
                action: e.action,
                targetType: e.targetType,
                targetId: e.targetId || "",
                details: e.details ? JSON.stringify(e.details) : "",
              })),
            })}
            style={{ ...body, display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
          >
            <Download size={14} /> Export
          </button>
        )
      }
    >
      <div style={{ padding: 16 }}>
        <div style={{ ...body, fontSize: 11.5, color: C.muted, marginBottom: 12 }}>
          A real record of sensitive admin actions — supplier verification, review moderation, payouts, promo codes, admin account changes, and pricing/settings changes.
        </div>
        <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap", alignItems: "center", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, borderRadius: 12, padding: 10 }}>      {/* patch-settings-navy */}
          <FilterIcon size={14} color={C.muted} />
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            style={{ ...body, fontSize: 12, padding: "7px 9px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff" }}
          >
            <option value="">All actions</option>
            {AUDIT_ACTION_TYPES.map((a) => <option key={a} value={a}>{a.replace(/_/g, " ")}</option>)}
          </select>
          <span style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>From</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            style={{ ...body, fontSize: 12, padding: "6px 8px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff" }}
          />
          <span style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            style={{ ...body, fontSize: 12, padding: "6px 8px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff" }}
          />
          {(actionFilter || startDate || endDate) && (
            <button
              onClick={() => { setActionFilter(""); setStartDate(""); setEndDate(""); }}
              style={{ ...body, fontSize: 12, fontWeight: 700, color: "#C9D6E0", background: "none", border: "none", cursor: "pointer" }}
            >Clear</button>
          )}
          {loadState === "ready" && <span style={{ ...body, marginLeft: "auto", fontSize: 11.5, fontWeight: 800, color: C.signal }}>{entries.length} {entries.length === 1 ? "action" : "actions"}</span>}
        </div>
        {loadState === "loading" && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading…</div>}
        {loadState === "error" && <div style={{ ...body, fontSize: 12.5, color: C.red }}>Couldn't load the audit log: {errorMessage}</div>}
        {loadState === "ready" && entries.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>No actions recorded{(actionFilter || startDate || endDate) ? " matching these filters" : " yet"}.</div>}
        {loadState === "ready" && entries.length > 0 && (() => {
          // patch-settings-redesign: grouped by day, each action with a coloured mark by kind (red = removed/deleted, gold = money, navy = the rest)
          const tone = (a) => /removed|deleted|reject|suspend/.test(a) ? [C.red, C.redBg] : /payout|commission|fx_|promo|price|refund/.test(a) ? [C.amberInk, C.amberBg] : [C.navy, C.surfaceHigh];
          const dayOf = (d) => new Date(d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
          let lastDay = null;
          return (
            <div style={{ maxHeight: 520, overflowY: "auto", paddingRight: 4 }}>
              {entries.map((e) => {
                const day = dayOf(e.createdAt); const showDay = day !== lastDay; lastDay = day;
                const [fg, bg] = tone(e.action);
                return (
                  <div key={e.id}>
                    {showDay && <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: C.muted, margin: "12px 0 6px" }}>{day}</div>}
                    <div style={{ display: "flex", gap: 12, padding: "10px 12px", border: `1px solid ${C.line}`, borderRadius: 10, marginBottom: 6, background: "#fff" }}>
                      <span style={{ width: 4, borderRadius: 2, background: fg, flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
                          <span style={{ ...body, fontSize: 12, fontWeight: 800, color: fg, background: bg, borderRadius: 999, padding: "2px 10px", textTransform: "capitalize" }}>{e.action.replace(/_/g, " ")}</span>
                          <span style={{ ...mono, fontSize: 11, color: C.muted, whiteSpace: "nowrap" }}>{new Date(e.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        </div>
                        <div style={{ ...body, fontSize: 12, color: C.ink, marginTop: 5 }}>
                          <b>{e.adminEmail}</b> <span style={{ color: C.muted }}>· {e.targetType}{e.targetId ? ` #${e.targetId}` : ""}</span>
                        </div>
                        {e.details && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
                            {Object.entries(e.details).map(([k, v]) => (
                              <span key={k} style={{ ...mono, fontSize: 10.5, color: C.ink, background: C.surfaceHigh, border: `1px solid ${C.line}`, borderRadius: 6, padding: "2px 7px", maxWidth: "100%", overflowWrap: "anywhere" }}><span style={{ color: C.muted }}>{k}:</span> {JSON.stringify(v)}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>
    </SettingsCard>
  );
}

// Real "send test email" section (new) -- closes a real gap: an
// admin configuring real SMTP credentials had no way to verify email
// delivery actually works without waiting for a real customer event
// to trigger a real transactional email first.
function EmailTestSection() {
  const [isSending, setIsSending] = useState(false);
  const [result, setResult] = useState(null); // { success: bool, message: string }

  const handleSend = async () => {
    setIsSending(true);
    setResult(null);
    try {
      const data = await sendTestEmail(getStoredToken());
      setResult({ success: true, message: `Sent to ${data.recipientEmail}.` });
    } catch (err) {
      setResult({ success: false, message: err.message });
    } finally {
      setIsSending(false);
    }
  };

  // patch-settings-redesign: one clear card: what it does, the button, and the answer in a coloured box
  return (
    <SettingsCard title="Email delivery" style={{ flex: 1 }}>
      <div style={{ padding: 20, display: "flex", gap: 18, alignItems: "flex-start", flexWrap: "wrap" }}>
        <span style={{ width: 56, height: 56, borderRadius: 14, background: C.navy, border: `1px solid ${C.navyDeep}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Send size={24} color={C.signal} /></span>
        <div style={{ flex: "1 1 320px", minWidth: 0 }}>
          <div style={{ ...body, fontSize: 12.5, color: C.muted, marginBottom: 14 }}>
            Sends a real test email to your own account's email address — the fastest way to confirm real SMTP credentials are actually working, without waiting for a real order or shipment to trigger one.
          </div>
          <button
            onClick={handleSend}
            disabled={isSending}
            style={{ ...body, display: "inline-flex", alignItems: "center", gap: 8, padding: "9px 18px", borderRadius: 8, border: "none", background: isSending ? "#D1D5DB" : C.navy, color: "#fff", fontSize: 12.5, fontWeight: 800, cursor: isSending ? "default" : "pointer" }}
          >
            <Send size={14} color={isSending ? "#fff" : C.signal} />{isSending ? "Sending…" : "Send test email"}
          </button>
          {result && (
            <div style={{ ...body, display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, fontWeight: 700, marginTop: 14, padding: "10px 12px", borderRadius: 10, color: result.success ? C.gaugeInk : C.red, background: result.success ? C.gaugeBg : C.redBg }}>
              {result.success ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
              <span>{result.message}</span>
            </div>
          )}
          {result && !result.success && <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 8 }}>Check the email settings on the server (SMTP host, port, user and password), restart the API, then try again.</div>}
        </div>
      </div>
    </SettingsCard>
  );
}

// Settings: every container is its own page, chosen with the main tabs under the header (the common page design). 7 tabs are shown, the rest under "More".

// patch-supplier-texts: Settings > Supplier portal texts. Every text of the supplier portal (and the supplier emails) in Turkish and Arabic:
// a native speaker corrects a text or ticks it as checked; suppliers get the correction within minutes, no update needed.
// The Excel (download / upload) is for an outside translator: only changed cells are saved.
function SupplierTextsSection({ onSessionExpired }) {
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState("all");
  const [where, setWhere] = useState("");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(60);
  const [draft, setDraft] = useState({});      // "tr|english" -> text being typed
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const fail = (e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setMsg({ bad: true, text: e.message }); };
  const load = () => adminApi("GET", "/supplier-texts/admin/all").then(setData).catch(fail);
  useEffect(() => { load(); }, []);
  const save = async (lang, en, body) => {
    setMsg(null);
    try { await adminApi("PUT", `/supplier-texts/admin/${lang}`, { en, ...body }); setDraft((d) => { const n = { ...d }; delete n[`${lang}|${en}`]; return n; }); await load(); }
    catch (e) { fail(e); }
  };
  const places = useMemo(() => (data ? [...new Set(data.items.map((i) => i.where))].sort() : []), [data]);
  const list = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    return data.items.filter((i) => (filter === "all" || (filter === "tr" && !i.tr.checked) || (filter === "ar" && !i.ar.checked) || (filter === "changed" && (i.tr.changed || i.ar.changed)))
      && (!where || i.where === where)
      && (!needle || [i.en, i.tr.text, i.ar.text].some((x) => String(x || "").toLowerCase().includes(needle))));
  }, [data, filter, where, q]);
  const downloadExcel = async () => {
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet("Texts");
    ws.columns = [{ header: "English (do not change)", key: "en", width: 50 }, { header: "Where", key: "where", width: 16 }, { header: "Turkish", key: "tr", width: 50 }, { header: "Turkish checked (yes/no)", key: "trc", width: 12 },
      { header: "Arabic", key: "ar", width: 50 }, { header: "Arabic checked (yes/no)", key: "arc", width: 12 }];
    ws.getRow(1).font = { bold: true };
    data.items.forEach((i) => ws.addRow({ en: i.en, where: i.where, tr: i.tr.text || "", trc: i.tr.checked ? "yes" : "no", ar: i.ar.text || "", arc: i.ar.checked ? "yes" : "no" }));
    ws.getColumn("ar").alignment = { horizontal: "right", readingOrder: "rtl", wrapText: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a"); a.href = url; a.download = `supplier-portal-texts-${new Date().toISOString().slice(0, 10)}.xlsx`; a.click(); URL.revokeObjectURL(url);
  };
  const uploadExcel = async (file) => {
    if (!file) return;
    setBusy(true); setMsg(null);
    try {
      const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
      const ws = wb.worksheets[0]; const col = {};
      ws.getRow(1).eachCell((c, n) => { const h = String(c.value || "").toLowerCase(); if (h.startsWith("english")) col.en = n; else if (h.startsWith("turkish checked")) col.trc = n; else if (h.startsWith("turkish")) col.tr = n; else if (h.startsWith("arabic checked")) col.arc = n; else if (h.startsWith("arabic")) col.ar = n; });
      if (!col.en) throw new Error('This is not the texts Excel: the first row must have "English".');
      const cellText = (row, n) => { if (!n) return undefined; const v = row.getCell(n).value; if (v == null) return undefined; return typeof v === "object" && v.richText ? v.richText.map((x) => x.text).join("") : String(v); };
      const yes = (v) => (v === undefined ? undefined : /^(yes|y|true|1|✓|evet|نعم)$/i.test(String(v).trim()));
      const rows = [];
      ws.eachRow((row, n) => { if (n === 1) return; const en = cellText(row, col.en); if (!en) return; rows.push({ en, tr: cellText(row, col.tr), ar: cellText(row, col.ar), trChecked: yes(cellText(row, col.trc)), arChecked: yes(cellText(row, col.arc)) }); });
      const r = await adminApi("POST", "/supplier-texts/admin/bulk", { rows });
      setMsg({ bad: r.problems.length > 0, text: `${r.saved} change(s) saved.${r.problems.length ? ` ${r.problems.length} not saved: ${r.problems.slice(0, 3).map((p) => `"${p.en}"${p.lang ? ` (${p.lang})` : ""}: ${p.error}`).join(" · ")}` : ""}` });
      await load();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const chip = (id, label) => (
    <button key={id} type="button" onClick={() => { setFilter(id); setShown(60); }} style={{ ...body, border: "none", borderRadius: 999, padding: "5px 12px", fontSize: 12, fontWeight: 800, cursor: "pointer", background: filter === id ? "#fff" : "transparent", color: filter === id ? C.ink : C.muted, boxShadow: filter === id ? "0 1px 3px rgba(0,0,0,.12)" : "none" }}>{label}</button>
  );
  const pill = (side) => side.changed && side.checked ? <span style={{ ...body, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 8px", background: "#E6EEF5", color: "#1F5574", whiteSpace: "nowrap" }}>changed</span>
    : side.checked ? <span style={{ ...body, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 8px", background: C.gaugeBg, color: C.gauge, whiteSpace: "nowrap" }}>✓ checked</span>
    : <span style={{ ...body, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 8px", background: C.amberBg, color: C.amber, whiteSpace: "nowrap" }}>to check</span>;
  const editor = (item, lang) => {
    const side = item[lang]; const key = `${lang}|${item.en}`;
    const value = draft[key] ?? side.text ?? "";
    const dirty = draft[key] !== undefined && draft[key] !== (side.text ?? "");
    return (
      <td style={{ padding: "8px 10px", borderBottom: `1px solid ${C.line}`, verticalAlign: "top" }}>
        <textarea dir={lang === "ar" ? "rtl" : "ltr"} value={value} rows={Math.min(4, Math.max(1, Math.ceil(value.length / 48)))} aria-label={`${lang === "tr" ? "Turkish" : "Arabic"}: ${item.en}`}
          onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
          style={{ ...body, width: "100%", boxSizing: "border-box", resize: "vertical", border: `1px solid ${dirty ? C.signal : C.line}`, borderRadius: 8, padding: "6px 8px", fontSize: 13, ...(lang === "ar" ? { fontFamily: "'Noto Sans Arabic', sans-serif" } : {}) }} />
        <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4, flexWrap: "wrap" }}>
          {pill(side)}
          {dirty && <button type="button" onClick={() => save(lang, item.en, { text: draft[key] })} style={{ ...body, border: "none", borderRadius: 7, padding: "3px 10px", fontSize: 11.5, fontWeight: 800, cursor: "pointer", background: C.signal, color: C.onSignal || C.ink }}>Save</button>}
          {dirty && <button type="button" onClick={() => setDraft((d) => { const n = { ...d }; delete n[key]; return n; })} style={{ ...body, background: "none", border: "none", fontSize: 11.5, cursor: "pointer", color: C.muted }}>Cancel</button>}
          {!dirty && !side.checked && <button type="button" onClick={() => save(lang, item.en, { checked: true })} title="The text is right" style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 7, padding: "2px 9px", fontSize: 11.5, fontWeight: 800, cursor: "pointer", background: "#fff", color: C.gauge }}>✓ Right</button>}
          {!dirty && side.changed && <button type="button" onClick={() => window.confirm("Go back to the original translation?") && save(lang, item.en, { reset: true })} style={{ ...body, background: "none", border: "none", fontSize: 11.5, cursor: "pointer", color: C.muted, textDecoration: "underline" }}>Reset</button>}
          {side.changed && <span title={side.original || ""} style={{ ...body, fontSize: 11, color: C.muted }}>was: {String(side.original || "—").slice(0, 40)}{String(side.original || "").length > 40 ? "…" : ""}</span>}
        </div>
      </td>
    );
  };
  if (!data) return <SettingsCard title="Supplier portal texts"><div style={{ ...body, padding: 18, color: msg?.bad ? C.red : C.muted }}>{msg ? msg.text : "Loading…"}</div></SettingsCard>;
  return (
    <div data-testid="supplier-texts" style={{ width: "100%", display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <input value={q} onChange={(e) => { setQ(e.target.value); setShown(60); }} placeholder="Search English, Turkish or Arabic…" aria-label="Search texts" style={{ ...body, width: 280, border: `1px solid ${C.line}`, borderRadius: 10, padding: "8px 12px", fontSize: 12.5 }} />
        <span style={{ display: "inline-flex", background: C.surfaceHigh || "#EEF1F4", borderRadius: 999, padding: 3 }}>
          {chip("all", `All ${data.counts.all}`)}{chip("tr", `Turkish to check ${data.counts.trToCheck}`)}{chip("ar", `Arabic to check ${data.counts.arToCheck}`)}{chip("changed", `Changed ${data.counts.changed}`)}
        </span>
        <select value={where} onChange={(e) => { setWhere(e.target.value); setShown(60); }} aria-label="Where" style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 10, padding: "7px 10px", fontSize: 12.5 }}>
          <option value="">Every page</option>{places.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" onClick={downloadExcel} style={{ ...body, display: "inline-flex", gap: 6, alignItems: "center", border: `1px solid ${C.line}`, background: "#fff", borderRadius: 10, padding: "8px 12px", fontSize: 12.5, fontWeight: 800, cursor: "pointer", color: C.ink }}><Download size={14} /> Excel for the translator</button>
        <label style={{ ...body, display: "inline-flex", gap: 6, alignItems: "center", border: `1px solid ${C.line}`, background: "#fff", borderRadius: 10, padding: "8px 12px", fontSize: 12.5, fontWeight: 800, cursor: busy ? "default" : "pointer", color: C.ink }}>
          ⬆ {busy ? "Reading…" : "Upload corrected Excel"}<input type="file" accept=".xlsx" disabled={busy} onChange={(e) => { uploadExcel(e.target.files[0]); e.target.value = ""; }} style={{ display: "none" }} />
        </label>
        <span style={{ ...body, fontSize: 12, color: C.muted }}>Keep every {"{0}"}, {"{1}"} or {"{name}"} in a text: the number or name goes there. Suppliers see a correction within about 5 minutes.</span>
      </div>
      {msg && <div style={{ ...body, fontSize: 12.5, fontWeight: 600, color: msg.bad ? C.red : C.gauge }}>{msg.text}</div>}
      <SettingsCard title={`Texts (${list.length})`}>
        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
          <thead><tr>{[["English", "28%"], ["Turkish", "36%"], ["Arabic", "36%"]].map(([h, w]) => <th key={h} style={{ ...body, width: w, textAlign: "left", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", background: C.navy, color: "#C9D6E0", textTransform: "uppercase", padding: "8px 10px", borderBottom: `1px solid ${C.line}` }}>{h}</th>)}</tr></thead>
          <tbody>
            {list.slice(0, shown).map((item) => (
              <tr key={item.en}>
                <td style={{ ...body, padding: "8px 10px", borderBottom: `1px solid ${C.line}`, verticalAlign: "top", fontSize: 13 }}><b style={{ wordBreak: "break-word" }}>{item.en}</b><div style={{ fontSize: 11, color: C.muted, marginTop: 3 }}>{item.where}</div></td>
                {editor(item, "tr")}{editor(item, "ar")}
              </tr>
            ))}
          </tbody>
        </table>
        {list.length > shown && <div style={{ padding: 12, textAlign: "center" }}><button type="button" onClick={() => setShown((n) => n + 100)} style={{ ...body, border: `1px solid ${C.line}`, background: "#fff", borderRadius: 10, padding: "7px 14px", fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>Show more ({list.length - shown} left)</button></div>}
        {list.length === 0 && <div style={{ ...body, padding: 18, color: C.muted, fontSize: 13 }}>No text matches.</div>}
      </SettingsCard>
    </div>
  );
}

// patch-supplier-languages: Settings > Supplier portal > Languages. Which languages suppliers can choose (English always on). A language switched
// off disappears from the pickers; its suppliers see English and get English emails; their choice is kept for when it is switched on again.
function SupplierLanguagesSection({ onSessionExpired }) {
  const [data, setData] = useState(null);
  const [on, setOn] = useState(null);
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const fail = (e) => { if (e instanceof SessionExpiredError) return onSessionExpired(); setMsg({ bad: true, text: e.message }); };
  const load = () => adminApi("GET", "/supplier-texts/admin/languages").then((d) => { setData(d); setOn(new Set(d.languages.filter((l) => l.enabled).map((l) => l.code))); }).catch(fail);
  useEffect(() => { load(); }, []);
  if (!data || !on) return <SettingsCard title="Supplier portal languages"><div style={{ ...body, padding: 18, fontSize: 12.5, color: msg?.bad ? C.red : C.muted }}>{msg ? msg.text : "Loading…"}</div></SettingsCard>;
  const changed = data.languages.filter((l) => l.enabled !== on.has(l.code));
  const save = async () => {
    const off = changed.filter((l) => !on.has(l.code)); const onNow = changed.filter((l) => on.has(l.code));
    const lines = [onNow.length ? `Switch on: ${onNow.map((l) => l.name).join(", ")}` : "", off.length ? `Switch off: ${off.map((l) => `${l.name}${l.suppliers ? ` (${l.suppliers} supplier${l.suppliers === 1 ? "" : "s"} will see English)` : ""}`).join(", ")}` : ""].filter(Boolean);
    if (!window.confirm(`${lines.join("\n")}\n\nSave?`)) return;
    setSaving(true); setMsg(null);
    try { await adminApi("PUT", "/supplier-texts/admin/languages", { languages: [...on] }); setMsg({ text: "Saved. Suppliers see the change the next time a page opens." }); await load(); }
    catch (e) { fail(e); } finally { setSaving(false); }
  };
  const sw = (l) => {
    const active = on.has(l.code);
    return (
      <button type="button" role="switch" aria-checked={active} aria-label={`${l.name} on or off`} disabled={l.locked}
        onClick={() => setOn((s) => { const n = new Set(s); if (n.has(l.code)) n.delete(l.code); else n.add(l.code); return n; })}
        style={{ width: 46, height: 26, borderRadius: 999, border: "none", padding: 0, position: "relative", flexShrink: 0, cursor: l.locked ? "default" : "pointer", background: l.locked ? "#9FB4C3" : active ? "#1E7A43" : "#C3CAD3" }}>
        <span style={{ position: "absolute", top: 3, left: active ? 23 : 3, width: 20, height: 20, borderRadius: "50%", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.2)", transition: "left 120ms" }} />
      </button>
    );
  };
  const pill = (text, bg, color) => <span style={{ ...body, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: bg, color, whiteSpace: "nowrap" }}>{text}</span>;
  const small = { ...body, fontSize: 11.5, color: C.muted };
  return (
    <div data-testid="supplier-languages" style={{ width: "100%" }}>
      <SettingsCard title="Supplier portal languages">
        <div style={{ ...body, padding: "12px 18px 4px", fontSize: 12.5, color: C.muted }}>The languages suppliers can choose on the sign-in page and in the portal. A hidden language is not deleted: its texts and your corrections stay, ready for later.</div>
        {data.languages.map((l) => {
          const active = on.has(l.code);
          const pct = l.checked == null ? null : Math.round((l.checked / Math.max(1, data.total)) * 100);
          const warn = !active && l.countries.length ? `${l.name} is off, but ${l.countries.join(", ")} ${l.countries.length === 1 ? "is" : "are"} open: ${l.suppliers ? `${l.suppliers} supplier${l.suppliers === 1 ? "" : "s"} will see English` : "new suppliers from there will see English"}.`
            : active && !l.locked && l.code !== "zh" && !l.countries.length ? `${l.name} is on, but no country that speaks it is open for sign-up yet.` : null;
          return (
            <div key={l.code} style={{ borderTop: `1px solid ${C.line}` }}>
              <div style={{ display: "grid", gridTemplateColumns: "minmax(190px, 1.3fr) 90px minmax(200px, 2fr) minmax(150px, 1.3fr) 110px", gap: 14, alignItems: "center", padding: "14px 18px" }}>
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}>{sw(l)}<div><div lang={l.code} style={{ ...body, fontWeight: 900, fontSize: 15, color: C.navy || C.ink }}>{l.native}</div><div style={small}>{l.name}{l.locked ? " · always on" : ""}</div></div></div>
                <div>{active ? pill("● Shown", C.gaugeBg, C.gauge) : pill("○ Hidden", "#EEF1F4", C.muted)}</div>
                <div style={{ ...body, fontSize: 12.5 }}>
                  {pct == null ? <span style={small}>{l.code === "en" ? "The original texts (the fallback for anything not translated)" : "Written with the portal (Chinese and English are the originals)"}</span> : (<>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ width: 130, height: 7, borderRadius: 999, background: "#EEF1F4", overflow: "hidden", display: "inline-block" }}><span style={{ display: "block", height: "100%", width: `${pct}%`, background: "#1E7A43" }} /></span>
                      <b>{l.checked} of {data.total}</b> <span style={small}>checked by a person</span>
                    </div>
                    <div style={{ ...small, marginTop: 3 }}>Check them in Settings → Supplier portal texts</div>
                  </>)}
                </div>
                <div style={{ ...body, fontSize: 12.5 }}><div style={small}>Open countries using it</div><b>{l.countries.length ? l.countries.join(", ") : "—"}</b></div>
                <div style={{ ...body, fontSize: 12.5 }}><div style={small}>Suppliers using it</div><b>{l.suppliers}</b></div>
              </div>
              {warn && <div style={{ ...body, margin: "0 18px 12px", background: C.amberBg || "#FDF3DC", borderLeft: `4px solid ${C.signal}`, borderRadius: 10, padding: "9px 12px", fontSize: 12.5, color: C.amberInk || C.amber }}>{warn}</div>}
            </div>
          );
        })}
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 18px", borderTop: `1px solid ${C.line}` }}>
          {changed.length > 0 && <span style={{ ...body, fontSize: 12.5, color: C.muted }}><b style={{ color: C.ink }}>{changed.length} {changed.length === 1 ? "change" : "changes"}</b> not saved</span>}
          {msg && <span style={{ ...body, fontSize: 12.5, fontWeight: 600, color: msg.bad ? C.red : C.gauge }}>{msg.text}</span>}
          <button type="button" disabled={!changed.length || saving} onClick={save} style={{ ...body, marginLeft: "auto", height: 38, padding: "0 18px", borderRadius: 10, border: "none", background: changed.length ? C.signal : C.line, color: C.onSignal || C.ink, fontWeight: 800, fontSize: 13, cursor: changed.length && !saving ? "pointer" : "default" }}>{saving ? "Saving…" : "Save"}</button>
        </div>
      </SettingsCard>
      <div style={{ ...body, fontSize: 12.5, color: C.muted, lineHeight: 1.7, marginTop: 12 }}>
        <b style={{ color: C.ink }}>Switching a language off:</b> it disappears from the language picker; suppliers using it see English, and their emails are in English. Their choice is remembered: switch it on again and they are back in their language.
      </div>
    </div>
  );
}

const SETTINGS_TABS = [
  { id: "team", label: "Team", render: (p) => <TeamPermissionsSection currentUser={p.currentUser} onSessionExpired={p.onSessionExpired} /> },
  { id: "audit", label: "Audit log", render: (p) => <AuditLogSection currentUser={p.currentUser} onSessionExpired={p.onSessionExpired} /> },
  { id: "signInHelp", label: "Sign-in help", render: (p) => <SignInHelpSection currentUser={p.currentUser} onSessionExpired={p.onSessionExpired} /> },      // patch-two-step-help
  { id: "commission", label: "Commission", render: (p) => <CommissionRulesSection onSessionExpired={p.onSessionExpired} /> },
  { id: "returnWindow", label: "Return window", render: (p) => <ReturnWindowSection onSessionExpired={p.onSessionExpired} /> },
  { id: "freeShipping", label: "Free shipping", render: (p) => <FreeShippingSection onSessionExpired={p.onSessionExpired} /> },
  { id: "receiptFooter", label: "Receipt footer", render: () => <ReceiptFooterSection /> },
  { id: "announcements", label: "Announcements", render: (p) => <AnnouncementsSection onSessionExpired={p.onSessionExpired} /> },
  { id: "homePictures", label: "Home pictures", render: (p) => <HomePicturesSection onSessionExpired={p.onSessionExpired} /> },
  { id: "tierPhotos", label: "Tiers Photos", render: (p) => <TierPhotosSection onSessionExpired={p.onSessionExpired} /> },
  { id: "homeText", label: "Home text", render: (p) => <HomeTextSection onSessionExpired={p.onSessionExpired} /> },
  { id: "homeBanner", label: "Home banner", render: (p) => <HomeBannerSection onSessionExpired={p.onSessionExpired} /> },
  { id: "footerText", label: "Footer text", render: (p) => <FooterTextSection onSessionExpired={p.onSessionExpired} /> },
  { id: "socialLinks", label: "Social links", render: (p) => <SocialLinksSection onSessionExpired={p.onSessionExpired} /> },
  { id: "legalPages", label: "Legal pages", render: (p) => <LegalPagesSection onSessionExpired={p.onSessionExpired} /> },
  { id: "supplierLanguages", label: "Languages", render: (p) => <SupplierLanguagesSection onSessionExpired={p.onSessionExpired} /> },      // patch-supplier-languages
  { id: "supplierTexts", label: "Supplier portal texts", render: (p) => <SupplierTextsSection onSessionExpired={p.onSessionExpired} /> },      // patch-supplier-texts
  { id: "emailTest", label: "Email test", render: () => <EmailTestSection /> },
];

// patch-settings-redesign: the Settings sections grouped in a menu on the left (with a search), and the chosen section on the right under its
// own title card. Every section is still its own tab (role "tab", named by its label), so a link or a test can open it directly.
const SETTINGS_GROUPS = [
  ["People & safety", ["team", "audit", "signInHelp"]],      // patch-two-step-help
  ["Money rules", ["commission", "returnWindow", "freeShipping"]],
  ["Website & app content", ["announcements", "homeBanner", "homePictures", "homeText", "tierPhotos", "footerText", "socialLinks", "legalPages"]],
  ["Supplier portal", ["supplierLanguages", "supplierTexts"]],
  ["Documents & checks", ["receiptFooter", "emailTest"]],
];
const SETTINGS_META = {
  team: [Users, "Who can use the admin, and which pages each person sees"],
  audit: [Clock, "Every change an admin made: who, what and when"],
  signInHelp: [Key, "Lost phones: reset someone's two-step sign-in, after calling them back"],      // patch-two-step-help
  commission: [Calculator, "Leap's share of each sale, by category"],
  returnWindow: [RotateCcw, "How many days a buyer has to ask for a return"],
  freeShipping: [Truck, "When an order ships for free"],
  receiptFooter: [CreditCard, "The text printed at the bottom of every receipt"],
  announcements: [Bell, "The news bar at the top of the website and the app"],
  homePictures: [ImagePlus, "The photos on the home page"],
  tierPhotos: [Star, "The pictures of the loyalty tiers"],
  homeText: [Pencil, "The words on the home page"],
  homeBanner: [LayoutGrid, "The big banner at the top of the home page"],
  footerText: [Layers, "The text at the bottom of the website"],
  socialLinks: [Globe, "Leap's social media links"],
  legalPages: [CheckCircle2, "Terms, privacy and the other legal pages"],
  supplierLanguages: [Globe, "The languages suppliers can choose in the supplier portal: switch each on or off"],
  supplierTexts: [Globe, "The supplier portal and supplier emails in Turkish and Arabic: correct a word or tick it as checked"],
  emailTest: [Send, "Send a test email to check that sending works"],
};
function SettingsPage({ currentUser, onSessionExpired }) {
  const [tab, setTab] = useState("team");
  const [query, setQuery] = useState("");
  const current = SETTINGS_TABS.find((t) => t.id === tab) || SETTINGS_TABS[0];
  const byId = Object.fromEntries(SETTINGS_TABS.map((t) => [t.id, t]));
  const q = query.trim().toLowerCase();
  const matches = (id) => !q || byId[id].label.toLowerCase().includes(q) || (SETTINGS_META[id] || [null, ""])[1].toLowerCase().includes(q);
  const grouped = SETTINGS_GROUPS.map(([g, ids]) => [g, ids.filter((id) => byId[id] && matches(id))]).filter(([, ids]) => ids.length);
  const leftOver = SETTINGS_TABS.filter((t) => !SETTINGS_GROUPS.some(([, ids]) => ids.includes(t.id)) && matches(t.id)).map((t) => t.id);      // a section added later still shows
  if (leftOver.length) grouped.push(["More", leftOver]);
  const [CurIcon, curDesc] = SETTINGS_META[current.id] || [Settings, ""];
  const groupOf = (SETTINGS_GROUPS.find(([, ids]) => ids.includes(current.id)) || ["More"])[0];
  return (
    <div>
      <TopBar title="Settings" subtitle="Team permissions, money rules, storefront content and system checks" />
      <div style={{ padding: 24, display: "grid", gridTemplateColumns: "260px minmax(0, 1fr)", gap: 20, alignItems: "start" }}>
        <nav style={{ position: "sticky", top: 12, background: `linear-gradient(170deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 160%)`, borderRadius: 14, boxShadow: "0 8px 24px rgba(7,32,47,0.22)", padding: 10 }}>      {/* patch-settings-navy: the section menu in navy */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, height: 36, boxSizing: "border-box", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.22)", borderRadius: 10, padding: "0 10px", marginBottom: 8 }}>
            <Search size={14} color={C.onNavyMuted} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a setting…" aria-label="Find a setting" data-leap-plain="" style={{ ...body, fontSize: 12.5, border: "none", outline: "none", background: "none", width: "100%", color: "#fff" }} />
          </div>
          <div role="tablist" aria-label="Settings sections" aria-orientation="vertical">
            {grouped.map(([g, ids]) => (
              <div key={g} style={{ marginBottom: 6 }}>
                <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: C.signal, padding: "8px 8px 3px" }}>{g}</div>
                {ids.map((id) => {
                  const on = id === current.id;
                  const [Icon] = SETTINGS_META[id] || [Settings];
                  return (
                    <button key={id} type="button" role="tab" aria-selected={on} aria-label={byId[id].label} onClick={() => setTab(id)}
                      style={{ ...body, display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", padding: "5px 8px", borderRadius: 9, border: "none", cursor: "pointer", marginBottom: 1,
                        background: on ? C.signal : "transparent", boxShadow: "none", color: on ? C.onSignal : "#DCE5EC" }}>
                      <span style={{ width: 24, height: 24, borderRadius: 7, background: on ? C.navy : "rgba(255,255,255,0.08)", border: on ? "none" : "1px solid rgba(255,255,255,0.14)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon size={14} color={on ? C.signal : C.onNavyMuted} /></span>
                      <span style={{ fontSize: 13, fontWeight: on ? 800 : 600 }}>{byId[id].label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
            {grouped.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.onNavyMuted, padding: 10 }}>No setting matches “{query}”.</div>}
          </div>
        </nav>
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 16, maxWidth: 1100 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, borderRadius: 14, padding: "14px 18px" }}>
            <span style={{ width: 44, height: 44, borderRadius: 12, background: C.signal, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><CurIcon size={21} color={C.onSignal} /></span>
            <div style={{ minWidth: 0 }}>
              <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: C.signal }}>{groupOf}</div>
              <div style={{ ...disp, fontSize: 20, fontWeight: 800, color: "#fff" }}>{current.label}</div>
              {curDesc && <div style={{ ...body, fontSize: 12.5, color: C.onNavyMuted }}>{curDesc}</div>}
            </div>
          </div>
          <div key={current.id} role="tabpanel" aria-label={current.label} style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>{current.render({ currentUser, onSessionExpired })}</div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- shell ---------------- */

// The side menu's order. A group (Products, Suppliers, Support, Financial) sits where its first page is in this list.
const NAV = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "orders", label: "Orders", icon: ShoppingBag },
  { id: "returns", label: "Returns", icon: RotateCcw },
  { id: "flagged", label: "Flagged Shipments", icon: AlertTriangle },
  { id: "allProducts", label: "All Products", icon: Package },
  { id: "moderation", label: "Moderation", icon: PackageSearch },
  { id: "vehicleData", label: "Vehicle Data", icon: Truck },
  { id: "categories", label: "Categories", icon: Layers },
  { id: "suppliers", label: "Suppliers", icon: Store },
  { id: "supplierMessages", label: "Supplier Messages", icon: MessageSquare },
  { id: "hubs", label: "Hubs", icon: Warehouse },
  { id: "deliveryRules", label: "Delivery Rules", icon: Globe },
  { id: "markets", label: "Countries & Currencies", icon: Globe },      // patch-countries-currencies
  { id: "paymentMethods", label: "Payment Methods", icon: CreditCard },
  { id: "paymentProviders", label: "Payment Providers", icon: Key },
  { id: "payouts", label: "Payouts", icon: Wallet },
  { id: "profits", label: "Profits", icon: TrendingUp },
  { id: "shippingCosts", label: "Shipping costs", icon: Truck },
  { id: "refunds", label: "Refunds", icon: Wallet },      // patch-refusal-requests
  { id: "pricing", label: "Pricing", icon: Calculator },
  { id: "tickets", label: "Support", icon: LifeBuoy },
  { id: "reviews", label: "Reviews", icon: Star },
  { id: "promoCodes", label: "Promo Codes", icon: Tag },
  { id: "settings", label: "Settings", icon: Settings },
];

// The sidebar entry for each group of pages (adminNav.js decides what is in a group; the pages themselves are unchanged).
const GROUP_ICONS = { "group:suppliers": Store, "group:products": Package, "group:support": LifeBuoy, "group:financial": Wallet };

// The side menu (design 3, "Gold menu"): the brand gold, the chosen item a tab in the page's color whose curved corners make it flow into the page.
// Collapsible to icons only (the name shows on hover).
const MENU = {
  bg: C.navy, text: C.onNavyMuted, strong: "#fff", soft: C.onNavyMuted, line: "rgba(255,255,255,0.12)", badge: C.signal, badgeText: C.onSignal,
  activeBg: C.navyDeep, activeText: "#fff", activeIcon: C.signal, expanded: 240, collapsed: 76,
};
// The menu's sections (a heading over each run of entries; a thin line when the menu is folded to icons).
const MENU_SECTIONS = {
  overview: "Operate", orders: "Operate", returns: "Operate", flagged: "Operate",
  "group:products": "Catalog", vehicleData: "Catalog", categories: "Catalog",
  "group:suppliers": "Network", hubs: "Network", deliveryRules: "Network",
  "group:financial": "Money & care", "group:support": "Money & care",
  settings: "System",
};
const entryId = (entry) => (entry.type === "group" ? entry.group.id : entry.page.id);
// The page: a light panel filling the space beside the menu (the chosen item flows into it), and everything in the page, the title too,
// in one rounded container inside the panel, with space around it.
const PANEL = { bg: C.canvas, inset: 0, boxRadius: 0 };
// patch-admin-badge-pulse: a red ring that grows and fades around the number (off for people who ask for less motion)
const BADGE_PULSE_CSS = "@keyframes leapBadgePulse{0%{box-shadow:0 0 0 0 rgba(229,72,77,.75)}70%{box-shadow:0 0 0 8px rgba(229,72,77,0)}100%{box-shadow:0 0 0 0 rgba(229,72,77,0)}}.leap-badge-pulse{animation:leapBadgePulse 1.6s ease-out infinite}@media (prefers-reduced-motion: reduce){.leap-badge-pulse{animation:none}}";
const MENU_CSS = `
.leap-menu-item:hover:not([aria-current="page"]) { background: rgba(255, 255, 255, 0.22) !important; }
.leap-menu-item:focus-visible { outline: 2px solid ${C.signal}; outline-offset: -2px; }
.leap-menu-item:hover:not([aria-current="page"]) { color: #fff !important; }
.leap-menu-box::-webkit-scrollbar { display: none; }
.leap-menu-curve { display: none; position: absolute; right: 0; width: 20px; height: 20px; pointer-events: none; clip-path: inset(0); }
.leap-menu-curve.top { bottom: 100%; border-bottom-right-radius: 20px; box-shadow: 10px 10px 0 10px ${MENU.activeBg}; }
.leap-menu-curve.bottom { top: 100%; border-top-right-radius: 20px; box-shadow: 10px -10px 0 10px ${MENU.activeBg}; }
.leap-menu-tip { display: none; position: absolute; left: calc(100% + 6px); top: 50%; transform: translateY(-50%); height: 30px; padding: 0 10px; border-radius: 8px;
  background: ${C.ink}; color: #fff; font-size: 12px; font-weight: 700; align-items: center; white-space: nowrap; box-shadow: 0 4px 12px rgba(0,0,0,0.18); z-index: 50; }
.leap-menu-item:hover .leap-menu-tip, .leap-menu-item:focus-visible .leap-menu-tip { display: flex; }
`;
// Every page: focus rings, tick boxes and selection in the LEAP colours (patch-admin-all-pages).
const PAGE_CSS = `
input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):focus, select:focus, textarea:focus { outline: none; border-color: ${C.torque} !important; box-shadow: 0 0 0 3px ${C.torqueBg}; }
button:focus-visible, a:focus-visible { outline: 2px solid ${C.torque}; outline-offset: 2px; }
input[type=checkbox], input[type=radio], input[type=range] { accent-color: ${C.navy}; }
::selection { background: ${C.goldTint}; color: ${C.ink}; }
table th { background: ${C.surfaceHigh}; }
[data-leap-header] input::placeholder { color: ${C.onNavyMuted}; }
[data-leap-page] input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]):not([data-leap-plain]), [data-leap-page] select, [data-leap-page] textarea {
  border-radius: 10px !important; border-color: ${C.lineStrong} !important; font-family: 'Manrope', sans-serif; color: ${C.ink}; background-color: #fff;
}
[data-leap-page] input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]):not([data-leap-plain]), [data-leap-page] select { min-height: 38px; box-sizing: border-box; }
[data-leap-page] input::placeholder, [data-leap-page] textarea::placeholder { color: #8A93A0; }
[data-leap-page] select { cursor: pointer; }
[data-leap-page] button { font-family: 'Manrope', sans-serif; transition: background-color 150ms ease, box-shadow 150ms ease, transform 60ms ease, border-color 150ms ease; }
[data-leap-page] button:not(:disabled):active { transform: translateY(1px); }
[data-leap-page] button:disabled { cursor: not-allowed !important; }
[data-leap-page] tbody tr { transition: background-color 120ms ease; }
[data-leap-page] tbody tr:hover > td { background: #FDF8EA; }
[data-leap-page] table td { font-variant-numeric: tabular-nums; }
[data-leap-page] h1, [data-leap-page] h2, [data-leap-page] h3 { font-family: 'Manrope', sans-serif; letter-spacing: -0.01em; }
[data-leap-page] ::-webkit-scrollbar { width: 10px; height: 10px; }
[data-leap-page] ::-webkit-scrollbar-thumb { background: #C9D1DA; border-radius: 999px; border: 2px solid ${C.canvas}; }
/* every table (patch-admin-tables): light header band, roomy rows, soft stripes, gold hover, a clear empty state */
[data-leap-page] table { border-collapse: separate !important; border-spacing: 0 !important; font-family: 'Manrope', sans-serif; }
[data-leap-page] th { background: #F6F8FA !important; color: #5B6472 !important; font-family: 'Manrope', sans-serif !important; font-size: 11px !important; font-weight: 800 !important; letter-spacing: 0.08em !important; text-transform: uppercase !important; padding: 13px 18px !important; border-bottom: 1px solid ${C.line} !important; white-space: nowrap; vertical-align: middle; }
[data-leap-page] thead tr:first-child th:first-child { border-top-left-radius: 0; }
[data-leap-page] tbody td { padding: 15px 18px !important; border-bottom: 1px solid #EEF0F3 !important; vertical-align: middle !important; line-height: 1.45; }
[data-leap-page] tbody tr:last-child > td { border-bottom: none !important; }
[data-leap-page] tbody tr:nth-child(even):not([style*="background"]) > td { background: #FBFCFD; }
[data-leap-page] tbody tr[style*="background"] > td { background: transparent; }
[data-leap-page] tbody tr:hover > td { background: #FDF6E3 !important; }
[data-leap-page] tbody tr[aria-selected="true"] > td { background: ${C.goldTint} !important; }
[data-leap-page] tbody tr > td:first-child { font-weight: 700; }
[data-leap-page] tbody tr > td:first-child:has(> input[type=checkbox]) { width: 44px; }
[data-leap-page] tbody td[colspan]:only-child:not(:has(*)) { padding: 48px 18px 44px !important; text-align: center !important; color: ${C.muted} !important; font-size: 13.5px !important; font-weight: 600 !important; background: #fff !important; }
[data-leap-page] tbody td[colspan]:only-child:not(:has(*))::before { content: ""; display: block; width: 44px; height: 44px; margin: 0 auto 12px; border-radius: 12px; background: #F1F4F7 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23636B78' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M22 12h-6l-2 3h-4l-2-3H2'/%3E%3Cpath d='M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z'/%3E%3C/svg%3E") center / 20px no-repeat; }
[data-leap-page] tbody td[style*="text-align: right"], [data-leap-page] th[style*="text-align: right"] { white-space: nowrap; }
/* tabs and switches inside a page (patch-admin-page-tabs): a grey track, the chosen one a raised white segment */
[data-leap-page] [data-leap-segments] { display: inline-flex !important; flex-wrap: wrap; align-items: center; gap: 2px !important; padding: 4px !important; background: #EEF1F4 !important; border: 1px solid ${C.line} !important; border-radius: 12px !important; box-shadow: inset 0 1px 2px rgba(11,49,70,0.05) !important; width: fit-content; max-width: 100%; }
[data-leap-page] [data-leap-segments] > button { display: inline-flex !important; align-items: center; gap: 6px; height: 34px !important; border: none !important; background: transparent !important; padding: 0 16px !important; margin: 0 !important; border-radius: 9px !important; font-family: 'Manrope', sans-serif !important; font-size: 13px !important; font-weight: 700 !important; box-shadow: none !important; cursor: pointer; white-space: nowrap; }
[data-leap-page] [data-leap-segments] > button:not([aria-selected="true"]):not([aria-pressed="true"]) { color: #5B6472; }
[data-leap-page] [data-leap-segments] > button:hover:not([aria-selected="true"]):not([aria-pressed="true"]) { background: rgba(255,255,255,0.65) !important; color: ${C.ink}; }
[data-leap-page] [data-leap-segments] > button[aria-selected="true"], [data-leap-page] [data-leap-segments] > button[aria-pressed="true"] { background: #fff !important; color: ${C.navy} !important; box-shadow: 0 1px 2px rgba(11,49,70,0.14), 0 3px 8px rgba(11,49,70,0.08) !important; }
[data-leap-page] tbody td button svg, [data-leap-page] tbody td a svg { vertical-align: middle; }
`;
const menuInitials = (user) => (user.name || user.email || "A").split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "A";

function AdminDashboardShell({ currentUser, onLogout }) {
  const hasAccess = (id) => currentUser.isOwner || currentUser.allowedPages === 'all' || (currentUser.allowedPages || []).includes(id);
  const [page, setPage] = useState(() => {
    if (hasAccess('overview')) return 'overview';
    const firstAllowed = NAV.find((n) => hasAccess(n.id));
    return firstAllowed ? firstAllowed.id : 'overview';
  });
  const [openOrder, setOpenOrder] = useState(null);
  const [openTicket, setOpenTicket] = useState(null);
  const [messageSupplier, setMessageSupplier] = useState(null); // {supplierId, supplierName} -- confirmed with the person, for the order detail page's "Message supplier(s)" action
  const [openCase, setOpenCase] = useState(null);
  // Real supplier detail deep-link (new) -- lifted to the shell the
  // same way orders/tickets/cases already are, so GlobalSearch's
  // supplier results (and a real row-click on SuppliersPage itself)
  // can navigate directly to one specific supplier, not just the
  // whole Suppliers list page.
  const [openSupplier, setOpenSupplier] = useState(null);
  const [flaggedCount, setFlaggedCount] = useState(0);
  const [navCounts, setNavCounts] = useState(null);      // what is waiting, per page (GET /admin-counts)
  // The tab each group was last on (clicking the group in the sidebar returns to it). Kept up to date by ANY navigation: the sidebar, a tab, the bell, search, a link.
  const [lastTabByGroup, setLastTabByGroup] = useState({});
  const [productsView, setProductsView] = useState("all");
  // The side menu can be collapsed to icons only; the choice is remembered in this browser.
  const [menuCollapsed, setMenuCollapsed] = useState(() => { try { return localStorage.getItem("leap_admin_menu_collapsed") === "1"; } catch { return false; } });
  const toggleMenu = () => setMenuCollapsed((v) => { const next = !v; try { localStorage.setItem("leap_admin_menu_collapsed", next ? "1" : "0"); } catch { /* not kept: fine */ } return next; });      // Products > All products | Live products | Hidden products | Product requirements (one page, four tabs)
  useEffect(() => {
    const group = groupOfPage(page);
    if (group) setLastTabByGroup((previous) => (previous[group.id] === page ? previous : { ...previous, [group.id]: page }));
  }, [page]);
  // Real notification bell (new) -- closes a real gap: the Bell icon
  // in TopBar was 100% decorative before this, no badge, no click
  // handler, nothing. Reuses the SAME real aggregate counts the
  // Overview page already computes (GET /overview) -- no new backend
  // endpoint needed, since pendingSuppliers/openDisputes/
  // pendingModeration/openTickets were already real and already
  // correct, just never surfaced anywhere except that one page.
  const [pendingCounts, setPendingCounts] = useState({ pendingSuppliers: 0, openDisputes: 0, pendingModeration: 0, openTickets: 0, shippingCostsWaiting: 0 });

  // patch-admin-launch-ready-2: the flagged number comes with the side-menu counts (the same count, one query) instead of the whole flagged list with its
  // photos every 5 seconds on every page; and the bell's numbers (GET /overview) are read only by admins who have the Overview, so a team
  // member without it is not refused twice every 5 seconds (each refusal was written to the security log).
  useEffect(() => { if (navCounts && navCounts.flagged !== null && navCounts.flagged !== undefined) setFlaggedCount(Number(navCounts.flagged) || 0); }, [navCounts]);
  const mayOverview = hasAccess('overview');
  useEffect(() => {
    fetchAdminCounts(getStoredToken()).then((c) => setNavCounts((cur) => (sameData(cur, c) ? cur : c))).catch(() => {});      // the side menu's numbers
    if (mayOverview) fetchOverview(getStoredToken())
      .then((data) => setPendingCounts({
        pendingSuppliers: data.pendingSuppliers, openDisputes: data.openDisputes,
        pendingModeration: data.pendingModeration, openTickets: data.openTickets, shippingCostsWaiting: data.shippingCostsWaiting || 0, shippingCostsOrderId: data.shippingCostsOrderId || null,
      }))
      .catch(() => {}); // non-critical -- the bell badge just stays at 0 rather than breaking the shell
  }, [page]); // refetch whenever navigating, so acting on something reflects in the badge soon after
  // the side menu's numbers (and the group tabs'), every few seconds
  useAutoRefresh(() => fetchAdminCounts(getStoredToken()).then((c) => setNavCounts((cur) => (sameData(cur, c) ? cur : c))));
  // The sidebar badges (flagged shipments, pending suppliers, disputes, moderation, tickets) follow the platform by themselves.
  useAutoRefresh(() => Promise.all([      // patch-admin-launch-ready-2: flagged comes with the side-menu counts above
    !mayOverview ? null : fetchOverview(getStoredToken()).then((data) => setPendingCounts({ pendingSuppliers: data.pendingSuppliers, openDisputes: data.openDisputes, pendingModeration: data.pendingModeration, openTickets: data.openTickets, shippingCostsWaiting: data.shippingCostsWaiting || 0, shippingCostsOrderId: data.shippingCostsOrderId || null })),
  ]));

  let content;
  if (openOrder) content = <OrderDetailPage orderId={openOrder} onBack={() => setOpenOrder(null)} onSessionExpired={onLogout}
    onOpenTicket={(ticketId) => { setOpenOrder(null); setOpenTicket(ticketId); }}
    onOpenSupplierMessages={(supplierId, supplierName) => { setOpenOrder(null); setMessageSupplier({ supplierId, supplierName }); setPage("supplierMessages"); }}
    onOpenShippingCosts={() => { setOpenOrder(null); setPage("shippingCosts"); }}
  />;
  else if (openTicket) content = <TicketDetailPage ticketId={openTicket} onBack={() => setOpenTicket(null)} onSessionExpired={onLogout} />;
  else if (openCase) content = <ReturnCaseDetailPage caseId={openCase} onBack={() => setOpenCase(null)} onSessionExpired={onLogout} />;
  else if (openSupplier) content = <SupplierDetailPage supplierId={openSupplier} onBack={() => setOpenSupplier(null)} onSessionExpired={onLogout} />;
  else if (page === "overview") content = <OverviewPage onSessionExpired={onLogout} />;
  else if (page === "orders") content = <OrdersPage onOpenOrder={setOpenOrder} onSessionExpired={onLogout} />;
  else if (page === "suppliers") content = <SuppliersPage onOpenSupplier={setOpenSupplier} onSessionExpired={onLogout} />;
  else if (page === "moderation") content = <ModerationPage onSessionExpired={onLogout} />;
  else if (page === "allProducts") content = <AllProductsPage view={productsView} onSessionExpired={onLogout} />;
  else if (page === "returns") content = <ReturnsPage onOpenCase={setOpenCase} onSessionExpired={onLogout} />;
  else if (page === "vehicleData") content = <VehicleDataPage onSessionExpired={onLogout} />;
  else if (page === "deliveryRules") content = <DeliveryRulesPage onSessionExpired={onLogout} />;
  else if (page === "categories") content = <CategoriesPage onSessionExpired={onLogout} />;
  else if (page === "supplierMessages") content = <SupplierMessagesPage onSessionExpired={onLogout} initialSupplier={messageSupplier} />;
  else if (page === "promoCodes") content = <PromoCodesPage onSessionExpired={onLogout} />;
  else if (page === "hubs") content = <HubsPage onSessionExpired={onLogout} />;
  else if (page === "pricing") content = <PricingPage onSessionExpired={onLogout} />;
  else if (page === "paymentMethods") content = <PaymentMethodsPage onSessionExpired={onLogout} />;
  else if (page === "markets") content = <MarketsPage onSessionExpired={onLogout} TopBar={TopBar} />;      // patch-countries-currencies
  else if (page === "paymentProviders") content = <PaymentProvidersPage onSessionExpired={onLogout} />;
  else if (page === "flagged") content = <FlaggedShipmentsPage onOpenOrder={setOpenOrder} onSessionExpired={onLogout} onCountChange={setFlaggedCount} />;
  else if (page === "payouts") content = <PayoutsPage onSessionExpired={onLogout} />;
  else if (page === "profits") content = <div><TopBar title="Profits" subtitle="What Leap keeps after paying the suppliers. A part of an order counts once its return window ends, when the money is final." /><ProfitsPanel onSessionExpired={onLogout} /></div>;
  else if (page === "refunds") content = <div><TopBar title="Refunds" subtitle="Every refund in one list: download the bank file once a day, send it to the payment provider, then mark what was paid." /><RefundsPanel onSessionExpired={onLogout} onOpenOrder={(id) => setOpenOrder(id)} /></div>;      // patch-refusal-requests
  else if (page === "shippingCosts") content = <div><TopBar title="Shipping costs" subtitle="What every parcel really cost to ship, as the hubs entered it, against the shipping inside its prices. Only admins see these amounts." /><ShippingCostsPanel onSessionExpired={onLogout} /></div>;
  else if (page === "reviews") content = <ReviewsPage onSessionExpired={onLogout} />;
  else if (page === "tickets") content = <TicketsPage onOpenTicket={setOpenTicket} onSessionExpired={onLogout} />;
  else if (page === "settings") content = <SettingsPage currentUser={currentUser} onSessionExpired={onLogout} />;

  // The sub-tabs of the current page's group, only the pages this admin may open, and not while an order / ticket / case / supplier detail is showing.
  const tabGroup = !openOrder && !openTicket && !openCase && !openSupplier ? groupOfPage(page) : null;
  const tabIds = tabGroup ? accessibleChildren(tabGroup, hasAccess) : [];
  // The tabs under every page's header: its group's pages; Products: All products, Moderation, Live products, Hidden products, Product requirements
  // (the "All products" page shows four of them); a page outside any group: one tab, its own name (a page with tabs of its own shows those instead).
  const detailOpen = Boolean(openOrder || openTicket || openCase || openSupplier);
  let pageTabs = null;
  if (!detailOpen && tabGroup && tabGroup.id === "group:products") {
    const canAll = hasAccess("allProducts");
    const list = [];
    if (canAll) list.push({ id: "allProducts", label: "All products" });
    if (hasAccess("moderation")) list.push({ id: "moderation", label: "Moderation" });
    if (canAll) list.push({ id: "allProducts:live", label: "Live products" }, { id: "allProducts:hidden", label: "Hidden products" }, { id: "allProducts:requirements", label: "Product requirements" });
    pageTabs = { label: tabGroup.label, tabs: list, activeId: page === "allProducts" && productsView !== "all" ? `allProducts:${productsView}` : page,
      onSelect: (id) => { const [p, v] = id.split(":"); setPage(p); if (p === "allProducts") setProductsView(v || "all"); setMessageSupplier(null); } };
  } else if (!detailOpen && tabGroup) {
    pageTabs = { label: tabGroup.label, tabs: tabIds.map((id) => ({ id, label: TAB_LABELS[id], ...tabBadge(navCounts, id, { flaggedCount }) })), activeId: page, onSelect: (id) => { setPage(id); setMessageSupplier(null); } };
  } else if (!detailOpen) {
    const own = NAV.find((n) => n.id === page);
    if (own) pageTabs = { label: own.label, tabs: [{ id: page, label: own.label }], activeId: page, onSelect: () => {}, single: true };
  }

  // the side menu's highlight slides to the item clicked, and the new page fades in
  const menuBoxRef = useRef(null);
  const pageBoxRef = useRef(null);
  const menuMark = useSlidingMark(menuBoxRef, '.leap-menu-item[aria-current="page"]', [page, Boolean(openOrder), Boolean(openTicket), Boolean(openCase), menuCollapsed]);
  const menuSlides = Boolean(menuMark && menuMark.h);
  const shownPage = useRef(null);
  const pageKey = `${page}|${Boolean(openOrder)}|${Boolean(openTicket)}|${Boolean(openCase)}|${Boolean(openSupplier)}`;
  useLayoutEffect(() => {
    const was = shownPage.current;
    shownPage.current = pageKey;
    if (was === null || was === pageKey || lessMotion() || !pageBoxRef.current || typeof pageBoxRef.current.animate !== "function") return;
    pageBoxRef.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: "ease-out" });
  }, [pageKey]);

  return (
    <CurrentUserContext.Provider value={currentUser}>
    <NavigationContext.Provider value={{
      onOpenOrder: setOpenOrder,
      onOpenTicket: setOpenTicket,
      onOpenCase: setOpenCase,
      onOpenSupplier: setOpenSupplier,
      onNavigateToPage: (p) => { setPage(p); setOpenOrder(null); setOpenTicket(null); setOpenCase(null); setOpenSupplier(null); setMessageSupplier(null); },
      pendingCounts,
      flaggedCount,
      navCounts,      // patch-admin-changes-waiting: the side-menu counts (supplier changes waiting) for the Overview and the bell
      refreshCounts: () => fetchAdminCounts(getStoredToken()).then((c) => setNavCounts(c)).catch(() => {}),      // patch-admin-supply-offers: after Mark handled
    }}>
    <div style={{ display: "flex", height: "100%", minHeight: 700, background: MENU.bg, ...body }}>
      <style>{FONT_IMPORT}</style>
      <style>{`tbody tr:hover { background: ${C.surfaceHigh}; }`}</style>
      <style>{PAGE_CSS}</style>
      <style>{MENU_CSS}</style>
      <style>{BADGE_PULSE_CSS}</style>
      {/* the menu stays in view while a long page scrolls, so the name and Log out at its bottom are always there */}
      <nav aria-label="Main menu" style={{ width: menuCollapsed ? MENU.collapsed : MENU.expanded, transition: "width 160ms ease", background: MENU.bg, display: "flex", flexDirection: "column", flexShrink: 0, position: "sticky", top: 0, height: "100vh", minHeight: 600, alignSelf: "flex-start", zIndex: 5 }}>
        <div style={menuCollapsed ? { display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: "16px 0 10px" } : { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "16px 12px 10px 18px" }}>
          {/* the company: logo, name, and which portal this is */}
          {menuCollapsed
            ? <BrandLogo size={36} label={"Leap Auto Parts"} />
            : <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                <BrandLogo size={36} />
                <div style={{ minWidth: 0, lineHeight: 1.15 }}>
                  <div style={{ ...body, fontSize: 14.5, fontWeight: 800, color: MENU.strong, whiteSpace: "nowrap" }}>Leap Auto Parts</div>
                  <div style={{ ...body, fontSize: 10.5, fontWeight: 800, color: C.signal, marginTop: 3, letterSpacing: "0.1em", textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{"Admin portal"}</div>
                </div>
              </div>}
          <button type="button" onClick={toggleMenu} aria-label={menuCollapsed ? "Expand the menu" : "Collapse the menu"} aria-expanded={!menuCollapsed} title={menuCollapsed ? "Expand the menu" : "Collapse the menu"}
            style={{ width: 36, height: 36, borderRadius: 10, border: `1px solid ${MENU.line}`, background: "transparent", color: MENU.text, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}>
            {menuCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
        <div ref={menuBoxRef} className="leap-menu-box" style={{ flex: 1, padding: "6px 12px", position: "relative", overflowY: "auto", overflowX: "hidden", scrollbarWidth: "none", msOverflowStyle: "none" }}>
          {/* the chosen item's background (with its curved corners): one shape that slides to the item clicked (drawn first, so the items sit on it) */}
          {menuMark && (
            <span aria-hidden="true" data-testid="menu-highlight" style={{
              position: "absolute", left: menuMark.x, right: 12, top: 0, height: menuMark.h, transform: `translateY(${menuMark.y}px)`, pointerEvents: "none",
              background: MENU.activeBg, borderRadius: 8, boxShadow: `inset 4px 0 0 ${C.signal}`, transition: menuMark.anim ? `transform ${SLIDE_MS}ms ${SLIDE_EASE}` : "none",
            }}>
              <span className="leap-menu-curve top" />
              <span className="leap-menu-curve bottom" />
            </span>
          )}
          {sidebarEntries(NAV, hasAccess).map((entry, entryIndex, allEntries) => {
            // A group (Suppliers, Products, Support, Financial) is ONE sidebar entry; everything else is a page, as before.
            const isGroup = entry.type === "group";
            const n = isGroup ? { id: entry.group.id, label: entry.group.label, icon: GROUP_ICONS[entry.group.id] } : entry.page;
            const Icon = n.icon;
            const active = (isGroup ? entry.group.children.includes(page) : page === n.id) && !openOrder && !openTicket && !openCase;
            const open = () => {
              setPage(isGroup ? landingPage(entry.group, hasAccess, lastTabByGroup[entry.group.id]) : n.id);
              setOpenOrder(null); setOpenTicket(null); setOpenCase(null); setOpenSupplier(null); setMessageSupplier(null);
            };
            // the number: what is waiting on this page, or (a group) on its pages this admin may open; red when it holds something up
            const badge = menuBadge(navCounts, isGroup ? accessibleChildren(entry.group, hasAccess) : [n.id], { flaggedCount });
            const section = MENU_SECTIONS[n.id];
            const newSection = section && (entryIndex === 0 || MENU_SECTIONS[entryId(allEntries[entryIndex - 1])] !== section);
            const sectionHead = !newSection ? null : menuCollapsed
              ? (entryIndex > 0 ? <div key={`section:${section}`} aria-hidden="true" style={{ height: 1, background: MENU.line, margin: "8px 10px" }} /> : null)
              : <div key={`section:${section}`} style={{ ...body, padding: entryIndex === 0 ? "4px 10px 6px" : "14px 10px 6px", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: MENU.soft }}>{section}</div>;
            const count = badge.count;
            return [sectionHead, (
              <button key={n.id} onClick={open} className="leap-menu-item" aria-current={active ? "page" : undefined} aria-label={menuCollapsed ? n.label : undefined} style={{
                position: "relative", width: "100%", display: "flex", alignItems: "center", justifyContent: menuCollapsed ? "center" : "flex-start", gap: 12, height: 40,
                padding: menuCollapsed ? 0 : "0 10px", margin: "1px 0", borderRadius: 8, border: "none", cursor: "pointer", textAlign: "left",
                background: active && !menuSlides ? MENU.activeBg : "transparent", boxShadow: active && !menuSlides ? `inset 4px 0 0 ${C.signal}` : "none", color: active ? MENU.activeText : MENU.text, transition: "color 200ms ease",
              }}>
                {/* the curved corners above and below the chosen item: it flows into the page (drawn by the sliding shape once it is in place) */}
                {active && !menuSlides && <span aria-hidden="true" className="leap-menu-curve top" />}
                {active && !menuSlides && <span aria-hidden="true" className="leap-menu-curve bottom" />}
                <span style={{ display: "inline-flex", color: active ? MENU.activeIcon : "inherit", position: "relative" }}>
                  <Icon size={18} />
                  {menuCollapsed && count > 0 && <span className={badge.pulse ? "leap-badge-pulse" : undefined} style={{ position: "absolute", top: -7, right: -10, minWidth: 16, height: 16, borderRadius: 999, background: badge.red ? C.red : MENU.badge, color: badge.red ? "#fff" : MENU.badgeText, fontSize: 10, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px", boxSizing: "border-box" }}>{count}</span>}
                </span>
                {!menuCollapsed && <span style={{ ...body, fontSize: 13, fontWeight: active ? 700 : 500, flex: 1, whiteSpace: "nowrap" }}>{n.label}</span>}
                {!menuCollapsed && count > 0 && (
                  <span title={badge.tip} aria-label={badge.tip} className={badge.pulse ? "leap-badge-pulse" : undefined} style={{ ...body, fontSize: 10.5, fontWeight: 800, color: badge.red ? "#fff" : MENU.badgeText, background: badge.red ? C.red : MENU.badge, borderRadius: 10, padding: "1px 7px", minWidth: 18, textAlign: "center" }}>
                    {count}
                  </span>
                )}
                {menuCollapsed && <span role="tooltip" className="leap-menu-tip">{badge.tip ? `${n.label} · ${badge.tip}` : n.label}</span>}
              </button>
            )];
          })}
        </div>
        {menuCollapsed ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: "14px 0", borderTop: `1px solid ${MENU.line}` }}>
            <span title={currentUser.name || currentUser.email} style={{ width: 36, height: 36, borderRadius: "50%", background: MENU.activeBg, color: C.signal, display: "flex", alignItems: "center", justifyContent: "center", ...body, fontSize: 12, fontWeight: 800 }}>{menuInitials(currentUser)}</span>
            <button type="button" onClick={onLogout} aria-label="Log out" title="Log out" style={{ width: 36, height: 36, borderRadius: 10, border: `1px solid ${MENU.line}`, background: "transparent", color: MENU.text, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <div style={{ padding: "12px 16px 14px 24px", borderTop: `1px solid ${MENU.line}` }}>
            <div style={{ ...body, fontSize: 12.5, color: MENU.strong, fontWeight: 700, marginBottom: 2 }}>{currentUser.name || currentUser.email}</div>
            <div style={{ ...body, fontSize: 11, color: MENU.soft, marginBottom: 10 }}>{currentUser.email}</div>
            <button onClick={onLogout} style={{
              width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, height: 36,
              borderRadius: 10, border: `1px solid ${MENU.line}`, background: "transparent", color: MENU.text, fontSize: 12, fontWeight: 700, cursor: "pointer",
            }}>
              <LogOut size={13} /> Log out
            </button>
          </div>
        )}
      </nav>
      <main style={{ flex: 1, minWidth: 0, display: "flex", background: PANEL.bg }}>
        <div style={{ flex: 1, minWidth: 0, overflowY: "auto", padding: PANEL.inset }}>
          <div ref={pageBoxRef} data-leap-page="" style={{ minHeight: "100%", boxSizing: "border-box", background: C.canvas, border: `1px solid ${C.line}`, borderRadius: PANEL.boxRadius, overflow: "hidden", borderWidth: PANEL.inset ? 1 : 0 }}>
            {/* the group's tabs go to the page's header, which shows them UNDER the title (the common page design) */}
            <PageTabsContext.Provider value={pageTabs}>
              {content}
            </PageTabsContext.Provider>
          </div>
        </div>
      </main>
    </div>
    </NavigationContext.Provider>
    </CurrentUserContext.Provider>
  );
}

/**
 * Auth gate — checks for a saved session on load (verifying the token is
 * still valid via GET /auth/me, not just trusting whatever's in
 * localStorage), shows LoginPage if not authenticated or not an admin
 * role, otherwise renders the real dashboard.
 */
export default function LeapAdminApp() {
  const [authState, setAuthState] = useState({ status: "checking", user: null });

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthState({ status: "loggedOut", user: null });
      return;
    }
    getCurrentUser(token)
      .then((user) => setAuthState({ status: "loggedIn", user }))
      .catch(() => {
        // Saved token is expired/invalid — don't leave the app stuck
        // thinking it's logged in when every real request would 401.
        clearToken();
        setAuthState({ status: "loggedOut", user: null });
      });
  }, []);

  const handleLoginSuccess = (token, user) => {
    saveToken(token);
    setAuthState({ status: "loggedIn", user });
  };

  const handleLogout = () => {
    clearToken();
    setAuthState({ status: "loggedOut", user: null });
  };

  if (authState.status === "checking") {
    return (
      <>
        <style>{FONT_IMPORT}</style>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 700, ...body, color: "#6B7280", fontSize: 13 }}>
          Checking session…
        </div>
      </>
    );
  }
  if (authState.status === "loggedOut") {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }
  // patch-portal-password: a temporary password (first-run.js, or reset by an admin): choose your own before anything else
  if (authState.user.mustChangePassword) {
    return <NewPassword token={getStoredToken()} lang="en" onLogout={handleLogout}
      onDone={(token) => { saveToken(token); getCurrentUser(token).then((user) => setAuthState({ status: "loggedIn", user })).catch(handleLogout); }} />;
  }
  // patch-portals-mfa: two-step sign-in is required for admins; until it is on, only the setup
  if (needsTwoStepSetup(authState.user)) {
    return <TwoStepSetup token={getStoredToken()} lang="en" onLogout={handleLogout}
      onDone={() => getCurrentUser(getStoredToken()).then((user) => setAuthState({ status: "loggedIn", user })).catch(handleLogout)} />;
  }
  return <AdminDashboardShell currentUser={authState.user} onLogout={handleLogout} />;
}
