import React, { useState, useEffect, useRef } from "react";
// LEAP portals design, the same as the admin portal (patch-portals-redesign)
import {
  PackageCheck, LogOut, ChevronLeft, Camera, X, AlertTriangle,
  PackageOpen, Search as SearchIcon, ClipboardCheck, PackagePlus, Truck, Inbox,
} from "lucide-react";
import {
  getStoredToken, saveToken, clearToken, getCurrentUser, SessionExpiredError,
  fetchMyShipments, fetchMyShipmentById, recordShipmentEvent, uploadEvidencePhoto, confirmDelivery,
} from "./auth";
import LoginPage from "./LoginPage";
import { TwoStepSetup, needsTwoStepSetup, TwoStepSecurityCard } from "./TwoStep";      // patch-portals-mfa      // patch-two-step-help: TwoStepSecurityCard
import { ShipMethodTag, ShipMethodBanner, fastWaiting, shipText } from "./ShipMethod";      // patch-fast-delivery-screens
import { HubMenu, HubBoard, HubStepBar, HubEmptyPane, useHubShipments, menuCounts, shipmentIdFromScan } from "./HubWorkspace";      // the new frame: side menu, Board, Shipments workbench
import ChangePasswordPage from "./ChangePasswordPage";
import HubPayments from "./HubPayments";      // patch-shippers: Settings > Payments (what Leap owes this hub)
import { HubProfilePhoto, PersonLine } from "./HubProfile";      // patch-flags-simple
import HubReturns, { useIncomingReturns } from "./HubReturns";
import { useHubConversations } from "./HubConversations";      // patch-returns-conversations      // returned parts coming to this hub (patch-returns-flow)
import { HubContext, useHub } from "./hubContext";
import { API_BASE_URL as SOUND_API } from "./auth";
import { useSoundSetting, useNotifySound, SoundSwitchRow } from "./notifySound";      // patch-notify-sound
import { LangContext, useLang } from "./langContext";
import InspectionList, { InspectionMissing } from "./InspectionList";      // the inspection list while inspecting (migration 129)
import AddressLabelButtons from "./AddressLabelButtons";      // print / download the delivery address label (the same PDF as the hub app)
import DeliveryStatusCard from "./DeliveryStatusCard";      // after shipping: on its way, then Delivered (confirmed only with the buyer's code)
import SupplierLabelTick from "./SupplierLabelTick";      // at "Packed": the supplier's label is removed or covered
import UploadDonut from "./UploadDonut";      // patch-hub-checkout-fixes: the donut while a photo is sent
import ShippingCostCard from "./ShippingCostCard";      // the Shipping cost step before "Shipped to buyer" (migration 127)
import { useScreen, HubTabBar, HubRail, HubMore, HubBoardPhone, HUB_PHONE_CSS } from "./HubMobile";
import { parcelFill, parcelTone, parcelNote, pillStatus, SELECTED_RING } from "./parcelColor";      // patch-hub-family-green: parcelNote, pillStatus      // patch-hub-parcel-colours
import HubScanner, { CameraButton, canUseCamera } from "./HubScanner";      // patch-hub-camera-scan      // patch-hub-mobile-tablet: phone and tablet

// The LEAP portals design (patch-portals-redesign): the same navy, gold and fonts as the admin and supplier portals.
const C = {
  ink: "#14171C", canvas: "#F5F6F8", card: "#FFFFFF", line: "#E4E6EA",
  signal: "#F9B317", onSignal: "#0B3146", navy: "#0B3146", navyDeep: "#07202F", navySoft: "#1F5574", onNavyMuted: "#9FB4C3",
  torque: "#2A5FD9", gauge: "#1E9D6B", amber: "#B9791F", red: "#C0362C",
  muted: "#636B78", gaugeBg: "#E3F4EC", amberBg: "#FBF0DC", torqueBg: "#E6EDFC", redBg: "#FAE6E4",
  gaugeInk: "#13714B", amberInk: "#8A5A12", torqueInk: "#2350B8", redInk: "#A82E25",
};
const disp = { fontFamily: "'Manrope', 'Noto Sans SC', sans-serif" };
const body = { fontFamily: "'Manrope', 'Noto Sans SC', sans-serif" };
const HUB_FONT_BASE = `${(import.meta.env.VITE_API_BASE_URL || "http://localhost:4000").replace(/\/+$/, "")}/fonts`;      // patch-fonts-self-hosted: from the API, not Google (blocked in China)
const HUB_CSS = `@import url('${HUB_FONT_BASE}/css2?family=Manrope:wght@400;500;600;700;800&family=Noto+Sans+SC:wght@400;500;700;900&family=JetBrains+Mono:wght@500;700&display=swap');

input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):focus, select:focus, textarea:focus { outline: none; border-color: #2A5FD9 !important; box-shadow: 0 0 0 3px #E6EDFC; }
button:focus-visible, a:focus-visible { outline: 2px solid #2A5FD9; outline-offset: 2px; }
input[type=checkbox], input[type=radio], input[type=range] { accent-color: #0B3146; }
::selection { background: #FDF3D8; color: #14171C; }
[data-leap-header] input::placeholder { color: #9FB4C3; }
[data-leap-page] input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]):not([data-leap-plain]), [data-leap-page] select, [data-leap-page] textarea { border-radius: 10px !important; border-color: #CFD4DB !important; color: #14171C; background-color: #fff; }
[data-leap-page] input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]):not([data-leap-plain]), [data-leap-page] select { min-height: 38px; box-sizing: border-box; }
[data-leap-page] input::placeholder, [data-leap-page] textarea::placeholder { color: #8A93A0; }
[data-leap-page] select { cursor: pointer; }
[data-leap-page] button { transition: background-color 150ms ease, box-shadow 150ms ease, transform 60ms ease, border-color 150ms ease; }
[data-leap-page] button:not(:disabled):active { transform: translateY(1px); }
[data-leap-page] button:disabled { cursor: not-allowed !important; }
[data-leap-page] ::-webkit-scrollbar { width: 10px; height: 10px; }
[data-leap-page] ::-webkit-scrollbar-thumb { background: #C9D1DA; border-radius: 999px; border: 2px solid #F5F6F8; }
[data-leap-page] table { border-collapse: separate !important; border-spacing: 0 !important; }
[data-leap-page] th { background: #F6F8FA !important; color: #5B6472 !important; font-size: 11px !important; font-weight: 800 !important; letter-spacing: 0.08em !important; text-transform: uppercase !important; padding: 13px 18px !important; border-bottom: 1px solid #E4E6EA !important; white-space: nowrap; vertical-align: middle; }
[data-leap-page] tbody td { padding: 15px 18px !important; border-bottom: 1px solid #EEF0F3 !important; vertical-align: middle !important; line-height: 1.45; font-variant-numeric: tabular-nums; }
[data-leap-page] tbody tr { transition: background-color 120ms ease; }
[data-leap-page] tbody tr:last-child > td { border-bottom: none !important; }
[data-leap-page] tbody tr:nth-child(even):not([style*="background"]) > td { background: #FBFCFD; }
[data-leap-page] tbody tr[style*="background"] > td { background: transparent; }
[data-leap-page] tbody tr:hover > td { background: #FDF6E3 !important; }
[data-leap-page] tbody tr[aria-selected="true"] > td { background: #FDF3D8 !important; }
[data-leap-page] tbody tr > td:first-child { font-weight: 700; }
[data-leap-page] tbody td[style*="text-align: right"], [data-leap-page] th[style*="text-align: right"] { white-space: nowrap; }
[data-leap-page] tbody td[colspan]:only-child:not(:has(*)) { padding: 48px 18px 44px !important; text-align: center !important; color: #636B78 !important; font-size: 13.5px !important; font-weight: 600 !important; background: #fff !important; }
[data-leap-page] tbody td[colspan]:only-child:not(:has(*))::before { content: ""; display: block; width: 44px; height: 44px; margin: 0 auto 12px; border-radius: 12px; background: #F1F4F7 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23636B78' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M22 12h-6l-2 3h-4l-2-3H2'/%3E%3Cpath d='M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z'/%3E%3C/svg%3E") center / 20px no-repeat; }
[data-leap-page] [data-leap-segments] { display: inline-flex !important; flex-wrap: wrap; align-items: center; gap: 2px !important; padding: 4px !important; background: #EEF1F4 !important; border: 1px solid #E4E6EA !important; border-radius: 12px !important; box-shadow: inset 0 1px 2px rgba(11,49,70,0.05) !important; width: fit-content; max-width: 100%; }
[data-leap-page] [data-leap-segments] > button { display: inline-flex !important; align-items: center; gap: 6px; height: 34px !important; border: none !important; background: transparent !important; padding: 0 16px !important; margin: 0 !important; border-radius: 9px !important; font-size: 13px !important; font-weight: 700 !important; box-shadow: none !important; cursor: pointer; white-space: nowrap; }
[data-leap-page] [data-leap-segments] > button:not([aria-selected="true"]):not([aria-pressed="true"]) { color: #5B6472; }
[data-leap-page] [data-leap-segments] > button:hover:not([aria-selected="true"]):not([aria-pressed="true"]) { background: rgba(255,255,255,0.65) !important; color: #14171C; }
[data-leap-page] [data-leap-segments] > button[aria-selected="true"], [data-leap-page] [data-leap-segments] > button[aria-pressed="true"] { background: #fff !important; color: #0B3146 !important; box-shadow: 0 1px 2px rgba(11,49,70,0.14), 0 3px 8px rgba(11,49,70,0.08) !important; }
`;

// Real bilingual support (new) -- this portal's own README flagged
// English-only as the #1 next step, unlike apps/supplier-portal, which
// already has real EN/ZH support. Same established pattern: a flat
// STRINGS dict keyed by lang, a LangContext (langContext.js) so both
// LoginPage and the authenticated shell share one toggle.
const STRINGS = {
  zh: {
    appName: "LEAP 质检中心", portalName: "质检中心门户", logout: "退出登录", checkingSession: "正在检查登录状态…",
    login: {
      subtitle: "质检中心员工登录", email: "邮箱", password: "密码",
      signIn: "登录", signingIn: "登录中…",
      restricted: "仅限 Leap 质检中心员工访问。",
      noAccess: "该账号没有质检中心访问权限。",
    },
    changePassword: {
      title: "设置您的新密码", intro: "您使用的是管理员提供的临时密码。请先设置自己的密码，之后才能继续使用。",
      current: "临时密码", newPassword: "新密码（至少 8 位）", confirm: "再次输入新密码",
      submit: "保存并继续", saving: "保存中…",
      tooShort: "新密码至少需要 8 位。", mismatch: "两次输入的新密码不一致。", same: "新密码不能与临时密码相同。",
    },
    steps: {
      awaiting_receipt: { label: "待接收", actionLabel: "确认已接收", promptTitle: "接收此包裹", promptHint: "请在拆封前拍摄包裹外观照片。" },
      received: { label: "已接收", actionLabel: "确认已拆封", promptTitle: "拆封包裹", promptHint: "请拍摄拆封后的内容物照片。" },
      opened: { label: "已拆封", actionLabel: "确认已质检", promptTitle: "检查商品", promptHint: "请清晰拍摄商品照片——朝向、侧面及任何 OEM 标识。" },
      inspected: { label: "已质检", actionLabel: "确认已打包", promptTitle: "为买家打包", promptHint: "请拍摄重新打包完毕、准备发货的商品照片。" },
      packed: { label: "已打包", actionLabel: "确认已发货", promptTitle: "发货给买家", promptHint: "请拍摄最终包裹面单照片，并填写运单号。" },
      shipped_to_buyer: { label: "已发货给买家" },
      delivered: { label: "已送达" },
      flagged: { label: "已标记问题" },
      returned_to_supplier: { label: "已退回供应商" },
      discarded_at_hub: { label: "已销毁" },
      closed: { label: "已关闭" },
      waiting_leap: { label: "质检中心已完成 · 等待平台" },
    },
    filters: { all: "全部", awaiting_receipt: "待接收", in_progress: "处理中", shipped_to_buyer: "已发货", delivered: "已送达", flagged: "已标记" },
    queue: {
      title: "入库包裹", shownCount: (n, m) => `共 ${m} 个，显示 ${n} 个`, loading: "加载中…", empty: "暂无内容。",
      searchPlaceholder: "按订单号或供应商搜索…",
    },
    photoPicker: { addPhoto: "添加照片" },
    detail: {
      items: "商品清单", evidencePhotos: "凭证照片（至少 1 张）", notes: "备注（可选）",
      trackingNumber: "寄给买家的运单号", saving: "保存中…",
      flagInstead: "标记问题", flagTitle: "标记问题",      // patch-photo-progress: "Flag an issue"
      flagDesc: "商品错发、损坏、车型不符——请描述问题并拍照。此信息将直接发送给 Leap 平台团队。",
      whatsWrong: "问题描述", submitFlag: "提交标记", cancel: "取消",
      confirmDeliveredTitle: "确认已送达",
      confirmDeliveredHint: "优先使用真实物流轨迹确认——物流商确认后系统会自动标记为已送达。仅当轨迹未更新且你有确切、独立的证据证明买家已收货时，才手动在此确认。",
      deliveryNotePlaceholder: "例如：物流轨迹未更新，买家已通过聊天确认收货",
      confirming: "确认中…", confirmDelivered: "确认已送达",
      flaggedBanner: "此包裹已标记问题，等待平台审核。",
      faultTitle: "平台已确认存在质量问题——请处理问题商品",
      faultDesc: "平台已确认下列商品确有质量问题。请将其退回供应商（填写运单号并拍照），或在仓库销毁（拍照留证）。",
      faultItems: "问题商品", returnOption: "退回供应商", discardOption: "在仓库销毁",
      returnTracking: "退回运单号", submitReturn: "确认已退回供应商", submitDiscard: "确认已销毁",
      returnedBanner: "此包裹已退回供应商。仓库无需再做任何操作。", discardedBanner: "此包裹已在仓库销毁。仓库无需再做任何操作。",
      stage: { reviewing: "平台仍在决定如何处理此案例。", finalising: "平台正在办理收尾事项。", closed: "此案例已结案。" },
      waitingOnHub: "平台正在等待仓库处理问题商品。",
      sendTo: "寄往（供应商退货地址）", printLabel: "打印退货标签",
      replacementTag: "补发", replacementFor: "这是订单", replacementHint: "的补发件，请按普通包裹处理（接收、检查、发出）。",
      shipTo: "收货地址（英文）", shipToNone: "买家尚未提供收货地址。",
      shipToAuto: "此英文地址由系统根据买家填写的阿拉伯语地址自动生成，尚未经买家确认。如有疑问，请先联系平台再发货。",
      noReturnAddress: "该供应商尚未填写退货地址。请先联系平台，再寄回问题商品。",
      labelClose: "关闭", labelPrint: "打印",
      damageTypeLabel: "问题类型（可选）", damageTypePlaceholder: "— 请选择 —",
      damageTypes: { physical_damage: "外观损坏", water_damage: "进水损坏", missing_parts: "缺少配件", wrong_item: "商品错发", other: "其他" },
      resolvedBanners: {
        continue_processing: "平台已审核：未发现问题，请继续处理此包裹。",
        return_to_supplier: "平台已处理：此包裹将退回供应商。",
        discard: "平台已处理：此包裹已作废，不会寄给买家。",
        replacement_requested: "平台已处理：已向供应商申请换货。",
        fault_closed_manually: "平台已关闭此问题案件：此包裹无需再处理。",
        fault_refund: "平台已处理此问题案件：无需再处理。",
        fault_replacement: "平台已处理此问题案件（已安排补发）：无需再处理。",
      },
      completedBanner: "此包裹已完成送达买家的全部流程。",
      history: "历史记录", noSteps: "暂无记录步骤。",
      tracking: (n) => `运单号：${n}`, by: (name) => `操作人：${name}`,
      errPhotoRequired: "此步骤至少需要 1 张凭证照片。",
      errTrackingRequired: "最后的发货步骤需要填写运单号。",
      errReturnTrackingRequired: "退回供应商需要填写退回运单号。",
      errDeliveryNoteRequired: "需填写简短说明（例如为何真实物流轨迹未确认送达）。",
    },
  },
  en: {
    appName: "LEAP HUB", portalName: "Inspection hub portal", logout: "Log out", checkingSession: "Checking session…",
    login: {
      subtitle: "Inspection hub sign-in", email: "Email", password: "Password",
      signIn: "Sign in", signingIn: "Signing in…",
      restricted: "Access is restricted to Leap inspection hub staff.",
      noAccess: "This account doesn't have inspection hub access.",
    },
    changePassword: {
      title: "Choose your own password", intro: "You signed in with a temporary password an admin gave you. Choose your own password to continue.",
      current: "Temporary password", newPassword: "New password (at least 8 characters)", confirm: "Repeat the new password",
      submit: "Save and continue", saving: "Saving…",
      tooShort: "The new password must be at least 8 characters.", mismatch: "The two new passwords do not match.", same: "The new password must be different from the temporary one.",
    },
    steps: {
      awaiting_receipt: { label: "Awaiting receipt", actionLabel: "Confirm Received", promptTitle: "Receiving this shipment", promptHint: "Photograph the package as it arrives, before opening it." },
      received: { label: "Received", actionLabel: "Confirm Opened", promptTitle: "Opening the package", promptHint: "Photograph the contents once opened." },
      opened: { label: "Opened", actionLabel: "Confirm Inspected", promptTitle: "Inspecting the item", promptHint: "Photograph the part clearly — orientation, side, and any OEM markings." },
      inspected: { label: "Inspected", actionLabel: "Confirm Packed", promptTitle: "Packing for the buyer", promptHint: "Photograph the item repackaged and ready to ship." },
      packed: { label: "Packed", actionLabel: "Confirm Shipped", promptTitle: "Shipping to the buyer", promptHint: "Photograph the final package label, and enter the tracking number." },
      shipped_to_buyer: { label: "Shipped to buyer" },
      delivered: { label: "Delivered" },
      flagged: { label: "Flagged" },
      returned_to_supplier: { label: "Returned to supplier" },
      discarded_at_hub: { label: "Discarded" },
      closed: { label: "Closed" },
      waiting_leap: { label: "Done by the hub · waiting for Leap" },
    },
    filters: { all: "All", awaiting_receipt: "Awaiting receipt", in_progress: "In progress", shipped_to_buyer: "Shipped", delivered: "Delivered", flagged: "Flagged" },
    queue: {
      title: "Inbound shipments", shownCount: (n, m) => `${n} of ${m} shown`, loading: "Loading…", empty: "Nothing here right now.",
      searchPlaceholder: "Search by order ID or supplier…",
    },
    photoPicker: { addPhoto: "Add photo" },
    detail: {
      items: "Items", evidencePhotos: "Evidence photos (at least 1)", notes: "Notes (optional)",
      trackingNumber: "Tracking number to buyer", saving: "Saving…",
      flagInstead: "Flag an issue", flagTitle: "Flag an issue",
      flagDesc: "Wrong item, damage, mismatched fitment — describe what's wrong and photograph it. This goes straight to the Leap platform team.",
      whatsWrong: "What's wrong", submitFlag: "Submit flag", cancel: "Cancel",
      confirmDeliveredTitle: "Confirm delivered",
      confirmDeliveredHint: "Real carrier tracking is the preferred way to confirm this — a real webhook will mark this delivered automatically once the carrier confirms it. Only confirm here yourself if that hasn't happened and you have real, independent confirmation the buyer received it.",
      deliveryNotePlaceholder: "e.g. tracking never updated, buyer confirmed receipt via chat",
      confirming: "Confirming…", confirmDelivered: "Confirm delivered",
      flaggedBanner: "This shipment is flagged and awaiting platform review.",
      faultTitle: "A real fault was confirmed — deal with the faulty unit",
      faultDesc: "The platform confirmed a real quality problem with the items below. Send them back to the supplier (enter the tracking number and photograph the parcel), or discard them at the hub (photograph them as evidence).",
      faultItems: "Faulty items", returnOption: "Return to supplier", discardOption: "Discard at the hub",
      returnTracking: "Return tracking number", submitReturn: "Confirm returned to supplier", submitDiscard: "Confirm discarded",
      returnedBanner: "This shipment was returned to the supplier. Nothing more is needed from the hub.", discardedBanner: "This shipment was discarded at the hub. Nothing more is needed from the hub.",
      stage: { reviewing: "The platform is still deciding how to handle this case.", finalising: "The platform is finishing this case.", closed: "This case is closed." },
      waitingOnHub: "The platform is waiting for the hub to deal with the faulty unit.",
      sendTo: "Send it to (the supplier's return address)", printLabel: "Print return label",
      replacementTag: "Replacement", replacementFor: "This is a replacement for order", replacementHint: "— handle it like any other shipment (receive, inspect, ship).",
      shipTo: "Ship to (English address)", shipToNone: "The buyer has not given a delivery address yet.",
      shipToAuto: "This English address was produced automatically from the address the buyer typed in Arabic, and the buyer has not confirmed it yet. If anything looks wrong, ask the platform before shipping.",
      noReturnAddress: "This supplier has not entered a return address. Please contact the platform before sending the unit back.",
      labelClose: "Close", labelPrint: "Print",
      damageTypeLabel: "Kind of problem (optional)", damageTypePlaceholder: "— Select —",
      damageTypes: { physical_damage: "Physical damage", water_damage: "Water damage", missing_parts: "Missing parts", wrong_item: "Wrong item", other: "Other" },
      resolvedBanners: {
        continue_processing: "Platform review: no problem found — please carry on processing this shipment.",
        return_to_supplier: "Resolved by the platform: this shipment is being returned to the supplier.",
        discard: "Resolved by the platform: this shipment was discarded and will not go to the buyer.",
        replacement_requested: "Resolved by the platform: a replacement has been requested from the supplier.",
        fault_closed_manually: "The platform has closed this case: nothing more is needed from the hub for this shipment.",
        fault_refund: "Resolved by the platform: nothing more is needed from the hub.",
        fault_replacement: "Resolved by the platform: a replacement was arranged, nothing more is needed from the hub.",
      },
      completedBanner: "This shipment has completed its journey to the buyer.",
      history: "History", noSteps: "No steps recorded yet.",
      tracking: (n) => `Tracking: ${n}`, by: (name) => `by ${name}`,
      errPhotoRequired: "At least 1 evidence photo is required for this step.",
      errTrackingRequired: "A tracking number is required for the final shipping step.",
      errReturnTrackingRequired: "A tracking number is required to return the unit to the supplier.",
      errDeliveryNoteRequired: "A short note is required (e.g. why real carrier tracking didn't confirm it).",
    },
  },
};

// Real Brand/Model/Generation(Year)-style step metadata -- language-
// INDEPENDENT data only now (icon, next step); all text moved into
// STRINGS above, looked up via t.steps[status] at each real usage site.
const STEP_INFO = {
  awaiting_receipt: { next: "received", icon: Inbox },
  received: { next: "opened", icon: PackageOpen },
  opened: { next: "inspected", icon: SearchIcon },
  inspected: { next: "packed", icon: PackagePlus },
  packed: { next: "shipped_to_buyer", icon: Truck },
  shipped_to_buyer: { next: null, icon: ClipboardCheck },
  delivered: { next: null, icon: PackageCheck },
  flagged: { next: null, icon: AlertTriangle },
  returned_to_supplier: { next: null, icon: AlertTriangle },
  discarded_at_hub: { next: null, icon: AlertTriangle },
};
const STATUS_COLOR = {
  awaiting_receipt: [C.amber, C.amberBg], received: [C.torque, C.torqueBg], opened: [C.torque, C.torqueBg],
  inspected: [C.torque, C.torqueBg], packed: [C.torque, C.torqueBg], shipped_to_buyer: [C.gauge, C.gaugeBg],
  delivered: [C.gauge, C.gaugeBg],
  flagged: [C.red, C.redBg], returned_to_supplier: [C.red, C.redBg], discarded_at_hub: [C.red, C.redBg], waiting_leap: [C.amber, C.amberBg],
};

// A flag the platform has CLOSED (migration 098: closed by hand, the shipment keeps its "flagged" status but has a resolution) is shown as Closed,
// not as an open problem.
const displayStatusOf = (shipment) => (shipment.status === "flagged" && shipment.resolvedAt ? "closed"
  : ["returned_to_supplier", "discarded_at_hub"].includes(shipment.status) && !shipment.resolvedAt ? "waiting_leap" : shipment.status);      // patch-hub-flagged-done

// patch-ship-together: the buyer asked for ONE delivery (2+ suppliers, all in China): the parcels of the order wait for each other here
const togetherChip = (tg, lang) => !tg || tg.released ? null : tg.allHere
  ? { text: lang === "zh" ? `✓ 已全部到齐 · 合并发货 (${tg.total})` : `✓ All ${tg.total} here · ship together`, bg: "#DFF3E6", ink: "#13714B" }
  : { text: lang === "zh" ? `⏸ 合并发货 · 已到 ${tg.here}/${tg.total}` : `⏸ Ship together · ${tg.here} of ${tg.total} here`, bg: "#FFF1D6", ink: "#8A5A00" };

function Badge({ status }) {
  const { t } = useLang();
  const [color, bg] = STATUS_COLOR[status] || [C.muted, "#EEEFF1"];
  const label = t.steps[status]?.label || status;
  const ink = { [C.amber]: C.amberInk, [C.gauge]: C.gaugeInk, [C.torque]: C.torqueInk, [C.red]: C.redInk }[color] || color;
  return (
    <span style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 700, color: ink, background: bg, borderRadius: 999, padding: "4px 10px", whiteSpace: "nowrap" }}>
      <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: "50%", background: ink, flexShrink: 0 }} />
      {label}
    </span>
  );
}

function LangToggle() {
  const { lang, toggle } = useLang();
  return (
    <div style={{ display: "flex", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 8, overflow: "hidden" }}>
      {["zh", "en"].map((l) => (
        <button key={l} onClick={() => lang !== l && toggle()} style={{
          border: "none", cursor: "pointer", padding: "5px 10px", fontSize: 11, fontWeight: 700,
          fontFamily: l === "zh" ? "'Noto Sans SC', sans-serif" : "'Inter', sans-serif",
          background: lang === l ? "#fff" : "transparent", color: lang === l ? C.ink : "#9AA1AC",
        }}>{l === "zh" ? "中文" : "EN"}</button>
      ))}
    </div>
  );
}

// ---- The company logo: one image file, /brand/leap-logo.png in the portal's public folder (the same file in every portal and the apps).
// Until that file is there (or if it cannot load), a simple "L" mark in the portal's color stands in, so nothing ever shows a broken image.
const LOGO_URL = "/brand/leap-logo.png";
// The logo drawn like an engraving when the portal opens (the same as the sign-in page, the website and the apps); the still logo if it is missing.
const LOGO_ANIMATED_URL = "/brand/leap-logo-animated.svg";
function BrandLogo({ size = 36, tint = C.signal, label = "" }) {
  const [tried, setTried] = useState(0);      // 0: the animated logo, 1: the still logo, 2: neither could be loaded (the stand-in mark)
  if (tried >= 2) {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" role={label ? "img" : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true} style={{ flexShrink: 0, display: "block" }}>
        <rect width="40" height="40" rx="11" fill={C.ink} />
        <path d="M12 9h6v16h11v6H12z" fill={tint} />
        <path d="M24 9h6l-5 9h-6z" fill={tint} opacity="0.55" />
      </svg>
    );
  }
  return <img src={tried === 0 ? LOGO_ANIMATED_URL : LOGO_URL} alt={label} width={size} height={size} onError={() => setTried((n) => n + 1)} style={{ width: size, height: size, objectFit: "contain", borderRadius: "50%", flexShrink: 0, display: "block", boxShadow: "0 0 0 2px rgba(255, 255, 255, 0.85)" }} />;      // a thin white ring: the round gold logo stays clear on the gold menu
}

function TopBar() {
  const { currentUser, onLogout } = useHub();
  const { t } = useLang();
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 20px", borderBottom: `1px solid ${C.line}`, background: C.card }}>
      {/* the company: logo, name, and which portal this is (follows the language switch) */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
        <BrandLogo size={38} />
        <div style={{ minWidth: 0, lineHeight: 1.15 }}>
          <div style={{ ...body, fontSize: 15, fontWeight: 800, color: C.ink, whiteSpace: "nowrap" }}>Leap Auto Parts</div>
          <div style={{ ...body, fontSize: 11.5, fontWeight: 600, color: C.muted, marginTop: 2, whiteSpace: "nowrap" }}>{t.portalName}</div>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <LangToggle />
        <div style={{ ...body, fontSize: 12.5, color: C.muted }}>{currentUser?.email}</div>
        <button onClick={onLogout} style={{ display: "flex", alignItems: "center", gap: 5, background: "none", border: `1px solid ${C.line}`, borderRadius: 7, padding: "6px 10px", fontSize: 12, fontWeight: 600, color: C.muted, cursor: "pointer", fontFamily: "inherit" }}>
          <LogOut size={13} /> {t.logout}
        </button>
      </div>
    </div>
  );
}

const FILTER_IDS = ["all", "awaiting_receipt", "in_progress", "shipped_to_buyer", "delivered", "flagged", "fast"];      // patch-fast-delivery-screens: + fast (parcels the buyer paid faster delivery for)
const IN_PROGRESS_STATUSES = ["received", "opened", "inspected", "packed"];
// A confirmed fault whose unit has already left the hub still belongs under "Flagged" until the platform closes it.
const FLAGGED_STATUSES = ["flagged", "returned_to_supplier", "discarded_at_hub"];

// The number on a queue filter (how many shipments are in it): gold for work coming or at the hub, red for open flags, grey otherwise.
const FILTER_TONE = { awaiting_receipt: "gold", in_progress: "gold", flagged: "red", fast: "gold" };
function FilterCount({ n, tone, active }) {
  if (!n) return null;
  const colors = tone === "red" ? [C.red, "#fff"] : tone === "gold" ? (active ? ["rgba(11,49,70,0.16)", C.onSignal] : [C.signal, C.onSignal]) : active ? ["rgba(11,49,70,0.16)", C.onSignal] : ["#EEF0F3", C.ink];
  return <span data-testid="filter-count" style={{ ...body, minWidth: 19, height: 19, padding: "0 5px", boxSizing: "border-box", borderRadius: 10, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10.5, fontWeight: 800, background: colors[0], color: colors[1] }}>{n}</span>;
}

// patch-hub-camera-scan: the last camera request already opened (a list shown again later does not open the camera again by itself)
let cameraRequestDone = 0;
function QueueScreen({ onOpenShipment, presetFilter = "all", selectedId = null, focusSearch = 0, cameraSignal = 0 }) {
  const { onSessionExpired } = useHub();
  const { t } = useLang();
  const [shipments, setShipments] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [filter, setFilter] = useState(presetFilter);
  // Real search (new) -- closes a real gap: with no way to look up a
  // specific shipment, a hub worker had to scroll a filtered list to
  // find one. Client-side over the already-fetched list -- a real
  // hub's own real queue is naturally bounded (their own assigned
  // shipments), so no new backend endpoint is needed for this.
  const [searchQuery, setSearchQuery] = useState("");
  // "Scan parcel": the search box gets the focus, ready for a barcode scanner (it types the code and Enter)
  const searchRef = useRef(null);
  useEffect(() => { if (focusSearch && searchRef.current) searchRef.current.focus(); }, [focusSearch]);
  // patch-hub-camera-scan: Scan opens the camera (phones and tablets); a code read opens its parcel, anything else goes in the search box
  const [cameraOpen, setCameraOpen] = useState(false);
  useEffect(() => { if (cameraSignal && cameraSignal !== cameraRequestDone) { cameraRequestDone = cameraSignal; setCameraOpen(true); } }, [cameraSignal]);
  const cameraRead = (text) => {
    setCameraOpen(false);
    const scanned = shipmentIdFromScan(text);
    if (scanned) { onOpenShipment(scanned); setSearchQuery(""); return; }
    setSearchQuery(text);
  };

  // Real, silent load -- used by both the very first load and every
  // background poll below. showSpinner is false for a background
  // poll: flashing "Loading..." over an already-rendered queue every
  // 20s while a hub worker is actively scanning items would be a
  // genuinely disruptive UX, not a helpful one.
  const load = (showSpinner = true) => {
    if (showSpinner) setLoadState("loading");
    fetchMyShipments(getStoredToken())
      .then((data) => { setShipments(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        // A silent background poll failing shouldn't blank out an
        // already-rendered queue with a full error state.
        if (showSpinner) { setErrorMessage(err.message); setLoadState("error"); }
      });
  };

  // Real auto-refresh (new) -- closes a real gap: more than one hub
  // worker can be assigned to and working the same real queue at
  // once, so one worker's own view could silently go stale the moment
  // a different worker processes an item (changes its real status) --
  // previously required a manual page reload to notice. Polls every
  // 20s while this queue screen is open.
  useEffect(() => {
    load(true);
    const interval = setInterval(() => { if (!document.hidden) load(false); }, 5000);      // patch-hub-light-photos: not while the tab is hidden
    return () => clearInterval(interval);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // the number on each filter: every shipment in it, whatever is typed in the search box
  const inFilter = (s, id) => (id === "fast" ? fastWaiting(s) : id === "all" ? true : id === "in_progress" ? IN_PROGRESS_STATUSES.includes(s.status) : id === "flagged" ? s.status === "flagged" && !s.resolvedAt : s.status === id);      // sent back / thrown away: under "All" (patch-hub-flagged-done)
  const countOf = (id) => shipments.filter((s) => inFilter(s, id)).length;

  const filtered = shipments.filter((s) => {
    if (filter === "all") { /* no status filter */ }
    else if (filter === "in_progress") { if (!IN_PROGRESS_STATUSES.includes(s.status)) return false; }
    else if (filter === "flagged") { if (s.status !== "flagged" || s.resolvedAt) return false; }
    else if (filter === "fast") { if (!fastWaiting(s)) return false; }      // patch-fast-delivery-screens // a flag the platform has CLOSED (however) is no longer an open problem: it stays under "All"
    else if (s.status !== filter) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const matchesOrder = s.orderId && s.orderId.toLowerCase().includes(q);
      const matchesSupplier = s.supplierName && s.supplierName.toLowerCase().includes(q);
      if (!matchesOrder && !matchesSupplier) return false;
    }
    return true;
  }).sort((a, b) => Number(fastWaiting(b)) - Number(fastWaiting(a)));      // patch-fast-delivery-screens: faster parcels still to ship go first

  // patch-hub-inbound-redesign: the list in the LEAP style -- a navy band with the title and the scan/search box, the filter pills, and parcel
  // cards with a colour bar for the step and how long the parcel has waited there (red when it is late)
  const { lang } = useLang();
  const waited = (s) => (Date.now() - new Date(s.updatedAt || s.createdAt).getTime()) / (24 * 3600 * 1000);
  const lateNow = (s) => ["awaiting_receipt", ...IN_PROGRESS_STATUSES].includes(s.status) && waited(s) >= 3;
  const waitedText = (s) => {
    const n = waited(s);
    return lang === "zh" ? (n < 1 ? "今天" : `已等待 ${Math.floor(n)} 天`) : (n < 1 ? "today" : `waiting ${Math.floor(n)} ${Math.floor(n) === 1 ? "day" : "days"}`);
  };
  return (
    <div style={{ minHeight: "100%", background: C.canvas }}>
      <div data-leap-header="" style={{ background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 60%, ${C.navySoft} 140%)`, padding: "20px 20px 18px" }}>
        <div style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: C.signal, marginBottom: 6 }}>LEAP</div>
        <div style={{ ...disp, fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em", color: "#fff" }}>{t.queue.title}</div>
        <div style={{ ...body, fontSize: 12.5, color: C.onNavyMuted, marginTop: 3 }}>
          {loadState === "ready" ? t.queue.shownCount(filtered.length, shipments.length) : t.queue.loading}
        </div>
        <div style={{ position: "relative", marginTop: 14 }}>
          <SearchIcon size={16} color={C.muted} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
          <input
            type="text"
            value={searchQuery}
            ref={searchRef}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {      // Enter (a scanner ends with it): open the scanned parcel, or the only one found
              if (e.key !== "Enter") return;
              const scanned = shipmentIdFromScan(searchQuery);
              const hit = scanned ? shipments.find((s) => String(s.id) === scanned) : (filtered.length === 1 ? filtered[0] : null);
              if (hit) { onOpenShipment(hit.id); setSearchQuery(""); }
            }}
            placeholder={t.queue.searchPlaceholder}
            data-leap-plain=""
            style={{ ...body, width: "100%", boxSizing: "border-box", height: 42, padding: canUseCamera() ? "0 52px 0 36px" : "0 12px 0 36px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.16)", background: "#fff", fontSize: 13.5, color: C.ink, outline: "none" }}
          />
          <CameraButton onClick={() => setCameraOpen(true)} label={lang === "zh" ? "用相机扫描" : "Scan with the camera"} style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)", width: 36, height: 36, borderRadius: 8 }} />
        </div>
        {cameraOpen && <HubScanner purpose="parcel" onResult={cameraRead} onClose={() => { setCameraOpen(false); if (searchRef.current) searchRef.current.focus(); }} />}
      </div>
      {(() => {      // patch-ship-together: every parcel of an order is here: pack them together
        const ready = [...new Set(shipments.filter((s) => s.together && !s.together.released && s.together.allHere && ["received", "opened", "inspected"].includes(s.status)).map((s) => s.orderId))];
        if (ready.length === 0) return null;
        return (
          <div data-testid="together-ready" style={{ ...body, background: "#DFF3E6", color: "#13714B", fontSize: 13, fontWeight: 700, padding: "10px 16px", borderBottom: `1px solid ${C.line}` }}>
            {ready.map((id) => <div key={id}>🔔 {lang === "zh" ? `${id}：所有包裹已到齐——请装进同一个箱子，用同一个运单号发出。` : `${id}: all parcels are here. Pack them in one box and ship with one tracking number.`}</div>)}
          </div>
        );
      })()}
      <div data-hub-chips="" style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "12px 14px", background: C.card, borderBottom: `1px solid ${C.line}` }}>
        {FILTER_IDS.map((id) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            style={{
              ...body, display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 11px", borderRadius: 999, fontSize: 12.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap",
              border: `1px solid ${filter === id ? "#E39F0C" : "#CFD4DB"}`, background: filter === id ? C.signal : "#fff", color: filter === id ? C.onSignal : C.ink,
              boxShadow: filter === id ? "0 1px 0 rgba(255,255,255,0.45) inset, 0 2px 4px rgba(227,159,12,0.35)" : "none",
            }}
          >{id === "fast" ? shipText(lang).filter : t.filters[id]}{loadState === "ready" && <FilterCount n={countOf(id)} tone={FILTER_TONE[id]} active={filter === id} />}</button>
        ))}
      </div>

      <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
        {loadState === "loading" && <div style={{ ...body, textAlign: "center", padding: 32, color: C.muted, fontSize: 13 }}>{t.queue.loading}</div>}
        {loadState === "error" && <div style={{ ...body, textAlign: "center", padding: 32, color: C.red, fontSize: 13 }}>{errorMessage}</div>}
        {loadState === "ready" && filtered.length === 0 && (
          <div style={{ ...body, textAlign: "center", padding: "40px 20px", color: C.muted, fontSize: 13, background: C.card, border: `1px dashed ${C.line}`, borderRadius: 12 }}>
            <Inbox size={26} color="#CFD4DB" style={{ display: "block", margin: "0 auto 8px" }} />{t.queue.empty}
          </div>
        )}
        {loadState === "ready" && filtered.map((s) => {
          const selected = String(selectedId) === String(s.id);
          const shown = pillStatus(s, displayStatusOf(s));      // patch-hub-family-green
          const note = parcelNote(s, lang);
          const fill = parcelFill(s);      // patch-hub-parcel-colours: green delivered, red flagged, yellow the rest
          const late = lateNow(s);
          return (
            <div
              key={s.id}
              onClick={() => onOpenShipment(s.id)}
              aria-current={selected ? "true" : undefined}
              style={{
                background: fill.bg, border: `1px solid ${fill.bg}`, borderRadius: 12,      // patch-hub-parcel-colours
                boxShadow: selected ? SELECTED_RING : "0 1px 2px rgba(11,49,70,0.10)", margin: selected ? "3px 4px" : 0, padding: "12px 14px", cursor: "pointer", display: "flex", flexDirection: "column", gap: 6,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", minWidth: 0 }}>
                <div style={{ ...body, fontWeight: 800, fontSize: 14.5, color: fill.ink, letterSpacing: "0.01em", fontFamily: "'JetBrains Mono', monospace" }}>
                  {s.orderId}
                  {s.replacementFor && <span style={{ ...body, marginLeft: 8, padding: "2px 8px", borderRadius: 999, background: C.amberBg, color: C.amberInk, fontSize: 10.5, fontWeight: 800 }}>{t.detail.replacementTag}</span>}
                  {togetherChip(s.together, lang) && <span data-testid="together-chip" style={{ ...body, marginLeft: 8, padding: "2px 8px", borderRadius: 999, background: togetherChip(s.together, lang).bg, color: togetherChip(s.together, lang).ink, fontSize: 10.5, fontWeight: 800 }}>{togetherChip(s.together, lang).text}</span>}{/* patch-ship-together */}
                </div>
                <Badge status={shown} />
              </div>
              <div style={{ ...body, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, fontSize: 12, color: fill.soft }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.supplierName}</span>
                <span style={{ flexShrink: 0, fontWeight: late ? 800 : 600, color: late ? fill.ink : fill.soft }}>{late ? "⚠ " : ""}{waitedText(s)}</span>
              </div>
              <ShipMethodTag s={s} lang={lang} />{/* patch-fast-delivery-screens */}
              {note && <div data-testid="parcel-note" style={{ ...body, alignSelf: "flex-start", fontSize: 11.5, fontWeight: 800, color: fill.ink, background: fill.chip, borderRadius: 8, padding: "3px 8px" }}>↳ {note}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EvidencePhotoPicker({ photos, onAdd, onRemove, isUploading }) {
  const { t } = useLang();
  const [progress, setProgress] = useState(null);      // patch-hub-checkout-fixes: { pct, at, of } while the picked photos are sent, one after another
  const handleSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    for (let i = 0; i < files.length; i += 1) {
      setProgress({ pct: null, at: i + 1, of: files.length });
      await onAdd(files[i], (pct) => setProgress((p) => (p ? { ...p, pct } : p)));
    }
    setProgress(null);
  };
  return (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      {photos.map((p) => (
        <div key={p.url} style={{ position: "relative", width: 80, height: 80 }}>
          <img src={`${import.meta.env.VITE_API_BASE_URL || "http://localhost:4000"}${p.url}${/\.(jpe?g|png|webp)$/i.test(p.url) ? "?w=240" : ""}`} alt="" style={{ width: 80, height: 80, objectFit: "cover", borderRadius: 8, border: `1px solid ${C.line}` }} />      {/* patch-hub-light-photos */}
          <button onClick={() => onRemove(p.url)} style={{ position: "absolute", top: -6, right: -6, width: 20, height: 20, borderRadius: "50%", border: "none", background: C.red, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <X size={12} />
          </button>
        </div>
      ))}
      <label style={{ width: 80, height: 80, borderRadius: 8, border: `1.5px dashed ${C.line}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, cursor: "pointer", color: C.muted }}>
        {isUploading ? <UploadDonut pct={progress && typeof progress.pct === "number" ? progress.pct : undefined} /> : <Camera size={20} />}
        <span style={{ fontSize: 10, ...body }}>{isUploading && progress && progress.of > 1 ? `${progress.at} / ${progress.of}` : t.photoPicker.addPhoto}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple capture="environment" style={{ display: "none" }} onChange={handleSelect} disabled={isUploading} />
      </label>
    </div>
  );
}

// A printable return label (migration 092). It is a plain page the browser prints, not a generated PDF, so Chinese and Arabic
// addresses always draw correctly with the computer's own fonts. The headings are bilingual because a courier may read either.
// Only the label is printed: everything else on the screen is hidden by the print stylesheet below.
function ReturnLabel({ shipment, onClose }) {
  const { t } = useLang();
  const a = shipment.faultCase.returnAddress;
  const heading = { ...body, fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", color: "#555", marginTop: 16 };
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, overflowY: "auto" }}>
      <style>{`@media print { body * { visibility: hidden !important; } #return-label, #return-label * { visibility: visible !important; } #return-label { position: fixed; left: 0; top: 0; width: 100%; box-shadow: none !important; border: 2px solid #000 !important; } .no-print { display: none !important; } }`}</style>
      <div id="return-label" role="dialog" aria-label="Return label" style={{ background: "#fff", color: "#000", width: 420, maxWidth: "100%", border: "2px solid #000", borderRadius: 4, padding: 22, boxShadow: "0 12px 32px rgba(0,0,0,0.25)" }}>
        <div style={{ ...body, fontSize: 20, fontWeight: 800, textAlign: "center", borderBottom: "2px solid #000", paddingBottom: 10 }}>RETURN TO SUPPLIER · 退回供应商</div>
        <div style={heading}>TO · 收件人</div>
        <div style={{ ...body, fontSize: 20, fontWeight: 700 }}>{a.contactName}</div>
        <div style={{ ...body, fontSize: 17, marginTop: 2 }}>{a.phone}</div>
        <div style={{ ...body, fontSize: 17, marginTop: 8, whiteSpace: "pre-wrap", lineHeight: 1.35 }}>{a.address}</div>
        <div style={heading}>ORDER · 订单</div>
        <div style={{ ...body, fontSize: 15, fontWeight: 700 }}>{shipment.orderId}</div>
        <div style={heading}>CONTENTS · 内容物</div>
        {shipment.faultCase.items.map((i) => (
          <div key={i.productId} style={{ ...body, fontSize: 14 }}>{i.name || i.productId} × {i.quantity}</div>
        ))}
        <div className="no-print" style={{ display: "flex", gap: 8, marginTop: 22 }}>
          <button onClick={() => window.print()} style={{ ...body, flex: 1, padding: "11px 14px", borderRadius: 8, border: "none", background: "#111", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>{t.detail.labelPrint}</button>
          <button onClick={onClose} style={{ ...body, flex: 1, padding: "11px 14px", borderRadius: 8, border: "1px solid #ccc", background: "#fff", color: "#111", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>{t.detail.labelClose}</button>
        </div>
      </div>
    </div>
  );
}

// Proof of delivery from the partner driver and every "couldn't deliver" (migration 120). The buyer's code is never shown here.
const HUB_PROOF_TEXT = {
  zh: { title: "送达证明", verified: "司机已凭买家验证码确认", unverified: "通过快递员链接发送，未验证", driver: "司机", receivedBy: "签收人", location: "位置", map: "在地图上查看", attempts: "未能送达",
    received: { buyer: "买家本人", family: "家人", reception: "门卫 / 前台", door: "放在门口" },
    reasons: { not_home: "买家不在 / 无人应答", wrong_address: "地址错误或不完整", refused: "买家拒收", other: "其他" } },
  en: { title: "Proof of delivery", verified: "Confirmed by the driver with the buyer's code", unverified: "Sent through the courier's link, not verified", driver: "Driver", receivedBy: "Received by", location: "Location", map: "Open on the map", attempts: "Couldn't deliver",
    received: { buyer: "Buyer", family: "Family member", reception: "Guard / reception", door: "Left at the door" },
    reasons: { not_home: "Buyer not home / no answer", wrong_address: "Wrong or incomplete address", refused: "Buyer refused the parcel", other: "Other" } },
};
// patch-hub-light-photos: where the parcel was delivered: the coordinates with Copy, and OpenStreetMap (opens in China; Google Maps does not)
function HubMapLine({ location, label, mapLabel }) {
  const [copied, setCopied] = useState(false);
  const coords = `${Number(location.latitude).toFixed(6)}, ${Number(location.longitude).toFixed(6)}`;
  const copy = () => { try { navigator.clipboard.writeText(coords).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {}); } catch { /* select by hand */ } };
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <span>{label}:</span>
      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>{coords}</span>
      <button type="button" onClick={copy} style={{ border: `1px solid ${C.line}`, background: "#fff", borderRadius: 6, padding: "2px 8px", fontSize: 12, cursor: "pointer" }}>{copied ? "✓" : "Copy"}</button>
      <a href={`https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=17/${location.latitude}/${location.longitude}`} target="_blank" rel="noreferrer" style={{ color: C.torque }}>{mapLabel}</a>
    </div>
  );
}

function HubDeliveryProof({ proof, attempts }) {
  const { lang } = useLang();
  const tx = HUB_PROOF_TEXT[lang] || HUB_PROOF_TEXT.en;
  const list = Array.isArray(attempts) ? attempts : [];
  if (!proof && list.length === 0) return null;
  const api = import.meta.env.VITE_API_BASE_URL || "http://localhost:4000";
  // patch-hub-light-photos: the map link is in HubMapLine (OpenStreetMap)
  return (
    <div data-testid="hub-delivery-proof" style={{ marginTop: 12 }}>
      {proof && (
        <div style={{ background: "#fff", border: `1px solid ${proof.verified ? C.gauge : C.line}`, borderRadius: 10, padding: 14, ...body, fontSize: 13 }}>
          <div style={{ fontWeight: 700 }}>{tx.title} <span style={{ color: proof.verified ? C.gauge : C.amber, fontWeight: 600 }}>· {proof.verified ? tx.verified : tx.unverified}</span></div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "8px 0" }}>
            {(proof.photos || []).map((p) => <a key={p.url} href={`${api}${p.url}`} target="_blank" rel="noreferrer"><img src={`${api}${p.url}${/\.(jpe?g|png|webp)$/i.test(p.url) ? "?w=240" : ""}`} loading="lazy" alt="" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 8, border: `1px solid ${C.line}` }} /></a>)}
          </div>
          {proof.driver && <div>{tx.driver}: {[proof.driver.name, proof.driver.company, proof.driver.phone].filter(Boolean).join(" · ")}</div>}
          {proof.receivedBy && <div>{tx.receivedBy}: {tx.received[proof.receivedBy] || proof.receivedBy}</div>}
          {proof.location && <HubMapLine location={proof.location} label={tx.location} mapLabel={tx.map} />}      {/* patch-hub-light-photos */}
          {(proof.deliveredAt || (proof.photos && proof.photos[0] && proof.photos[0].submittedAt)) && <div style={{ color: C.muted, fontSize: 12, marginTop: 4 }}>{new Date(proof.deliveredAt || proof.photos[0].submittedAt).toLocaleString()}</div>}
        </div>
      )}
      {list.length > 0 && (
        <div style={{ background: C.redBg, borderRadius: 10, padding: 12, marginTop: 8, ...body, fontSize: 12.5 }}>
          <div style={{ fontWeight: 700, color: C.red }}>{tx.attempts} ({list.length})</div>
          {list.map((a, i) => <div key={i} style={{ marginTop: 4 }}><b>{tx.reasons[a.reason] || a.reason}</b>{a.note ? `: ${a.note}` : ""} · {new Date(a.createdAt).toLocaleString()}{a.driver ? ` · ${[a.driver.name, a.driver.company].filter(Boolean).join(", ")}` : ""}</div>)}
        </div>
      )}
    </div>
  );
}

// The evidence photos being added for a step are kept on the server until the step is confirmed (migration 130), so the hub app shows them too.
// action: "add" or "remove". Answers every form's list: { step, flag, fault_return }.
async function saveDraftPhoto(token, shipmentId, action, purpose, url) {
  const base = import.meta.env.VITE_API_BASE_URL || "http://localhost:4000";
  const response = await fetch(`${base}/hub/me/shipments/${encodeURIComponent(shipmentId)}/draft-photos/${action}`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ purpose, url }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data.draftPhotos;
}

function ShipmentDetailScreen({ shipmentId, onBack }) {
  const { onSessionExpired } = useHub();
  const { t, lang } = useLang();      // patch-hub-family-green: lang for the parcel note
  const [shipment, setShipment] = useState(null);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [notes, setNotes] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [photos, setPhotos] = useState([]);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showFlagForm, setShowFlagForm] = useState(false);
  const [damageType, setDamageType] = useState("");
  const [returnMode, setReturnMode] = useState("return"); // "return" (to the supplier) or "discard" (at the hub)
  const [showLabel, setShowLabel] = useState(false);
  const [deliveryNote, setDeliveryNote] = useState("");
  const [inspection, setInspection] = useState({ ready: false, missing: [] });      // the inspection list: may "Confirm Inspected" go on, and what is missing
  const [labelCovered, setLabelCovered] = useState(false);      // at "Packed": the supplier's striped label is removed or covered
  const [mayShip, setMayShip] = useState(false);
  const [scanTracking, setScanTracking] = useState(false);      // patch-hub-camera-scan: the camera for the tracking number            // the parcel's shipping cost is recorded (and, if it was dearer than planned, approved)

  const load = () => {
    setLoadState("loading");
    fetchMyShipmentById(getStoredToken(), shipmentId)
      .then((data) => { setShipment(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, [shipmentId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Everything on this screen is read again every 5 seconds, quietly (nothing blinks; a failed read keeps what is shown), so a change made on the
  // hub app or by Leap appears here by itself. Skipped while a step is being saved and while the tab is hidden.
  const busy = useRef(false);
  busy.current = isSubmitting;
  useEffect(() => {
    const timer = setInterval(() => {
      if (busy.current || document.hidden) return;
      fetchMyShipmentById(getStoredToken(), shipmentId)
        .then((data) => { if (!busy.current) setShipment((current) => (current && JSON.stringify(current) === JSON.stringify(data) ? current : data)); })
        .catch((err) => { if (err instanceof SessionExpiredError) onSessionExpired(); });
    }, 5000);
    return () => clearInterval(timer);
  }, [shipmentId]); // eslint-disable-line react-hooks/exhaustive-deps

  // The photos of the form being filled in come from the server (migration 130): a photo added on the hub app appears here within 5 seconds,
  // and one added here appears there. Which form: a fault return (flagged), a flag, or the next step.
  const draftPurpose = shipment && shipment.status === "flagged" ? "fault_return" : showFlagForm ? "flag" : "step";
  const draftBusy = useRef(0);
  const shareDraftPhoto = (action, url) => {
    draftBusy.current += 1;
    saveDraftPhoto(getStoredToken(), shipmentId, action, draftPurpose, url)
      .then((drafts) => setShipment((s) => (s && drafts ? { ...s, draftPhotos: drafts } : s)))
      .catch((err) => { if (err instanceof SessionExpiredError) onSessionExpired(); })      // not shared (an older server): it still counts here
      .finally(() => { draftBusy.current -= 1; });
  };
  const draftKey = JSON.stringify(shipment && shipment.draftPhotos ? shipment.draftPhotos[draftPurpose] || [] : null);
  useEffect(() => {
    if (draftKey === "null" || isUploadingPhoto || draftBusy.current > 0) return;
    const urls = JSON.parse(draftKey);
    setPhotos((prev) => (JSON.stringify(prev.map((p) => p.url)) === draftKey ? prev : urls.map((url) => ({ url }))));
  }, [draftKey, isUploadingPhoto]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAddPhoto = async (file, onProgress) => {      // patch-hub-checkout-fixes: onProgress fills the donut
    setIsUploadingPhoto(true);
    setErrorMessage(null);
    try {
      const result = await uploadEvidencePhoto(getStoredToken(), file, onProgress);
      setPhotos((prev) => [...prev, result]);
      shareDraftPhoto("add", result.url);      // kept on the server for this step, so the hub app shows it too
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsUploadingPhoto(false);
    }
  };
  const removePhoto = (url) => { setPhotos((prev) => prev.filter((p) => p.url !== url)); shareDraftPhoto("remove", url); };

  const submitStep = async (step) => {
    if (photos.length < 1) {
      setErrorMessage(t.detail.errPhotoRequired);
      return;
    }
    if ((step === "shipped_to_buyer" || step === "returned_to_supplier") && !trackingNumber.trim()) {
      setErrorMessage(step === "returned_to_supplier" ? t.detail.errReturnTrackingRequired : t.detail.errTrackingRequired);
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await recordShipmentEvent(getStoredToken(), shipmentId, {
        step, notes: notes.trim() || undefined, photos: photos.map((p) => p.url),
        trackingNumber: (step === "shipped_to_buyer" || step === "returned_to_supplier") ? trackingNumber.trim() : undefined,
        damageType: step === "flagged" && damageType ? damageType : undefined,
        supplierLabelCovered: step === "packed" ? labelCovered : undefined,
      });
      setNotes(""); setTrackingNumber(""); setPhotos([]); setDamageType(""); setShowFlagForm(false); setLabelCovered(false);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitConfirmDelivery = async () => {
    if (!deliveryNote.trim()) {
      setErrorMessage(t.detail.errDeliveryNoteRequired);
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await confirmDelivery(getStoredToken(), shipmentId, deliveryNote.trim());
      setDeliveryNote("");
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loadState === "loading") {
    return <div style={{ padding: 40, textAlign: "center", ...body, color: C.muted, fontSize: 13 }}>{t.queue.loading}</div>;
  }
  if (loadState === "error" && !shipment) {
    return <div style={{ padding: 40, textAlign: "center", ...body, color: C.red, fontSize: 13 }}>{errorMessage}</div>;
  }

  const info = STEP_INFO[shipment.status];
  const stepText = t.steps[shipment.status];
  // CONFIRMED (migration 027): "shipped_to_buyer" is no longer the real
  // terminal state -- a real "Confirm Delivered" action (or real
  // carrier tracking) still needs to happen from here. Only "delivered"
  // and "flagged" are genuinely final now.
  const isTerminal = shipment.status === "delivered" || FLAGGED_STATUSES.includes(shipment.status);
  // A real fault has been confirmed and the faulty unit is still at this hub: it must be sent back or discarded.
  const needsFaultReturn = shipment.status === "flagged" && Boolean(shipment.faultCase && shipment.faultCase.needsReturn);
  // patch-flags-simple: Leap decided what happens to the part (back / discard); old flags let the hub choose
  const leapPart = shipment.faultCase && shipment.faultCase.partAction;
  const mode = leapPart === "discard" ? "discard" : leapPart === "back" ? "return" : returnMode;
  const needsDeliveryConfirmation = shipment.status === "shipped_to_buyer";

  // patch-hub-inbound-redesign: the parcel in the LEAP style -- a navy band (order, supplier, step), the step bar, then two columns:
  // the work (what to do now, the shipping cost, the delivery) and the history as a timeline; beside it the parcel's contents and where it goes.
  const card = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.06)" };
  const cardTitle = { ...body, fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: "0.08em", textTransform: "uppercase" };
  const NextIcon = info && info.next ? (STEP_INFO[info.next] || {}).icon || ClipboardCheck : ClipboardCheck;
  const photoSrc = (url) => (/^(https?:|data:|blob:)/.test(url) ? url : `${import.meta.env.VITE_API_BASE_URL || "http://localhost:4000"}${url}`);
  const thumbSrc = (url) => (/^\/uploads\/.+\.(jpe?g|png|webp)$/i.test(url) ? `${photoSrc(url)}?w=240` : photoSrc(url));      // patch-hub-light-photos: the server's small copy
  return (
    <div style={{ minHeight: "100%", background: C.canvas }}>
      {/* patch-hub-parcel-colours: the header takes the parcel's colour (green delivered, red flagged, yellow the rest) */}
      <div data-leap-header="" data-hub-head="" data-parcel-tone={parcelTone(shipment)} style={{ display: "flex", alignItems: "center", gap: 14, padding: "20px 24px", background: parcelFill(shipment).bg }}>
        <button onClick={onBack} aria-label="Back" style={{ width: 38, height: 38, borderRadius: 10, border: `1px solid ${parcelFill(shipment).line}`, background: parcelFill(shipment).chip, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ChevronLeft size={20} color={parcelFill(shipment).ink} /></button>
        <div style={{ minWidth: 0 }}>
          <div style={{ ...disp, fontSize: 22, fontWeight: 800, color: parcelFill(shipment).ink, letterSpacing: "0.01em", fontFamily: "'JetBrains Mono', monospace" }}>{shipment.orderId}</div>
          <div style={{ ...body, fontSize: 12.5, color: parcelFill(shipment).soft, marginTop: 2 }}>{shipment.supplierName}</div>
        </div>
        {parcelNote(shipment, lang) && <div data-testid="parcel-head-note" style={{ ...body, fontSize: 12, fontWeight: 800, color: parcelFill(shipment).ink, background: parcelFill(shipment).chip, borderRadius: 8, padding: "4px 10px" }}>{parcelNote(shipment, lang)}</div>}
        <div style={{ marginLeft: "auto", flexShrink: 0 }}><Badge status={pillStatus(shipment, displayStatusOf(shipment))} /></div>
      </div>
      <HubStepBar status={shipment.status} />

      <div data-hub-cols="" style={{ padding: 20, display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
        {/* ---------------- the work ---------------- */}
        <div data-hub-work="" style={{ flex: "1 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
          <ShipMethodBanner shipment={shipment} lang={lang} />{/* patch-fast-delivery-screens: how to ship this parcel */}
          {/* A free REPLACEMENT for a faulty unit (migration 095): handled like any other shipment, but staff are told what it is. */}
          {shipment.replacementFor && (
            <div style={{ ...body, fontSize: 13, color: C.ink, background: C.amberBg, border: `1px solid #F3D27A`, borderRadius: 12, padding: 12 }}>
              <strong>{t.detail.replacementFor} {shipment.replacementFor}</strong> {t.detail.replacementHint}
            </div>
          )}

          {shipment.together && !shipment.together.released && !["shipped_to_buyer", "flagged"].includes(shipment.status) && (      /* patch-ship-together */
            <div data-testid="together-banner" style={{ ...body, fontSize: 13, lineHeight: 1.5, borderRadius: 12, padding: 12, ...(shipment.together.allHere ? { color: "#145C33", background: "#EAF7EF", border: "1px solid #9FD6B4" } : { color: "#7A4E00", background: "#FFF8E5", border: "1px solid #F0D9A0" }) }}>
              {shipment.together.allHere
                ? (lang === "zh" ? `✓ 此订单的 ${shipment.together.total} 个包裹已全部到齐：请装进同一个箱子，每个包裹填写同一个运单号。` : `✓ All ${shipment.together.total} parcels of this order are here: pack them in one box, and give each the same tracking number.`)
                : (lang === "zh" ? `⏸ 买家要求合并发货。请照常接收并检查此包裹，然后放在暂存架上。还在等待：${(shipment.together.waitingFor || []).join("、")}（已到 ${shipment.together.here}/${shipment.together.total}）。` : `⏸ The buyer asked for one delivery. Receive and inspect this parcel as usual, then keep it on the hold shelf. Still waiting for: ${(shipment.together.waitingFor || []).join(", ")} (${shipment.together.here} of ${shipment.together.total} here).`)}
            </div>
          )}

          {errorMessage && (
            <div style={{ ...body, fontSize: 12.5, color: C.redInk, background: C.redBg, border: `1px solid ${C.red}44`, borderRadius: 10, padding: 10 }}>{errorMessage}</div>
          )}

          {shipment.status === "opened" && !showFlagForm && (
            <InspectionList key={shipment.status} shipmentId={shipmentId} shipment={shipment} token={getStoredToken()} onChange={setInspection} onSessionExpired={onSessionExpired} />
          )}

          {shipment.status === "packed" && !showFlagForm && (
            <ShippingCostCard shipmentId={shipmentId} token={getStoredToken()} onChange={setMayShip} onSessionExpired={onSessionExpired} />
          )}

          {/* patch-parcel-cost-order: the "Shipped to buyer" step (evidence photos, tracking) only once the shipping cost is cleared */}
          {!isTerminal && !showFlagForm && info.next && !(info.next === "shipped_to_buyer" && !mayShip) && (
            <div style={{ ...card, borderTop: `4px solid ${C.signal}`, padding: 20 }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 16 }}>
                <span style={{ width: 40, height: 40, borderRadius: 12, background: "#FDF3D8", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><NextIcon size={20} color={C.onSignal} /></span>
                <div>
                  <div style={{ ...disp, fontSize: 18, fontWeight: 800, color: C.ink, letterSpacing: "-0.01em" }}>{stepText.promptTitle}</div>
                  <div style={{ ...body, fontSize: 12.5, color: C.muted, marginTop: 3, lineHeight: 1.45 }}>{stepText.promptHint}</div>
                </div>
              </div>

              <div style={{ ...cardTitle, marginBottom: 8 }}>{t.detail.evidencePhotos}</div>
              <EvidencePhotoPicker photos={photos} onAdd={handleAddPhoto} onRemove={removePhoto} isUploading={isUploadingPhoto} />

              <div style={{ ...cardTitle, margin: "16px 0 8px" }}>{t.detail.notes}</div>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                style={{ ...body, width: "100%", boxSizing: "border-box", height: 64, borderRadius: 10, border: "1px solid #CFD4DB", padding: 10, fontSize: 13, resize: "none" }}
              />

              {info.next === "shipped_to_buyer" && (
                <>
                  <div style={{ ...cardTitle, margin: "16px 0 8px" }}>{t.detail.trackingNumber}</div>
                  <div style={{ display: "flex", gap: 8 }}>
                  <input
                    aria-label={t.detail.trackingNumber}
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    style={{ ...body, width: "100%", minWidth: 0, boxSizing: "border-box", height: 42, borderRadius: 10, border: "1px solid #CFD4DB", padding: "0 12px", fontSize: 13.5, fontFamily: "'JetBrains Mono', monospace" }}
                  />
                  <CameraButton onClick={() => setScanTracking(true)} label={t.detail.trackingNumber} />
                  </div>
                </>
              )}

              {info.next === "inspected" && <InspectionMissing state={inspection} />}

              {info.next === "packed" && <SupplierLabelTick checked={labelCovered} onChange={setLabelCovered} />}

              {(() => {
                const togetherWait = info.next === "packed" && Boolean(shipment.together && shipment.together.held);      // patch-ship-together
                const blocked = isSubmitting || togetherWait || (info.next === "shipped_to_buyer" && !mayShip) || (info.next === "packed" && !labelCovered) || (info.next === "inspected" && !inspection.ready);
                return (
                  <div data-hub-actions="" style={{ display: "flex", gap: 10, marginTop: 18, flexWrap: "wrap" }}>
                    <button
                      onClick={() => submitStep(info.next)}
                      disabled={blocked}
                      style={{ ...body, flex: "2 1 220px", height: 48, padding: "0 16px", borderRadius: 12, border: blocked ? "none" : "1px solid #E39F0C", background: blocked ? "#D1D5DB" : C.signal, color: C.onSignal, fontWeight: 800, fontSize: 15, cursor: blocked ? "default" : "pointer", boxShadow: blocked ? "none" : "0 1px 0 rgba(255,255,255,0.45) inset, 0 3px 8px rgba(227,159,12,0.35)" }}
                    >
                      {isSubmitting ? t.detail.saving : togetherWait ? (lang === "zh" ? `等待其他包裹（${shipment.together.total - shipment.together.here}）` : `Waiting for ${shipment.together.total - shipment.together.here} more parcel${shipment.together.total - shipment.together.here === 1 ? "" : "s"}`) : stepText.actionLabel}
                    </button>
                    <button
                      onClick={() => { setShowFlagForm(true); setPhotos([]); setNotes(""); setDamageType(""); setErrorMessage(null); }}
                      style={{ ...body, flex: "1 1 160px", height: 48, padding: "0 16px", borderRadius: 12, border: `1px solid ${C.red}`, background: "#fff", color: C.red, fontWeight: 800, fontSize: 13.5, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}
                    >
                      <AlertTriangle size={15} />{t.detail.flagInstead}
                    </button>
                  </div>
                );
              })()}
            </div>
          )}

          {!isTerminal && showFlagForm && (
            <div style={{ ...card, borderTop: `4px solid ${C.red}`, padding: 20 }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 16 }}>
                <span style={{ width: 40, height: 40, borderRadius: 12, background: C.redBg, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><AlertTriangle size={20} color={C.red} /></span>
                <div>
                  <div style={{ ...disp, fontSize: 18, fontWeight: 800, color: C.ink }}>{t.detail.flagTitle}</div>
                  <div style={{ ...body, fontSize: 12.5, color: C.muted, marginTop: 3, lineHeight: 1.45 }}>{t.detail.flagDesc}</div>
                </div>
              </div>

              <div style={{ ...cardTitle, marginBottom: 8 }}>{t.detail.evidencePhotos}</div>
              <EvidencePhotoPicker photos={photos} onAdd={handleAddPhoto} onRemove={removePhoto} isUploading={isUploadingPhoto} />

              <div style={{ ...cardTitle, margin: "16px 0 8px" }}>{t.detail.damageTypeLabel}</div>
              <select
                aria-label={t.detail.damageTypeLabel}
                value={damageType}
                onChange={(e) => setDamageType(e.target.value)}
                style={{ ...body, width: "100%", boxSizing: "border-box", height: 42, borderRadius: 10, border: "1px solid #CFD4DB", padding: "0 10px", fontSize: 13, background: "#fff" }}
              >
                <option value="">{t.detail.damageTypePlaceholder}</option>
                {Object.entries(t.detail.damageTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>

              <div style={{ ...cardTitle, margin: "16px 0 8px" }}>{t.detail.whatsWrong}</div>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                style={{ ...body, width: "100%", boxSizing: "border-box", height: 64, borderRadius: 10, border: "1px solid #CFD4DB", padding: 10, fontSize: 13, resize: "none" }}
              />

              <div style={{ display: "flex", gap: 10, marginTop: 18, flexWrap: "wrap" }}>
                <button
                  onClick={() => submitStep("flagged")}
                  disabled={isSubmitting}
                  style={{ ...body, flex: "2 1 220px", height: 48, padding: "0 16px", borderRadius: 12, border: "none", background: isSubmitting ? "#D1D5DB" : C.red, color: "#fff", fontWeight: 800, fontSize: 15, cursor: isSubmitting ? "default" : "pointer" }}
                >
                  {isSubmitting ? t.detail.saving : t.detail.submitFlag}
                </button>
                <button onClick={() => setShowFlagForm(false)} style={{ ...body, flex: "1 1 140px", height: 48, padding: "0 16px", borderRadius: 12, border: "1px solid #CFD4DB", background: "#fff", color: C.ink, fontWeight: 700, fontSize: 13.5, cursor: "pointer" }}>
                  {t.detail.cancel}
                </button>
              </div>
            </div>
          )}

          {/* No "Confirm delivered" in the hub: the parcel becomes Delivered only with the buyer's code (the driver's QR scan at the door). */}
          {(needsDeliveryConfirmation || shipment.status === "delivered") && <DeliveryStatusCard shipment={shipment} />}

          {isTerminal && !needsFaultReturn && shipment.status !== "delivered" && (
            <div style={{ ...card, borderLeft: `4px solid ${shipment.status === "flagged" && !shipment.resolution ? C.red : C.amber}`, padding: 16, ...body, fontSize: 13.5, color: C.ink, fontWeight: 800 }}>
              {shipment.status === "delivered" ? t.detail.completedBanner
                : shipment.status === "returned_to_supplier" ? t.detail.returnedBanner
                : shipment.status === "discarded_at_hub" ? t.detail.discardedBanner
                : shipment.resolution ? t.detail.resolvedBanners[shipment.resolution] : t.detail.flaggedBanner}
              {shipment.faultCase && !needsFaultReturn && (
                <div style={{ fontWeight: 500, marginTop: 6, color: C.muted, fontSize: 12.5 }}>{t.detail.stage[shipment.faultCase.platformStage]}</div>
              )}
            </div>
          )}

          <HubDeliveryProof proof={shipment.deliveryProof} attempts={shipment.deliveryAttempts} />

          {/* A real fault was confirmed by the platform: this hub has to deal with the faulty unit (migration 091). */}
          {needsFaultReturn && (
            <div style={{ ...card, borderTop: `4px solid ${C.red}`, padding: 20 }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
                <span style={{ width: 40, height: 40, borderRadius: 12, background: C.redBg, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><AlertTriangle size={20} color={C.red} /></span>
                <div>
                  <div style={{ ...disp, fontSize: 18, fontWeight: 800, color: C.ink }}>{t.detail.faultTitle}</div>
                  <div style={{ ...body, fontSize: 12.5, color: C.muted, marginTop: 3, lineHeight: 1.45 }}>{t.detail.faultDesc}</div>
                  <div style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.redInk, marginTop: 6 }}>{t.detail.waitingOnHub}</div>
                </div>
              </div>
              <div style={{ ...cardTitle, marginBottom: 6 }}>{t.detail.faultItems}</div>
              {shipment.faultCase.items.map((i) => (
                <div key={i.productId} style={{ ...body, fontSize: 13, color: C.ink, padding: "2px 0" }}>{i.name || i.productId} × {i.quantity}</div>
              ))}

              {/* Where to send it (migration 092) -- only needed when the unit is going back, not when it is discarded here. */}
              {mode === "return" && (
                shipment.faultCase.returnAddress ? (
                  <div style={{ marginTop: 14, padding: 14, borderRadius: 12, background: C.canvas, border: `1px solid ${C.line}` }}>
                    <div style={{ ...cardTitle, marginBottom: 6 }}>{t.detail.sendTo}</div>
                    <div style={{ ...body, fontSize: 14, fontWeight: 800, color: C.ink }}>{shipment.faultCase.returnAddress.contactName}</div>
                    <div style={{ ...body, fontSize: 13, color: C.ink }}>{shipment.faultCase.returnAddress.phone}</div>
                    <div style={{ ...body, fontSize: 13, color: C.ink, marginTop: 4, whiteSpace: "pre-wrap" }}>{shipment.faultCase.returnAddress.address}</div>
                    <button onClick={() => setShowLabel(true)} style={{ ...body, marginTop: 10, height: 36, padding: "0 14px", borderRadius: 10, border: `1px solid ${C.navy}`, background: "#fff", color: C.navy, fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>{t.detail.printLabel}</button>
                  </div>
                ) : (
                  <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: C.amberBg, color: C.amberInk, ...body, fontSize: 12.5, fontWeight: 700 }}>{t.detail.noReturnAddress}</div>
                )
              )}

              {leapPart ? <div style={{ ...body, margin: "16px 0 12px", padding: "10px 12px", borderRadius: 10, background: C.redBg, color: C.redInk, fontSize: 13, fontWeight: 800 }}>{t.detail.faultItems === "问题商品" ? (mode === "return" ? "平台决定：退回供应商" : "平台决定：在仓库销毁") : (mode === "return" ? "Leap decided: send it back to the supplier" : "Leap decided: discard it at the hub")}</div> : (
              <div data-leap-segments="" style={{ display: "flex", gap: 8, margin: "16px 0 12px" }}>
                {[["return", t.detail.returnOption], ["discard", t.detail.discardOption]].map(([mode, label]) => (
                  <button
                    key={mode}
                    aria-pressed={returnMode === mode}
                    onClick={() => { setReturnMode(mode); setErrorMessage(null); }}
                    style={{ ...body, flex: 1, height: 40, padding: "0 12px", borderRadius: 10, fontSize: 12.5, fontWeight: 800, cursor: "pointer", border: `1px solid ${returnMode === mode ? C.navy : "#CFD4DB"}`, background: returnMode === mode ? C.navy : "#fff", color: returnMode === mode ? "#fff" : C.ink }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              )}

              <div style={{ ...cardTitle, marginBottom: 8 }}>{t.detail.evidencePhotos}</div>
              <EvidencePhotoPicker photos={photos} onAdd={handleAddPhoto} onRemove={removePhoto} isUploading={isUploadingPhoto} />

              {mode === "return" && (
                <>
                  <div style={{ ...cardTitle, margin: "16px 0 8px" }}>{t.detail.returnTracking}</div>
                  <div style={{ display: "flex", gap: 8 }}>
                  <input
                    aria-label={t.detail.returnTracking}
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    style={{ ...body, width: "100%", minWidth: 0, boxSizing: "border-box", height: 42, borderRadius: 10, border: "1px solid #CFD4DB", padding: "0 12px", fontSize: 13.5, fontFamily: "'JetBrains Mono', monospace" }}
                  />
                  <CameraButton onClick={() => setScanTracking(true)} label={t.detail.returnTracking} />
                  </div>
                </>
              )}

              <button
                onClick={() => submitStep(mode === "return" ? "returned_to_supplier" : "discarded_at_hub")}
                disabled={isSubmitting}
                style={{ ...body, width: "100%", marginTop: 16, height: 48, borderRadius: 12, border: "none", background: isSubmitting ? "#D1D5DB" : C.red, color: "#fff", fontWeight: 800, fontSize: 15, cursor: isSubmitting ? "default" : "pointer" }}
              >
                {isSubmitting ? t.detail.saving : mode === "return" ? t.detail.submitReturn : t.detail.submitDiscard}
              </button>
            </div>
          )}
          {showLabel && shipment.faultCase && shipment.faultCase.returnAddress && <ReturnLabel shipment={shipment} onClose={() => setShowLabel(false)} />}
          {scanTracking && <HubScanner purpose="tracking" onResult={(text) => { setTrackingNumber(text); setScanTracking(false); }} onClose={() => setScanTracking(false)} />}

          {/* A false alarm puts the shipment back in the flow, so it is no longer terminal -- tell the
              hub why it is moving again, instead of silently reappearing. */}
          {!isTerminal && shipment.resolution === "continue_processing" && (
            <div style={{ background: C.gaugeBg, borderRadius: 12, padding: 14, ...body, fontSize: 13, color: C.gaugeInk, fontWeight: 800 }}>
              {t.detail.resolvedBanners.continue_processing}
            </div>
          )}

          {/* the history, newest at the bottom, as a timeline */}
          <div data-hub-history="" style={{ ...card, padding: 18 }}>
            <div style={{ ...cardTitle, marginBottom: 14 }}>{t.detail.history}</div>
            {shipment.events.length === 0 && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>{t.detail.noSteps}</div>}
            <div style={{ display: "flex", flexDirection: "column" }}>
              {shipment.events.map((e, idx) => {
                const stepInfo = STEP_INFO[e.step];
                const eventStepText = t.steps[e.step];
                const Icon = stepInfo?.icon || ClipboardCheck;
                const bad = ["flagged", "returned_to_supplier", "discarded_at_hub"].includes(e.step);
                const last = idx === shipment.events.length - 1;
                return (
                  <div key={e.id} style={{ display: "flex", gap: 12 }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }}>
                      <span style={{ width: 30, height: 30, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", background: bad ? C.redBg : C.gaugeBg, border: `2px solid ${bad ? C.red : C.gauge}`, boxSizing: "border-box" }}>
                        <Icon size={14} color={bad ? C.red : C.gaugeInk} />
                      </span>
                      {!last && <span style={{ width: 2, flex: 1, minHeight: 14, background: C.line }} />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0, paddingBottom: last ? 0 : 16 }}>
                      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", paddingTop: 5 }}>
                        <span style={{ ...body, fontSize: 13, fontWeight: 800, color: bad ? C.redInk : C.ink }}>{eventStepText?.label || e.step}</span>
                        <span style={{ ...body, fontSize: 11.5, color: C.muted, marginLeft: "auto" }}>{new Date(e.createdAt).toLocaleString()}</span>
                      </div>
                      {e.notes && <div style={{ ...body, fontSize: 12.5, color: C.ink, marginTop: 4, whiteSpace: "pre-line" }}>{e.notes}</div>}
                      {e.trackingNumber && <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 4 }}>{t.detail.tracking(e.trackingNumber)}</div>}
                      {e.photos.length > 0 && (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                          {e.photos.map((url, i) => (
                            <a key={i} href={photoSrc(url)} target="_blank" rel="noreferrer"><img src={thumbSrc(url)} loading="lazy" alt="" style={{ width: 60, height: 60, objectFit: "cover", borderRadius: 8, border: `1px solid ${C.line}`, display: "block" }} /></a>
                          ))}
                        </div>
                      )}
                      {(e.performer || e.performedBy) && <div style={{ marginTop: 6 }}>{e.performer ? <PersonLine person={e.performer} size={22} /> : <span style={{ ...body, fontSize: 10.5, color: C.muted }}>{t.detail.by(e.performedBy)}</span>}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ---------------- the parcel ---------------- */}
        <div data-hub-side="" style={{ flex: "0 1 300px", minWidth: 260, display: "flex", flexDirection: "column", gap: 14 }}>
          {!(shipment.status === "opened" && !showFlagForm) && (
            <div style={{ ...card, padding: 16 }}>
              <div style={{ ...cardTitle, marginBottom: 10 }}>{t.detail.items}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {shipment.items.map((item, i) => (
                  <div key={i} style={{ ...body, display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: C.ink }}>
                    <span style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{item.name} × {item.quantity}</span>
                    {item.fast && <ShipMethodTag s={item} lang={lang} small />}{/* patch-fast-delivery-screens */}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Where the parcel goes, IN ENGLISH (migration 094): hub staff cannot read an address typed in Arabic. */}
          <div style={{ ...card, padding: 16 }}>
            <div style={{ ...cardTitle, marginBottom: 10 }}>{t.detail.shipTo}</div>
            {shipment.deliveryAddress ? (
              <div style={{ ...body, fontSize: 13.5, color: C.ink, lineHeight: 1.5 }}>
                <div style={{ fontWeight: 800 }}>{shipment.deliveryAddress.recipientName}</div>
                <div>{shipment.deliveryAddress.streetAddress}</div>
                <div>{[shipment.deliveryAddress.city, shipment.deliveryAddress.state, shipment.deliveryAddress.postalCode].filter(Boolean).join(", ")}</div>
                <div>{shipment.deliveryAddress.country}</div>
                {shipment.deliveryAddress.nationalAddress && <div>{shipment.deliveryAddress.nationalAddress}</div>}
                <div style={{ color: C.muted }}>{shipment.deliveryAddress.phone}</div>
                {shipment.deliveryAddress.englishSource === "auto" && (
                  <div style={{ marginTop: 8, padding: 10, borderRadius: 8, background: C.amberBg, color: C.amberInk, fontSize: 12, fontWeight: 700 }}>{t.detail.shipToAuto}</div>
                )}
                <AddressLabelButtons shipmentId={shipmentId} orderId={shipment.orderId} token={getStoredToken()} onError={setErrorMessage} onSessionExpired={onSessionExpired} />
              </div>
            ) : (
              <div style={{ ...body, fontSize: 13, color: C.muted }}>{t.detail.shipToNone}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// The frame (design A + B + C, confirmed with the person via mockup): the side menu; the Board (every parcel by step); the Shipments workbench
// (the list beside the open parcel, no page changes); Shipping costs, Flagged and Delivered are the workbench with that filter; Settings.
const WORKBENCH_FILTER = { shipments: "all", shippingCosts: "packed", flagged: "flagged", delivered: "delivered" };

// patch-two-step-help: Settings -> two-step sign-in: backup codes left, new codes, move to a new phone
// patch-notify-sound: Settings: the chime on or off (saved on the account)
function HubSoundCard() {
  const { lang } = useLang();
  const [on, setOn] = useSoundSetting(SOUND_API, getStoredToken());
  return <div style={{ background: "#fff", border: "1px solid #E4E6EA", borderRadius: 14, margin: "16px 24px", maxWidth: 640 }}><SoundSwitchRow on={on} onChange={setOn} font={body} title={lang === "zh" ? "通知提示音" : "Notification sound"} /></div>;
}

function HubTwoStepCard() {
  const { lang } = useLang();
  return <div style={{ background: "#fff", border: "1px solid #E4E6EA", borderRadius: 14, margin: "16px 24px", maxWidth: 640 }}><TwoStepSecurityCard token={getStoredToken()} lang={lang} /></div>;
}

function HubShell() {
  const { onLogout } = useHub();
  const [view, setView] = useState("board");
  const [openShipmentId, setOpenShipmentId] = useState(null);
  const [focusSearch, setFocusSearch] = useState(0);      // "Scan parcel": the search box is ready for the scanner
  const [phoneFilter, setPhoneFilter] = useState(null);      // patch-hub-mobile-tablet: a step tapped on the phone Board opens the list with its filter
  const screen = useScreen();      // patch-hub-mobile-tablet: phone | tablet | desktop
  const shipments = useHubShipments();
  const returns = useIncomingReturns();
  const conversations = useHubConversations();
  const counts = { ...menuCounts(shipments), returns: returns.count + conversations.unread };
  // patch-notify-sound: a strong chime for a new parcel on its way to the hub, a soft one for anything else new (returns, flags, messages)
  const [soundOn] = useSoundSetting(SOUND_API, getStoredToken());
  useNotifySound(Array.isArray(shipments) ? counts.shipments + counts.shippingCosts + counts.flagged + counts.returns : null,
    Array.isArray(shipments) ? shipments.filter((s) => s.status === "awaiting_receipt").length : null, soundOn);
  const select = (id) => { setView(id); setOpenShipmentId(null); setPhoneFilter(null); };
  const [cameraSignal, setCameraSignal] = useState(0);      // patch-hub-camera-scan
  const findParcel = () => { setView("shipments"); setOpenShipmentId(null); setPhoneFilter(null); setFocusSearch((n) => n + 1); };
  // Scan: the camera on a phone or tablet; on a computer the search box, ready for a handheld scanner
  const scan = () => { if (!canUseCamera()) return findParcel(); setView("shipments"); setOpenShipmentId(null); setPhoneFilter(null); setCameraSignal((n) => n + 1); };
  const pane = { overflowY: "auto", maxHeight: "100vh" };
  const openFromBoard = (id) => { setView("shipments"); setPhoneFilter(null); setOpenShipmentId(id); };

  // patch-hub-mobile-tablet: on a phone one screen at a time, with the bottom bar (hidden while a parcel is open: its step button is pinned there)
  if (screen === "phone") {
    let content;
    const parcelOpen = Boolean(openShipmentId) && !["board", "returns", "settings", "more"].includes(view);
    if (view === "board") content = <HubBoardPhone shipments={shipments} onOpen={openFromBoard} onScan={scan} onSearch={findParcel} onFilter={(v, f) => { setView(v); setOpenShipmentId(null); setPhoneFilter(f); }} />;
    else if (view === "returns") content = <HubReturns returns={returns} conversations={conversations} />;
    else if (view === "settings") content = <><HubPayments /><HubSoundCard /><HubProfilePhoto /><HubTwoStepCard /><ChangePasswordPage onDone={() => setView("more")} onLogout={onLogout} /></>;      // patch-two-step-help
    else if (view === "more") content = <HubMore onSelect={select} counts={counts} />;
    else if (parcelOpen) content = <ShipmentDetailScreen key={openShipmentId} shipmentId={openShipmentId} onBack={() => setOpenShipmentId(null)} />;
    else content = <QueueScreen key={`${view}-${phoneFilter || ""}`} presetFilter={phoneFilter || WORKBENCH_FILTER[view] || "all"} onOpenShipment={setOpenShipmentId} selectedId={null} focusSearch={focusSearch} cameraSignal={cameraSignal} />;
    return (
      <div data-hub-phone="" style={{ ...body, minHeight: "100vh", background: C.canvas }}>
        <style>{HUB_CSS}{HUB_PHONE_CSS}</style>
        <main data-leap-page="" style={{ background: C.canvas, minHeight: "100vh", paddingBottom: parcelOpen ? 0 : "calc(84px + env(safe-area-inset-bottom))", boxSizing: "border-box" }}>{content}</main>
        {!parcelOpen && <HubTabBar view={view} onSelect={select} onScan={scan} counts={counts} />}
      </div>
    );
  }

  const tablet = screen === "tablet";
  let content;
  if (view === "board") {
    content = <HubBoard shipments={shipments} onOpen={openFromBoard} onScan={scan} />;
  } else if (view === "returns") {
    content = <HubReturns returns={returns} conversations={conversations} />;
  } else if (view === "settings") {
    content = <><HubPayments /><HubSoundCard /><HubProfilePhoto /><HubTwoStepCard /><ChangePasswordPage onDone={() => setView("board")} onLogout={onLogout} /></>;      // patch-two-step-help
  } else {
    content = (
      <div style={{ display: "flex", minHeight: "100vh" }}>
        <div data-testid="workbench-list" style={{ ...pane, width: tablet ? 340 : 380, flexShrink: 0, borderRight: `1px solid ${C.line}`, background: C.card, overflowX: "hidden" }}>
          <QueueScreen key={view} presetFilter={WORKBENCH_FILTER[view] || "all"} onOpenShipment={setOpenShipmentId} selectedId={openShipmentId} focusSearch={focusSearch} cameraSignal={cameraSignal} />
        </div>
        <div data-testid="workbench-parcel" style={{ ...pane, flex: 1, minWidth: 0, overflowX: "hidden" }}>
          {openShipmentId ? <ShipmentDetailScreen key={openShipmentId} shipmentId={openShipmentId} onBack={() => setOpenShipmentId(null)} /> : <HubEmptyPane />}
        </div>
      </div>
    );
  }
  return (
    <div style={{ ...body, display: "flex", minHeight: "100vh", background: C.navy }}>
      <style>{HUB_CSS}{tablet ? HUB_PHONE_CSS : ""}</style>
      {tablet ? <HubRail view={view} onSelect={select} counts={counts} /> : <HubMenu view={view} onSelect={select} counts={counts} langToggle={<LangToggle />} />}
      <main style={{ flex: 1, minWidth: 0, background: C.canvas, boxSizing: "border-box" }}>
        <div data-leap-page="" style={{ background: C.canvas, overflow: "hidden", minHeight: "100vh" }}>{content}</div>
      </main>
    </div>
  );
}

export default function LeapHubPortalApp() {
  const [lang, setLang] = useState("zh");
  const t = STRINGS[lang];
  const toggle = () => setLang((l) => (l === "zh" ? "en" : "zh"));

  const [authState, setAuthState] = useState({ status: "checking", user: null });

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthState({ status: "loggedOut", user: null });
      return;
    }
    getCurrentUser(token)
      .then((user) => {
        if (user.role !== "hub_staff") {
          clearToken();
          setAuthState({ status: "loggedOut", user: null });
          return;
        }
        setAuthState({ status: "loggedIn", user });
      })
      .catch(() => {
        clearToken();
        setAuthState({ status: "loggedOut", user: null });
      });
  }, []);

  const handleLoginSuccess = (token, user) => {
    saveToken(token);
    setAuthState({ status: "loggedIn", user });
  };
  const handlePasswordChanged = () => setAuthState((current) => ({ ...current, user: { ...current.user, mustChangePassword: false } }));
  const handleLogout = () => {
    clearToken();
    setAuthState({ status: "loggedOut", user: null });
  };

  return (
    <LangContext.Provider value={{ lang, t, toggle }}>
      {authState.status === "checking" && (
        <div style={{ ...body, display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", color: C.muted, fontSize: 13 }}>{t.checkingSession}</div>
      )}
      {authState.status === "loggedOut" && <LoginPage onLoginSuccess={handleLoginSuccess} />}
      {/* Signed in with a TEMPORARY password (migration 099): choose your own before anything else. */}
      {authState.status === "loggedIn" && authState.user.mustChangePassword && (
        <ChangePasswordPage onDone={handlePasswordChanged} onLogout={handleLogout} />
      )}
      {/* patch-portals-mfa: two-step sign-in is required for hub staff; until it is on, only the setup */}
      {authState.status === "loggedIn" && !authState.user.mustChangePassword && needsTwoStepSetup(authState.user) && (
        <TwoStepSetup token={getStoredToken()} lang={lang} onLogout={handleLogout}
          onDone={() => getCurrentUser(getStoredToken()).then((user) => setAuthState({ status: "loggedIn", user })).catch(handleLogout)} />
      )}
      {authState.status === "loggedIn" && !authState.user.mustChangePassword && !needsTwoStepSetup(authState.user) && (
        <HubContext.Provider value={{ currentUser: authState.user, onLogout: handleLogout, onSessionExpired: handleLogout, onUserChange: (patch) => setAuthState((s) => ({ ...s, user: { ...s.user, ...patch } })) }}>
          <HubShell />
        </HubContext.Provider>
      )}
    </LangContext.Provider>
  );
}
