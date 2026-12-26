import React, { useState, useEffect, useLayoutEffect, useRef, createContext, useContext, useMemo } from "react";
// LEAP portals design, the same as the admin portal (patch-portals-redesign)
import { FONT_IMPORT, C, disp, mono, useBodyFont, SHADOW } from "./theme";
import { exportToExcel } from "./exportToExcel";
import { STATUS_COLOR, PlateChip, Badge, KpiCard, Card, Th, Td } from "./components/ui";
import { CountUpValue } from "./components/CountUp";      // the payout amounts count up from 0
import { PageTabsContext, useGroupTabs, FolderTabs, FilterButtons, toolbarButtonStyle, useSlidingMark, lessMotion, SLIDE_MS, SLIDE_EASE, BrandLogo } from "./components/PageChrome";      // the common page design: header, line, tabs, buttons
import {
  LayoutGrid, PackageSearch, ShoppingBag, RotateCcw, MessageSquare, Wallet, Settings,
  Search, Bell, ChevronRight, ChevronLeft, TrendingUp, Plus, Upload, Download, Check, X,
  Star, MoreHorizontal, FileSpreadsheet, ImagePlus, Truck, Send, AlertTriangle, Store,
  BadgeCheck, Building2, CreditCard, Disc, BatteryMedium, Video, Trash2,
  Lightbulb, Wrench, Fan, Cog, Languages, FileQuestion, LogOut
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar,
} from "recharts";
import { LangContext, useLang } from "./langContext";
import PartOffers from "./PartOffers";      // patch-part-offers
import { useAutoRefresh, setIfChanged, sameData } from "./autoRefresh";
import { SupplierContext, useSupplier } from "./supplierContext";
import LoginPage from "./LoginPage";
import { TwoStepSetup, needsTwoStepSetup, TwoStepSecurityCard } from "./TwoStep";
import OneRowAdd from "./OneRowAdd";      // patch-pick-lists
import AccountSignIn from "./AccountSignIn";      // patch-supplier-no-two-step: Settings > Account & sign-in
import PriceStockPanel from "./PriceStock";      // patch-supplier-bulk-cars      // patch-portals-mfa      // patch-two-step-help: TwoStepSecurityCard
import { NewPassword } from "./NewPassword";      // patch-portal-password
import ApplicationBanner from "./ApplicationBanner";      // patch-supplier-signup
import ResetPassword from "./ResetPassword";      // patch-supplier-forgot-password
import { SupplierSearch, AccountMenu } from "./TopBarTools";      // patch-supplier-search-logo
import { DirectInspectionCard } from "./DirectInspection";      // patch-direct-inspection
import { DeliveryResultCard } from "./DeliveryResult";      // patch-supplier-sees-delivery
// patch-supplier-split-files: Excel (exceljs, about 1 MB) is downloaded only when an Excel file is made or read, not when the portal opens
const loadExcelJS = () => import("exceljs").then((m) => m.default || m);
import { QRCodeSVG } from "qrcode.react";
import {
  getStoredToken, saveToken, clearToken, getCurrentUser, SessionExpiredError,
  fetchPhotosToImprove,      /* patch-product-photos */
  fetchMySupplierProfile, fetchMyProducts, createProduct, updateProduct, bulkUpdateProductPrices, bulkUpdateProducts,
  fetchMyOrders, updateSubOrder, acceptSubOrder, refuseSubOrder, fetchMyReturnCases, fetchMyReturnCaseById, replyToReturnCase, answerMyReturnCase, fetchMyFaultCases, answerFaultCase, fetchMyReturnAddress, saveMyReturnAddress,
  fetchMyOverview,
  uploadProductImage, uploadProductVideo, fetchProductRequirements, API_BASE_URL,
  fetchCategories, fetchPartsForCategory,
  fetchMyMessages, sendMyMessage,
  fetchMyFinance, fetchMyPayoutMethod, updateMyPayoutMethod,
  fetchMyNotifications, fetchUnreadNotificationCount, markNotificationRead, markAllNotificationsRead, fetchMyProductsFitmentForExport,
  bulkImportProducts, checkBulkCars, fetchTemplateLists, matchBulkItemNames, fetchMyDrafts, completeDraftProduct, resubmitRejectedProduct,
  fetchPartRequestQueue, fetchPartRequestDetail, sendPartRequestQuote, saveMyLanguage,
} from "./auth";
import { setMoneyCurrency, fixMoneyDeep, moneySymbol, moneyCurrency } from "./money";
import { vehicleSummary } from "./vehicleLabels";
import OrderVehicle, { OrderVehicleCell, carHeader, carTitle, versionInfo } from "./OrderVehicle";      // patch-supplier-phone-fixes: carTitle, versionInfo
import VehiclePicker from "./VehiclePicker";
import VersionsStep from "./VersionsStep";
import PartShippingBlock from "./PartShippingBlock";
import { partShippingOf, partShippingPartial, findPartByName } from "./partShipping";
import { useVehicleCascade } from "./vehicleCascade";
import { setApiLanguage, apiMessage, uiLocale } from "./serverMessages";
import VerificationPage from "./VerificationPage";
import { tx, tt, withLangs, localeOf, trText, isRtl, ENABLED_LANGS, LANG_SHORT, LANG_NAMES, startLang, savedLang, saveLang, langForCountry, applyTextOverrides, setEnabledLangs, chosenLang } from "./i18n";
import ProductBrowser, { CornerRibbon, pendingChangeText } from "./ProductBrowser";      // patch-moderation-everything: pendingChangeText      // patch-supplier-badges-angled: CornerRibbon
//      // patch-supplier-product-cards      // patch-supplier-verification
import HubInboundLabel from "./HubInboundLabel";
import OpportunitiesPage, { OpportunitiesBox } from "./OpportunitiesPage";      // patch-supplier-gaps: Leap is hiring
import { useDevicePing } from "./DeviceNudge";      // patch-supplier-devices: which device (Suppliers > Devices in the admin portal). patch-supplier-responsive: the "better on a computer" card and tips are gone
import { useScreen, RESPONSIVE_CSS } from "./responsive";      // patch-supplier-responsive
import { createPortal } from "react-dom";
import { reduceMotion, rise, RISE_MS, BOX_GAP_MS, COUNT_MS } from "./riseMotion";      // patch-rise-slow      // patch-rise-motion      // patch-supplier-more-fixes: the payout account window
import InfoTip from "./components/InfoTip";      // patch-supplier-info-tips
import { useSoundSetting, useNotifySound, SoundSwitchRow } from "./notifySound";      // patch-notify-sound
import PhoneNav from "./PhoneNav";      // patch-supplier-responsive
import SupplierHolidays from "./SupplierHolidays";      // patch-supplier-holidays
import { ChinaFields, ChinaSummary, PayoutReceipts, isChinaSupplier, pickCn, cnMissing } from "./ChinaPayoutFields";      // patch-china-payouts: bank + Alipay
import { Target } from "lucide-react";
import { Users as InvestorsIcon } from "lucide-react";      // patch-investors
import InvestorsPage, { investorsOn } from "./InvestorsPage";
import DeleteProductsDialog from "./DeleteProductsDialog";      // patch-supplier-delete-products
import PhotosToImprove from "./PhotosToImprove";      // patch-product-photos
import SmartImport from "./SmartImport";      // patch-smart-import: Products › Add from a file      // patch-investors
import InvestorApp, { InvestorAccept } from "./InvestorApp";      // patch-investors
import { Package as RaPackageIcon, Warehouse as RaWarehouseIcon } from "lucide-react";      // patch-return-address-sign      // the striped 4×4 in supplier -> hub label
import { fetchMenuCounts, markMenuMessagesRead, markMenuPayoutsSeen, menuBadge } from "./menuCounts";      // patch-supplier-nav-counts      // the numbers beside Orders, Returns and Messages in the side menu

/* ============================================================
   LEAP 供应商门户 / Supplier Portal — bilingual (中文 / English)
   同一套品牌体系: Asphalt/Signal/Torque/Gauge/Amber/Red
   字体: Noto Sans SC (中文) · Inter (英文界面) · Barlow Condensed (数字)
   JetBrains Mono (单号/编码，双语言下保持不变)
   ============================================================ */

/* ---------------- Language context ---------------- */

// LangContext and useLang are defined in ./langContext.js (shared with
// LoginPage.jsx) — see that file for why.

/* ---------------- Bilingual copy dictionary ---------------- */

const STRINGS = withLangs({
  zh: {
    badge: "供应商", portalName: "供应商门户", role: "店铺运营", searchPlaceholder: "搜索商品、订单编号…",
    nav: { overview: "概览", products: "商品管理", partRequests: "求购请求", orders: "订单管理", returns: "退货/售后", messages: "消息中心", finance: "财务结算", settings: "店铺设置" },
    verifiedSince: (d) => `已认证供应商 · 入驻于 ${d}`,
    overview: {
      title: "概览", subtitle: "数据每 5 分钟更新一次",
      alert: (a, b, c) => (<span><b>{a}</b> 个新订单待确认，<b>{b}</b> 个商品正在翻译审核中，<b>{c}</b> 个售后案例待回复。</span>),
      kpiPending: "待处理订单", kpiPendingSub: "其中 2 个待确认",
      kpiListings: "在架商品", kpiListingsSub: "共 6 个分类",
      kpiRating: "店铺评分", kpiRatingSub: "履约达标率 96%",
      trendTitle: "近 7 日销售趋势", topProductsTitle: "热销商品",
      stockLabel: "库存",
      days: ["周一", "周二", "周三", "周四", "周五", "周六", "周日"],
    },
    products: {
      title: "商品管理", subtitle: (n) => `共 ${n} 个商品 · 平台展示语言由系统自动翻译`,
      bulkUpload: "批量上传", addProduct: "手动添加商品",
      thProduct: "商品", thCategory: "分类", thClass: "部件类型", thPrice: "价格", thStock: "库存", thFitment: "适配车型", thStatus: "状态",
      filterAll: "全部", filterLowStock: (n) => `库存预警 (${n})`,
      bulkPriceSelected: (n) => `已选择 ${n} 个商品`, bulkPriceUpdate: "批量编辑", export: "导出",
      bulkPriceTitle: "批量调整价格", bulkPricePercent: "百分比", bulkPriceFlat: "固定金额",
      bulkPricePercentHint: "例如：输入 10 表示涨价 10%，输入 -10 表示降价 10%",
      bulkPriceFlatHint: "例如：输入 5 表示每件加 ¥5，输入 -5 表示每件减 ¥5",
      bulkPriceApply: "应用", bulkPriceApplying: "应用中…", bulkPriceCancel: "取消",
      bulkPriceSuccess: (n) => `已成功更新 ${n} 个商品`,
      addForm: {
        title: "手动添加商品", nameLabel: "商品名称（中文）", namePlaceholder: "例如：RIDEX 前刹车盘（通风型 300mm）",
        categoryLabel: "商品分类", categories: ["刹车系统", "发动机", "电气系统", "滤清器", "悬挂系统", "照明系统"],
        oemLabel: "零件编号 / OEM 编号", oemPlaceholder: "例如：34116792218",
        priceLabel: "售价（¥ 人民币）", stockLabel: "库存数量",
        fitmentLabel: "适配车型（品牌 / 车型 / 年份）", fitmentPlaceholder: "例如：宝马 / 1系(F20) / 2015–2019",
        descLabel: "商品描述", descPlaceholder: "材质、工艺、认证信息等",
        imageLabel: "商品图片", imageHint: "点击或拖拽上传图片（建议 1000×1000px 以上）",
        cancel: "取消", submit: "提交平台审核",
        savedKeepFitment: "商品已添加。车型信息已保留，可继续添加同一车型的其他商品。",
      },
      bulk: {
        title: "批量上传商品", templateTitle: "批量导入模板（.xlsx）", templateSub: "包含商品信息与车型适配字段，请勿更改表头",
        download: "下载模板", dropHint: "点击选择 .xlsx 文件",
      },
    },
    orders: {
      title: "订单管理", subtitle: "订单仅通过平台系统分配，无法与买家直接联系",
      filters: ["全部", "待确认", "备货中", "已发货", "异常/纠纷"],
      thId: "订单编号", thRegion: "买家地区", thItems: "商品", thAmount: "金额", thStatus: "状态", export: "导出",
      detailTitle: "订单详情", itemsTitle: "商品明细", qty: "数量",
      shippingTitle: "发货信息", regionNote: (r) => `买家收货地区：${r}（系统不显示买家详细联系方式，如有问题请通过平台客服沟通）`,
      carrierLabel: "选择物流公司", carriers: ["顺丰国际 (SF International)", "中国邮政国际 (China Post)", "DHL Express", "第三方海外仓专线"],
      trackingLabel: "运单号", trackingPlaceholder: "请输入运单号", markShipped: "标记已发货",
      lockedAtHub: "此包裹已到达质检仓，无法再在这里修改。如果仓库发现问题，平台会联系您，您可在“退货/售后”页回复。",
      lockedCancelled: "买家已取消此部分订单，无需再处理。",
      updateTracking: "更新运单号",
      forwardOnlyHint: "状态只能向前推进（待确认 → 备货中 → 已发货），无法退回。仓库收货前仍可更正运单号；收货后将无法再修改。",
      actionsTitle: "操作", acceptOrder: "确认接单", contactPlatform: "联系平台客服", markOOS: "标记缺货",
      labelTitle: "质检中心运单标签", labelHint: "打印此标签并贴在包裹上，质检中心员工到货后扫描即可直接调出此运单记录。",
      labelRecipient: "收件方（质检中心）", labelOrder: "订单编号", printLabel: "打印标签",
    },
    returns: {
      title: "退货 / 售后", subtitle: "所有售后案例均由平台受理并转达，供应商无需直接联系买家",
      relatedOrder: (o) => `关联订单 ${o}`, noteLabel: "平台备注",
      replyPlaceholder: "请输入回复内容，例如是否同意退货、补发或说明原因…",
      cancel: "取消", submitReply: "提交回复", replyButton: "回复平台",
    },
    replacement: {
      title: "换货请求", subtitle: "平台质检确认部分商品存在质量问题，请告知您能否补发替换件。",
      orderLabel: (o) => `订单 ${o}`, itemsLabel: "问题商品",
      question: "您能否补发替换件？", yes: "可以补发", no: "无法补发",
      etaLabel: "预计发出日期", noteLabel: "备注（可选）", notePlaceholder: "例如：库存充足 / 需要等待生产……",
      submit: "提交回复", submitting: "提交中…", errEta: "请选择预计发出日期。", errChoose: "请先选择“可以补发”或“无法补发”。",
      answeredYes: (d) => `您已回复：可以补发，预计 ${d} 发出`, answeredNo: "您已回复：无法补发",
      statusLabels: { awaiting_supplier: "等待您的回复", awaiting_admin: "等待平台决定", refund_pending: "平台正在为买家退款", completed: "已结案" },
      hubNone: "问题商品尚未退回", hubReturned: "问题商品已退回给您", hubDiscarded: "问题商品已在仓库销毁", returnTracking: "退回运单号",
      replacementShipA: "已确认补发。请在“订单”页发运补发订单", replacementShipB: "到质检仓。该订单对买家免费；您按原销售价格获得一次货款，故障商品不再结算。",
      evidenceTitle: "质检证据", evidenceKind: "问题类型", evidenceNote: "质检员备注", evidenceNoPhotos: "质检员没有上传照片。",
      photoOpen: "点击放大", photoClose: "关闭", photoOriginal: "打开原图",
      damageTypes: { physical_damage: "外观损坏", water_damage: "进水损坏", missing_parts: "缺少配件", wrong_item: "商品错发", other: "其他" },
      loadError: "无法加载换货请求：",
    },
    messages: {
      title: "消息中心", subtitle: "仅可与 Leap 平台沟通，系统不提供与买家的直接聊天渠道",
      inputPlaceholder: "输入消息（中文）…",
      loading: "加载中…", couldNotLoad: "无法加载消息：",
      noMessagesYet: "暂无消息。开始对话吧。",
      showOriginal: "显示原文", showTranslation: "显示译文",
      translationUnavailable: "（自动翻译暂不可用 — 显示原文）",
    },
    notifications: {
      title: "通知", couldNotLoad: "无法加载通知：",
      noNotificationsYet: "暂无通知。",
      markAllRead: "全部标记为已读",
    },
    finance: {
      title: "财务与结算",
      subtitle: () => "金额以人民币 (¥) 计，按您自己设定的价格 × 数量。订单何时可结算取决于您的结算方式。",
      terms: { before_shipping: () => "接单后即结算", hub_arrival: () => "到达质检中心后结算", after_delivery: () => "送达买家后结算", after_return_window: () => "退货期结束后结算", days_after_shipping: (d) => `发货至质检中心后 ${d} 天结算` },
      termBanner: (text) => `您的结算方式：${text}`,
      kpiRecover: "待扣回", kpiRecoverSub: (n) => (n > 0 ? `${n} 个订单，将从下次结算中扣除` : "无"),
      ordersTitle: "订单结算进度", thOrder: "订单", thState: "状态", thDue: "到期日", thAmount: "金额", thWhy: "说明",
      states: { owed: "可结算", recover: "付款后被取消/退货", not_due: "未到期", on_hold: "暂缓" },
      adjTitle: "Leap 已放款", adjIntro: "以下款项因货物在 Leap 处受损而由 Leap 支付给您，已包含在上方金额中，并将计入您的下一次付款。", adjOriginal: "原订单", adjShipping: "国内运费",
      kpiReady: "可结算金额", kpiReadySub: (n) => `${n} 个订单已到期`,
      kpiWaiting: "未到期", kpiWaitingSub: (n, days, next) => `${n} 个订单${next ? ` · 下一笔 ${next}` : ""}`,
      kpiPaid: "累计已结算", kpiPaidSub: (date) => (date ? `最近一次：${date}` : "暂无结算记录"),
      kpiCommission: "佣金比例", kpiCommissionSub: "按类目设定",
      kpiCommissionNone: "—", kpiCommissionNoneSub: "上架商品后显示",
      recordsTitle: "结算记录", emptyRecords: "暂无结算记录。订单送达并过退货期后，Leap 会记录结算，并显示在这里。",
      thDate: "记录日期", thOrders: "订单数", thSales: "销售额", thCommission: "平台佣金", thPayout: "结算金额", thNotes: "备注",
      returnCaseNote: "有未处理退货申请的订单暂缓结算；退货被拒绝的订单照常结算。付款后被取消或退货的订单金额将从下次结算中扣除。", loadError: "无法加载财务数据：",
      bankTitle: "收款账户",
    },
    settings: {
      title: "店铺设置", subtitle: "企业资质与联系信息",
      companyTitle: "企业信息", companyName: "公司名称", country: "所在国家/地区", contactEmail: "联系邮箱",
      verification: "认证状态", verificationStates: { verified: "已认证", pending: "审核中", more_info: "需补充资料", rejected: "未通过" },
      returnAddress: {
        title: "退货地址", help: "平台质检仓发现商品存在质量问题时，会把问题商品退回到这个地址。请填写您的快递能够送达的详细地址（可使用中文）。",
        contactName: "联系人", phone: "联系电话", address: "详细地址", save: "保存", saving: "保存中…", saved: "已保存",
        notSet: "尚未填写——质检仓将不知道把问题商品寄到哪里。", errRequired: "请填写联系人、联系电话和详细地址。", loadError: "无法加载退货地址：",
      },
      notifTitle: "通知设置",
      toggles: ["新订单提醒", "库存不足预警", "结算到账通知", "翻译审核结果通知"],
    },
    statusProduct: { active: "上架中", translating: "翻译审核中", inactive: "已下架", rejected: "已拒绝" },
    statusOrder: { pending: "待确认", preparing: "备货中", shipped: "已发货", delivered: "已送达", dispute: "异常/纠纷", cancelled: "已取消", canceled: "已取消", refused: "已拒绝", returned: "已退货", accepted: "已接单", in_transit: "运输中", at_hub: "已到质检中心", completed: "已完成" },
    statusReturn: { awaiting: "待供应商回复", inProgress: "处理中", approved: "已批准", rejected: "已驳回", completed: "已完成" },
    statusPayout: { paid: "已结算", pending: "待结算", calculating: "统计中" },
  },
  en: {
    badge: "Supplier", portalName: "Supplier portal", role: "Store Operator", searchPlaceholder: "Search products, order numbers…",
    nav: { overview: "Overview", products: "Products", partRequests: "Part Requests", orders: "Orders", returns: "Returns", messages: "Messages", finance: "Finance", settings: "Settings" },
    verifiedSince: (d) => `Verified supplier · Joined ${d}`,
    overview: {
      title: "Overview", subtitle: "Data refreshes every 5 minutes",
      alert: (a, b, c) => (<span><b>{a}</b> new orders awaiting confirmation, <b>{b}</b> listings in translation review, <b>{c}</b> return case(s) awaiting your reply.</span>),
      kpiPending: "Pending orders", kpiPendingSub: "2 awaiting confirmation",
      kpiListings: "Active listings", kpiListingsSub: "Across 6 categories",
      kpiRating: "Store rating", kpiRatingSub: "96% fulfillment SLA",
      trendTitle: "Sales trend (last 7 days)", topProductsTitle: "Top products",
      stockLabel: "Stock",
      days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    },
    products: {
      title: "Products", subtitle: (n) => `${n} products · buyer-facing text is translated automatically`,
      bulkUpload: "Bulk upload", addProduct: "Add product",
      thProduct: "Product", thCategory: "Category", thClass: "Classification", thPrice: "Price", thStock: "Stock", thFitment: "Fitment", thStatus: "Status",
      filterAll: "All", filterLowStock: (n) => `Low stock (${n})`,
      bulkPriceSelected: (n) => `${n} selected`, bulkPriceUpdate: "Bulk edit", export: "Export",
      bulkPriceTitle: "Bulk price adjustment", bulkPricePercent: "Percentage", bulkPriceFlat: "Flat amount",
      bulkPricePercentHint: "e.g. enter 10 for a 10% increase, -10 for a 10% decrease",
      bulkPriceFlatHint: "e.g. enter 5 to add ¥5 per item, -5 to subtract ¥5 per item",
      bulkPriceApply: "Apply", bulkPriceApplying: "Applying…", bulkPriceCancel: "Cancel",
      bulkPriceSuccess: (n) => `Successfully updated ${n} product(s)`,
      addForm: {
        title: "Add product", nameLabel: "Product name (Chinese)", namePlaceholder: "e.g. RIDEX Front Brake Disc, Vented 300mm",
        categoryLabel: "Category", categories: ["Brake System", "Engine", "Electrical", "Filters", "Suspension", "Lighting"],
        oemLabel: "Part / OEM number", oemPlaceholder: "e.g. 34116792218",
        priceLabel: "Price (¥ RMB)", stockLabel: "Stock quantity",
        fitmentLabel: "Fitment (make / model / years)", fitmentPlaceholder: "e.g. BMW / 1 Series (F20) / 2015\u20132019",
        descLabel: "Description", descPlaceholder: "Materials, construction, certifications, etc.",
        imageLabel: "Product images", imageHint: "Click or drag to upload (1000\u00d71000px or larger recommended)",
        cancel: "Cancel", submit: "Submit for platform review",
        savedKeepFitment: "Product added. Vehicle fitment kept \u2014 keep adding more products for the same vehicle.",
      },
      bulk: {
        title: "Bulk upload products", templateTitle: "Bulk import template (.xlsx)", templateSub: "Includes product and fitment fields \u2014 do not change the header row",
        download: "Download template", dropHint: "Click to choose an .xlsx file",
      },
    },
    orders: {
      title: "Orders", subtitle: "Orders are routed by the platform only \u2014 no direct contact with buyers",
      filters: ["All", "Pending", "Preparing", "Shipped", "Dispute"],
      thId: "Order", thRegion: "Buyer region", thItems: "Items", thAmount: "Amount", thStatus: "Status", export: "Export",
      detailTitle: "Order details", itemsTitle: "Order items", qty: "Qty",
      shippingTitle: "Shipping", regionNote: (r) => `Buyer's region: ${r} (buyer contact details are not shown \u2014 use Platform Support for anything you need)`,
      carrierLabel: "Carrier", carriers: ["SF International", "China Post International", "DHL Express", "Third-party overseas warehouse line"],
      trackingLabel: "Tracking number", trackingPlaceholder: "Enter tracking number", markShipped: "Mark as shipped",
      lockedAtHub: "This parcel has reached the inspection hub, so it can't be changed here any more. If the hub finds a problem, the platform will contact you and you can reply under Returns.",
      lockedCancelled: "The buyer cancelled this part, so there is nothing more to do.",
      updateTracking: "Update tracking number",
      forwardOnlyHint: "Status only moves forward (Pending → Preparing → Shipped) and can't be undone. You can still correct the tracking number until the hub receives the parcel; after that nothing can be changed.",
      actionsTitle: "Actions", acceptOrder: "Accept order", contactPlatform: "Contact Platform Support", markOOS: "Mark out of stock",
      labelTitle: "Inspection hub shipping label", labelHint: "Print this and attach it to the package \u2014 hub staff can scan it on arrival to jump straight to this shipment.",
      labelRecipient: "Recipient (inspection hub)", labelOrder: "Order reference", printLabel: "Print label",
    },
    returns: {
      title: "Returns / Warranty", subtitle: "All cases are handled and relayed by the Platform \u2014 no direct buyer contact needed",
      relatedOrder: (o) => `Related order ${o}`, noteLabel: "Platform note",
      replyPlaceholder: "Enter your reply \u2014 e.g. whether you accept the return, a replacement, or an explanation…",
      cancel: "Cancel", submitReply: "Submit reply", replyButton: "Reply to Platform",
    },
    replacement: {
      title: "Replacement requests", subtitle: "Leap's inspection confirmed a fault. Please tell us whether you can send a replacement.",
      orderLabel: (o) => `Order ${o}`, itemsLabel: "Faulty items",
      question: "Can you send a replacement?", yes: "Yes, I can replace it", no: "No, I can't",
      etaLabel: "Date you can send it", noteLabel: "Note (optional)", notePlaceholder: "e.g. We have stock / Needs to be produced…",
      submit: "Send answer", submitting: "Sending…", errEta: "Choose the date you can send the replacement.", errChoose: "Choose “Yes, I can replace it” or “No, I can't” first.",
      answeredYes: (d) => `You answered: yes, you can replace it by ${d}`, answeredNo: "You answered: no, you can't replace it",
      statusLabels: { awaiting_supplier: "Waiting for your answer", awaiting_admin: "Waiting for Leap's decision", refund_pending: "Leap is refunding the buyer", completed: "Closed" },
      hubNone: "The faulty unit has not been sent back yet", hubReturned: "The faulty unit was sent back to you", hubDiscarded: "The faulty unit was discarded at the hub", returnTracking: "Return tracking number",
      replacementShipA: "A replacement is confirmed. Please ship order", replacementShipB: "to the inspection hub from your Orders page. It is free for the buyer; you are paid for it once, as for the original sale, and nothing for the faulty unit.",
      evidenceTitle: "Inspection evidence", evidenceKind: "Kind of problem", evidenceNote: "Inspector's note", evidenceNoPhotos: "The inspector did not upload photos.",
      photoOpen: "Click to enlarge", photoClose: "Close", photoOriginal: "Open original",
      damageTypes: { physical_damage: "Physical damage", water_damage: "Water damage", missing_parts: "Missing parts", wrong_item: "Wrong item", other: "Other" },
      loadError: "Could not load replacement requests: ",
    },
    messages: {
      title: "Messages", subtitle: "You can only message the Leap platform team \u2014 there is no direct buyer chat",
      inputPlaceholder: "Type a message (Chinese)…",
      loading: "Loading…", couldNotLoad: "Could not load messages: ",
      noMessagesYet: "No messages yet. Start the conversation.",
      showOriginal: "Show original", showTranslation: "Show translation",
      translationUnavailable: "(auto-translation unavailable — showing original)",
    },
    notifications: {
      title: "Notifications", couldNotLoad: "Could not load notifications: ",
      noNotificationsYet: "No notifications yet.",
      markAllRead: "Mark all read",
    },
    finance: {
      title: "Finance & Payouts",
      subtitle: () => "Amounts are in RMB (¥): your own price × quantity. When an order is paid depends on your payment terms.",
      terms: { before_shipping: () => "paid as soon as you accept the order", hub_arrival: () => "paid when it arrives at the inspection hub", after_delivery: () => "paid when it is delivered to the buyer", after_return_window: () => "paid after the return window", days_after_shipping: (d) => `paid ${d} day${d === 1 ? "" : "s"} after you ship to the inspection hub` },
      termBanner: (text) => `Your payment terms: ${text}`,
      kpiRecover: "To recover", kpiRecoverSub: (n) => (n > 0 ? `${n} order${n === 1 ? "" : "s"}, taken off your next payout` : "Nothing"),
      ordersTitle: "Orders and when they are paid", thOrder: "Order", thState: "Status", thDue: "Due on", thAmount: "Amount", thWhy: "Why",
      states: { owed: "Ready to be paid", recover: "Cancelled or returned after payment", not_due: "Not due yet", on_hold: "On hold" },
      adjTitle: "Released by Leap", adjIntro: "Leap is paying you these for a shipment that was damaged while in Leap's care. They are included in the amount above and in your next payout.", adjOriginal: "Original order", adjShipping: "Local shipping",
      kpiReady: "Ready to be paid", kpiReadySub: (n) => `${n} order${n === 1 ? "" : "s"} due`,
      kpiWaiting: "Not due yet", kpiWaitingSub: (n, days, next) => `${n} order${n === 1 ? "" : "s"}${next ? ` · next on ${next}` : ""}`,
      kpiPaid: "Paid out so far", kpiPaidSub: (date) => (date ? `Last payout ${date}` : "No payouts yet"),
      kpiCommission: "Commission rate", kpiCommissionSub: "Set per category",
      kpiCommissionNone: "—", kpiCommissionNoneSub: "Shown once you have listings",
      recordsTitle: "Payout history", emptyRecords: "No payouts yet. Once your delivered orders clear the return window, Leap records a payout and it appears here.",
      returnCaseNote: "An order with an open return waits until it is decided; a rejected return is paid as normal. An order cancelled or returned after it was paid is taken off your next payout.", loadError: "Could not load your finance data: ",
      thDate: "Date recorded", thOrders: "Orders", thSales: "Sales", thCommission: "Commission", thPayout: "Payout", thNotes: "Notes",
      bankTitle: "Payout account",
    },
    settings: {
      title: "Shop settings", subtitle: "Business credentials and contact information",
      companyTitle: "Company information", companyName: "Company name", country: "Country", contactEmail: "Contact email",
      verification: "Verification status", verificationStates: { verified: "Verified", pending: "Pending review", more_info: "More information needed", rejected: "Not approved" },
      returnAddress: {
        title: "Return address", help: "If the inspection hub finds a faulty item, it is sent back to this address. Enter an address your courier can deliver to, in whatever language your courier needs.",
        contactName: "Contact name", phone: "Phone number", address: "Full address", save: "Save", saving: "Saving…", saved: "Saved",
        notSet: "Not entered yet — the inspection hub will not know where to send a faulty item.", errRequired: "Enter a contact name, a phone number and the full address.", loadError: "Could not load your return address: ",
      },
      notifTitle: "Notification settings",
      toggles: ["New order alerts", "Low stock warnings", "Payout notifications", "Translation review results"],
    },
    statusProduct: { active: "Active", translating: "In translation review", inactive: "Inactive", rejected: "Rejected" },
    statusOrder: { pending: "Pending", preparing: "Preparing", shipped: "Shipped", delivered: "Delivered", dispute: "Dispute", cancelled: "Cancelled", canceled: "Cancelled", refused: "Refused", returned: "Returned", accepted: "Accepted", in_transit: "In transit", at_hub: "At the hub", completed: "Completed" },
    statusReturn: { awaiting: "Awaiting your reply", inProgress: "In progress", approved: "Approved", rejected: "Rejected", completed: "Completed" },
    statusPayout: { paid: "Paid", pending: "Pending", calculating: "Calculating" },
  },
});


/* ---------------- Mock data (language-neutral keys, bilingual text) ---------------- */

// COMPANY removed — TopBar/sidebar/Settings now use real data via
// SupplierContext (see supplierContext.js) rather than a hardcoded mock.

const PRODUCTS = [
  { id: "sku1", name: withLangs({ zh: "RIDEX 前刹车盘（通风型 300mm）", en: "RIDEX Front Brake Disc, Vented 300mm" }), cat: withLangs({ zh: "刹车系统", en: "Brake System" }), price: 254, stock: 320, fit: withLangs({ zh: "宝马 1系 (F20)", en: "BMW 1 Series (F20)" }), status: "active", icon: Disc },
  { id: "sku2", name: withLangs({ zh: "RIDEX 后刹车盘（实心型 290mm）", en: "RIDEX Rear Brake Disc, Solid 290mm" }), cat: withLangs({ zh: "刹车系统", en: "Brake System" }), price: 168, stock: 12, fit: withLangs({ zh: "宝马 1系 (F20)", en: "BMW 1 Series (F20)" }), status: "active", icon: Disc },
  { id: "sku3", name: withLangs({ zh: "博世 陶瓷刹车片套装（前）", en: "Bosch Ceramic Brake Pad Set (Front)" }), cat: withLangs({ zh: "刹车系统", en: "Brake System" }), price: 298, stock: 210, fit: withLangs({ zh: "宝马 1系 / 丰田 凯美瑞", en: "BMW 1 Series / Toyota Camry" }), status: "active", icon: Disc },
  { id: "sku4", name: withLangs({ zh: "点火线圈总成", en: "Ignition Coil Pack" }), cat: withLangs({ zh: "发动机", en: "Engine" }), price: 218, stock: 96, fit: withLangs({ zh: "宝马 1系 / 本田 思域", en: "BMW 1 Series / Honda Civic" }), status: "translating", icon: Cog },
  { id: "sku5", name: withLangs({ zh: "散热风扇总成 12V", en: "Radiator Cooling Fan Assembly, 12V" }), cat: withLangs({ zh: "冷却系统", en: "Cooling" }), price: 465, stock: 0, fit: withLangs({ zh: "丰田 凯美瑞", en: "Toyota Camry" }), status: "inactive", icon: Fan },
  { id: "sku6", name: withLangs({ zh: "LED 大灯灯泡套装", en: "LED Headlight Bulb Set" }), cat: withLangs({ zh: "照明系统", en: "Lighting" }), price: 199, stock: 540, fit: withLangs({ zh: "通用车型", en: "Universal fit" }), status: "active", icon: Lightbulb },
];
// NOTE: PRODUCTS above is still used by OverviewPage's "top products"
// widget only — ProductsPage itself now fetches real data (see below).
// This is a documented scope boundary, not an oversight: Overview stays
// mock for this pass, same as the admin dashboard's Payouts/Tickets
// pages did before those got wired in later passes.

// ORDERS mock array removed — OrdersPage and OrderDetailPanel now fetch
// real data from GET /supplier/me/orders.

// RETURNS mock array removed — ReturnsPage now fetches real data from
// GET /returns/supplier/me.

/* ---------------- Shared UI bits ---------------- */

function LangToggle({ compact = false }) {
  const { lang, toggle, setLang } = useLang();
  const next = ENABLED_LANGS[(ENABLED_LANGS.indexOf(lang) + 1) % ENABLED_LANGS.length];
  // compact (the menu collapsed): one button that goes to the next language
  if (compact) return (
    <button type="button" onClick={toggle} aria-label={LANG_NAMES[next]} title={LANG_NAMES[next]} style={{
      width: 36, height: 30, borderRadius: 8, border: `1px solid ${MENU.line}`, background: "transparent", color: MENU.text, cursor: "pointer", fontSize: 11, fontWeight: 800,
      fontFamily: next === "zh" ? "'Noto Sans SC', sans-serif" : "'Inter', sans-serif",
    }}>{next === "zh" ? "中" : LANG_SHORT[next]}</button>
  );
  return (
    <div style={{ display: "flex", border: `1px solid ${MENU.line}`, borderRadius: 8, overflow: "hidden" }}>
      {ENABLED_LANGS.map(l => (
        <button key={l} onClick={() => lang !== l && setLang(l)} title={LANG_NAMES[l]} style={{
          border: "none", cursor: "pointer", padding: "5px 10px", fontSize: 11, fontWeight: 700,
          fontFamily: l === "zh" ? "'Noto Sans SC', sans-serif" : "'Inter', sans-serif",
          background: lang === l ? "#fff" : "transparent", color: lang === l ? C.ink : MENU.text,
        }}>{LANG_SHORT[l]}</button>
      ))}
    </div>
  );
}

// Every page's header (the common page design, the same as the admin portal's): the title and its description on the left; search, notifications and
// the supplier's name on the right; then a line; then the page's tabs (its own name, or `tabs`: { label, tabs: [{ id, label }], activeId, onSelect }).
function TopBar({ title, subtitle, tabs, tabsAside = null }) {
  const { t, lang } = useLang();
  const { profile, unreadNotificationCount, onOpenNotifications } = useSupplier();
  const font = useBodyFont();
  const pageTab = useGroupTabs();
  const displayName = profile ? profile.name : "";
  const hasTabs = Boolean((tabs && tabs.tabs.length > 0) || pageTab);
  return (
    <div data-leap-header="" style={{ position: "relative", background: `linear-gradient(120deg, ${C.navyDeep} 0%, ${C.navy} 55%, ${C.navySoft} 130%)`, padding: hasTabs ? "24px 32px 0" : "24px 32px 26px" }}>
    <span aria-hidden="true" style={{ position: "absolute", inset: "0 0 55% 0", background: "linear-gradient(180deg, rgba(255,255,255,0.07), rgba(255,255,255,0))", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 320px", minWidth: 0 }}>
        <div style={{ ...font, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: C.signal, marginBottom: 6 }}>{tx(lang, "LEAP 供应商", "LEAP supplier")}</div>
        <div style={{ ...font, fontSize: 28, lineHeight: "34px", fontWeight: 800, letterSpacing: "-0.02em", color: "#fff", display: "flex", alignItems: "center", gap: 10 }}>{title}{subtitle && subtitle !== "…" && <InfoTip dark size={20} text={subtitle} testId="page-info" />}</div>      {/* patch-supplier-info-tips: the page description is behind the "i" */}
      </div>
      <div data-leap-header-tools="" style={{ display: "flex", alignItems: "center", gap: 14, flexShrink: 0 }}>
        <SupplierSearch />
        <button
          type="button"
          aria-label={t.notifications.title}
          style={{ position: "relative", width: 40, height: 40, boxSizing: "border-box", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 10, cursor: onOpenNotifications ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}
          onClick={onOpenNotifications}
        >
          <Bell size={17} color="#fff" />
          {unreadNotificationCount > 0 && (
            <div style={{
              position: "absolute", top: -6, insetInlineEnd: -6, minWidth: 18, height: 18, borderRadius: 999,
              background: C.red, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px", boxSizing: "border-box",
            }}>
              <span style={{ ...font, fontSize: 10, fontWeight: 700, color: "#fff" }}>{unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}</span>
            </div>
          )}
        </button>
        <AccountMenu />
      </div>
    </div>
    {tabs && tabs.tabs.length > 0
      ? (tabsAside ? <div data-leap-tabs-row="" style={{ position: "relative", display: "flex", alignItems: "flex-end", gap: 12 }}><div style={{ flex: 1, minWidth: 0 }}><FolderTabs dark label={tabs.label} tabs={tabs.tabs} activeId={tabs.activeId} onSelect={tabs.onSelect} maxVisible={tabs.maxVisible || 7} /></div>{tabsAside}</div>      /* patch-products-layout: something beside the tabs (the Products search) */
        : <FolderTabs dark label={tabs.label} tabs={tabs.tabs} activeId={tabs.activeId} onSelect={tabs.onSelect} maxVisible={tabs.maxVisible || 7} />)
      : pageTab && <FolderTabs dark label={pageTab.label} tabs={pageTab.tabs} activeId={pageTab.activeId} onSelect={pageTab.onSelect} />}
    </div>
  );
}

/* ---------------- Pages ---------------- */

// Real supplier analytics (confirmed scope, picked from a list of 10
// real options): revenue+volume over time, top-selling products,
// order status breakdown, low-stock products at a glance, and payout
// summary. Shared shape used by both this supplier portal's own
// Overview page (below) and the admin dashboard's equivalent section
// (an admin picks which real supplier to view).
// patch-overview-range: "Today / Last 7 days / Last month" on the Revenue and the Orders-per-day boxes (each box remembers its choice).
// A day counts when its day began less than 1, 7 or 30 days ago (today = the day that is going on now).
const RANGES = ["today", "7", "30"];
const rangeName = (lang, k) => (k === "today" ? tx(lang, "今天", "Today") : k === "7" ? tx(lang, "近 7 天", "Last 7 days") : tx(lang, "近一个月", "Last month"));
const inRange = (day, r) => { const age = Date.now() - new Date(day).getTime(); return age >= 0 && age < (r === "today" ? 1 : Number(r)) * 86400000; };
function useRange(key, first) {
  const [r, setR] = useState(() => { try { const v = window.localStorage.getItem("leap.overviewRange." + key); return RANGES.includes(v) ? v : first; } catch { return first; } });
  const set = (v) => { setR(v); try { window.localStorage.setItem("leap.overviewRange." + key, v); } catch { /* storage blocked: the choice lasts until the page closes */ } };
  return [r, set];
}
// patch-readable-lists: our own small list (white, dark navy text, the chosen one light gold with a tick): the browser's own list took the navy page's white text
function RangeSelect({ value, onChange, lang, testId }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <span ref={boxRef} style={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
      <button type="button" data-testid={testId} aria-haspopup="listbox" aria-expanded={open} aria-label={tx(lang, "时间范围", "Time range")} onClick={() => setOpen((x) => !x)}
        style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(255,255,255,0.1)", color: "#fff", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 8, padding: "5px 10px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
        {rangeName(lang, value)}<span aria-hidden="true" style={{ color: "#F9B317", fontSize: 12 }}>▾</span>
      </button>
      {open && (
        <span role="listbox" style={{ position: "absolute", top: "calc(100% + 6px)", insetInlineEnd: 0, minWidth: 170, background: "#FFFFFF", borderRadius: 10, boxShadow: "0 12px 26px -8px rgba(0,0,0,0.45)", padding: 5, zIndex: 20, display: "flex", flexDirection: "column" }}>
          {RANGES.map((k) => (
            <button key={k} type="button" role="option" aria-selected={k === value} data-testid={`${testId}-${k}`} onClick={() => { onChange(k); setOpen(false); }}
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 7, border: "none", background: k === value ? "#FDF1D3" : "#FFFFFF", color: "#0B3146", fontSize: 13.5, fontWeight: k === value ? 800 : 600, cursor: "pointer", fontFamily: "inherit", textAlign: "start", whiteSpace: "nowrap" }}>
              {rangeName(lang, k)}{k === value && <span aria-hidden="true" style={{ color: "#B07D00" }}>✓</span>}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
// Today: two big numbers instead of one lonely bar
function TodayNumbers({ items }) {
  return (
    <div style={{ display: "flex", gap: 36, alignItems: "center", height: "100%", padding: "0 8px" }}>
      {items.map(([label, value]) => (
        <div key={label}>
          <div style={{ fontSize: 11, color: C.muted, fontWeight: 600 }}>{label}</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: C.ink, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>{value}</div>
        </div>
      ))}
    </div>
  );
}

function SupplierAnalyticsSection({ analytics, lang, part = "all" }) {
  // An order status in the supplier's language (the order lists use the same names).
  const { t } = useLang();
  const statusName = (k) => (t && t.statusOrder && t.statusOrder[k]) || String(k).replace(/_/g, " ");
  const [range, setRange] = useRange("revenue", "30");      // patch-overview-range
  const inPeriod = analytics.revenueAndVolume.filter((d) => inRange(d.day, range));
  const revenueTrend = inPeriod.map((d) => ({
    d: new Date(d.day).toLocaleDateString(uiLocale(), { month: "short", day: "numeric" }),
    revenue: d.revenue,
    orders: d.orderCount,
  }));
  const l = {
    revenueTitle: tx(lang, "收入趋势（近 30 天）", "Revenue trend (last 30 days)"),
    topProductsTitle: tx(lang, "畅销商品", "Top-selling products"),      // patch-overview-zh-same: not the same title as "Top products (by units sold)"
    statusTitle: tx(lang, "订单状态分布", "Order status breakdown"),
    lowStockTitle: tx(lang, "库存预警", "Low-stock products"),
    payoutTitle: tx(lang, "结算汇总", "Payout summary"),
    totalPaid: tx(lang, "历史已付款总额", "Total paid out"),
    amountOwed: tx(lang, "当前应付金额", "Current amount owed"),
    noRevenue: tx(lang, "近 30 天暂无收入数据", "No revenue in the last 30 days."),
    noProducts: tx(lang, "暂无销售数据", "No sales data yet."),
    noLowStock: tx(lang, "暂无库存预警商品", "Nothing low on stock right now."),
    units: tx(lang, "件", "units"),
  };

  return (
    <>
      {(part === "all" || part === "top" || part === "payout") && (
      <div data-testid="payout-summary" style={{ display: "flex", gap: 16, flex: 1 }}>
        <Card title={l.payoutTitle} style={{ flex: 1 }}>
          <div style={{ padding: "18px 20px", display: "flex", gap: 24 }}>
            <div>
              <div style={{ fontSize: 11, color: C.muted, fontWeight: 600 }}>{l.totalPaid}</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: C.ink, marginTop: 4, fontVariantNumeric: "tabular-nums" }}><CountUpValue value={analytics.payoutSummary.totalPaid} format={cny} /></div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: C.muted, fontWeight: 600 }}>{l.amountOwed}</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: analytics.payoutSummary.amountOwed > 0 ? C.gauge : C.ink, marginTop: 4, fontVariantNumeric: "tabular-nums" }}><CountUpValue value={analytics.payoutSummary.amountOwed} format={cny} /></div>
            </div>
          </div>
        </Card>
      </div>
      )}

      {(part === "all" || part === "rest") && (
      <>
      <Card title={`${tx(lang, "收入", "Revenue")} · ${rangeName(lang, range)}`} action={<RangeSelect value={range} onChange={setRange} lang={lang} testId="revenue-range" />}>      {/* patch-overview-range */}
        <div style={{ padding: "10px 18px 4px", height: 140 }}>
          {range === "today" ? (
            <TodayNumbers items={[[tx(lang, "今日收入", "Today's revenue"), cny(inPeriod.reduce((s, d) => s + d.revenue, 0))], [tx(lang, "今日订单", "Today's orders"), inPeriod.reduce((s, d) => s + d.orderCount, 0)]]} />
          ) : revenueTrend.length === 0 ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", fontSize: 12.5, color: C.muted }}>{range === "7" ? tx(lang, "近 7 天暂无收入数据", "No revenue in the last 7 days.") : l.noRevenue}</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueTrend} margin={{ insetInlineStart: 0, insetInlineEnd: 10, top: 6, bottom: 0 }}>
                <CartesianGrid stroke={C.line} vertical={false} />
                <XAxis dataKey="d" tick={{ fontSize: 11, fill: C.muted }} axisLine={{ stroke: C.line }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: C.muted }} axisLine={false} tickLine={false} width={40} />
                <Tooltip formatter={(v, name) => [name === "revenue" ? `${moneySymbol()}${Number(v).toFixed(2)}` : v, name === "revenue" ? (tx(lang, "收入", "Revenue")) : (tx(lang, "订单", "Orders"))]} contentStyle={{ fontSize: 12, borderRadius: 8, border: `1px solid ${C.line}` }} />
                <Bar dataKey="revenue" fill={C.signal} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {part === "all" && (
      <div style={{ display: "flex", gap: 16 }}>
        <Card title={l.topProductsTitle} style={{ flex: 1 }}>
          <div style={{ padding: 6 }}>
            {analytics.topProducts.length === 0 && <div style={{ padding: 20, textAlign: "center", fontSize: 12.5, color: C.muted }}>{l.noProducts}</div>}
            {analytics.topProducts.map((p, i) => (
              <div key={p.productId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderBottom: i < analytics.topProducts.length - 1 ? `1px solid ${C.line}` : "none" }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>{p.name}</span>
                <span style={{ fontSize: 12, color: C.muted }}>{p.unitsSold} {l.units} · {cny(p.revenue)}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card title={l.statusTitle} style={{ flex: 1 }}>
          <div style={{ padding: 12 }}>
            {analytics.statusBreakdown.length === 0 && <div style={{ padding: 20, textAlign: "center", fontSize: 12.5, color: C.muted }}>{l.noProducts}</div>}
            {analytics.statusBreakdown.map((s) => {
              const total = analytics.statusBreakdown.reduce((sum, x) => sum + x.count, 0);
              const pct = total > 0 ? (s.count / total) * 100 : 0;
              return (
                <div key={s.status} style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 3 }}>
                    <span style={{ textTransform: "capitalize", fontWeight: 600 }}>{statusName(s.status)}</span>
                    <span style={{ color: C.muted }}>{s.count}</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 3, background: C.line, overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${pct}%`, background: C.signal, borderRadius: 3 }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
      )}

      {part === "all" && analytics.lowStockProducts.length > 0 && (
        <Card title={l.lowStockTitle}>
          <div style={{ padding: 6 }}>
            {analytics.lowStockProducts.slice(0, 8).map((p, i) => (
              <div key={p.productId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderBottom: i < Math.min(analytics.lowStockProducts.length, 8) - 1 ? `1px solid ${C.line}` : "none" }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>{p.name}</span>
                <span style={{ fontSize: 12, color: p.stockQuantity === 0 ? C.red : C.amber, fontWeight: 700 }}>{p.stockQuantity} / {p.lowStockThreshold}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
      </>
      )}

      {part === "topSelling" && (
        <Card title={l.topProductsTitle} style={{ flex: 1 }}>
          <div style={{ padding: 6 }}>
            {analytics.topProducts.length === 0 && <div style={{ padding: 20, textAlign: "center", fontSize: 12.5, color: C.muted }}>{l.noProducts}</div>}
            {analytics.topProducts.map((p, i) => (
              <div key={p.productId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderBottom: i < analytics.topProducts.length - 1 ? `1px solid ${C.line}` : "none" }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>{p.name}</span>
                <span style={{ fontSize: 12, color: C.muted }}>{p.unitsSold} {l.units} · {cny(p.revenue)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {part === "status" && (
        <Card title={l.statusTitle} style={{ flex: 1 }}>
          <div style={{ padding: 12 }}>
            {analytics.statusBreakdown.length === 0 && <div style={{ padding: 20, textAlign: "center", fontSize: 12.5, color: C.muted }}>{l.noProducts}</div>}
            {analytics.statusBreakdown.map((s) => {
              const total = analytics.statusBreakdown.reduce((sum, x) => sum + x.count, 0);
              const pct = total > 0 ? (s.count / total) * 100 : 0;
              return (
                <div key={s.status} style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 3 }}>
                    <span style={{ textTransform: "capitalize", fontWeight: 600 }}>{statusName(s.status)}</span>
                    <span style={{ color: C.muted }}>{s.count}</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 3, background: C.line, overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${pct}%`, background: C.signal, borderRadius: 3 }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {part === "lowStock" && (
        <Card title={l.lowStockTitle} style={{ flex: 1 }}>
          <div data-testid="low-stock" style={{ padding: 6 }}>
            {analytics.lowStockProducts.length === 0 && <div style={{ padding: 20, textAlign: "center", fontSize: 12.5, color: C.muted }}>{l.noLowStock}</div>}
            {analytics.lowStockProducts.slice(0, 8).map((p, i) => (
              <div key={p.productId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderBottom: i < Math.min(analytics.lowStockProducts.length, 8) - 1 ? `1px solid ${C.line}` : "none" }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>{p.name}</span>
                <span style={{ fontSize: 12, color: p.stockQuantity === 0 ? C.red : C.amber, fontWeight: 700 }}>{p.stockQuantity} / {p.lowStockThreshold}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}

// ---------------------------------------------------------------- RMB: the supplier portal shows the supplier's own price in yuan (¥), never dollars
const cny = (n) => `${moneySymbol()}${Number(n).toLocaleString(uiLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;      // patch-supplier-currency: the supplier's currency

// ---------------------------------------------------------------- Overview: how the orders ended up (one pie chart)
const OUTCOME_TEXT = withLangs({
  en: { title: "Orders", total: "Total orders", succeeded: "Succeeded (delivered)", inProgress: "In progress", cancelled: "Refused / cancelled", returned: "Returns", empty: "No orders yet." },
  zh: { title: "订单", total: "订单总数", succeeded: "成功（已送达）", inProgress: "进行中", cancelled: "已拒绝 / 已取消", returned: "退货", empty: "暂无订单。" },
});
function OrderOutcomesCard({ outcomes, lang, style }) {
  const x = OUTCOME_TEXT[lang];
  const slices = [
    { key: "succeeded", color: C.gauge }, { key: "inProgress", color: C.signal }, { key: "cancelled", color: C.red }, { key: "returned", color: C.muted },
  ];
  const total = Number(outcomes.total) || 0;
  const R = 56, CIRC = 2 * Math.PI * R;
  let used = 0;
  return (
    <Card title={x.title} style={style}>
      <div data-testid="outcomes-pie" style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 14px" }}>
        <svg width="80" height="80" viewBox="0 0 140 140" role="img" style={{ flexShrink: 0 }} aria-label={`${x.total}: ${total}`}>
          <circle cx="70" cy="70" r={R} fill="none" stroke={C.line} strokeWidth="22" />
          {total > 0 && slices.map((s) => {
            const n = Number(outcomes[s.key]) || 0;
            if (n === 0) return null;
            const dash = (n / total) * CIRC;
            const el = <circle key={s.key} data-testid={`outcome-slice-${s.key}`} cx="70" cy="70" r={R} fill="none" stroke={s.color} strokeWidth="22" strokeDasharray={`${dash} ${CIRC - dash}`} strokeDashoffset={-used} transform="rotate(-90 70 70)" />;
            used += dash;
            return el;
          })}
          <text x="70" y="68" textAnchor="middle" data-testid="outcomes-total" style={{ fontSize: 26, fontWeight: 700, fill: C.ink }}>{total}</text>
          <text x="70" y="86" textAnchor="middle" style={{ fontSize: 10.5, fill: C.muted }}>{x.total}</text>
        </svg>
        <div style={{ flex: 1, minWidth: 0 }}>
          {total === 0 && <div style={{ fontSize: 12.5, color: C.muted }}>{x.empty}</div>}
          {slices.map((s) => {
            const n = Number(outcomes[s.key]) || 0;
            return (
              // patch-overview-zh-same: colour | name | number + share, in fixed columns, so Chinese keeps the English shape (names break only between words)
              <div key={s.key} data-testid={`outcome-${s.key}`} style={{ display: "grid", gridTemplateColumns: "11px minmax(0, 1fr) auto", columnGap: 8, alignItems: "center", padding: "4px 0", borderBottom: `1px solid ${C.line}` }}>      {/* patch-orders-box-fit: smaller, so the Orders box fits its 230 px without a scroll bar */}
                <i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: s.color }} />
                <span style={{ fontSize: 12, lineHeight: 1.25, wordBreak: "keep-all", overflowWrap: "break-word" }}>{x[s.key]} <span style={{ color: C.muted, fontSize: 10.5, whiteSpace: "nowrap" }}>· {total > 0 ? `${Math.round((n / total) * 100)}%` : "0%"}</span></span>
                <b style={{ fontSize: 13, textAlign: "end", whiteSpace: "nowrap" }}>{n}</b>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- Answer countdown (confirmed with the person via mockup)
// How long the supplier has left to accept or refuse a new order: from the moment it is assigned (or sent again) until respondBy,
// out of answerWindowHours (Orders > Rules in the admin). Colours: more than 50% left = green; 50% to 10% = red; the last 10% = dark red, blinking;
// time up = "Overdue". Shown in the orders list and, large, in the order's answer box. Ticks every second.
const COUNTDOWN_COLORS = {
  ok: { fg: "#17663a", bg: "#e3f6ea", t1: "#1f9d6b", t2: "#17663a" },
  mid: { fg: "#d92d20", bg: "#fde7e7", t1: "#f04438", t2: "#d92d20" },
  hot: { fg: "#ffffff", bg: "#7a0f0f", t1: "#9b1c1c", t2: "#7a0f0f" },
  over: { fg: "#ffffff", bg: "#3d0707", t1: "#3d0707", t2: "#2a0505" },
};
const COUNTDOWN_TEXT = withLangs({
  en: { hours: "hours", min: "min", sec: "sec", overdue: "Overdue", times: (n) => `${n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`} time`, by: "Answer by", after: "After that the order is given to another supplier.", hot: "Less than 10% of the time left: please answer now.", head: "Answer within" },
  zh: { hours: "小时", min: "分", sec: "秒", overdue: "已超时", times: (n) => `第${n}次`, by: "请在此时间前答复", after: "超时后，订单将转给其他供应商。", hot: "剩余时间不足 10%：请立即答复。", head: "答复剩余" },
});
function useNowTick(enabled) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!enabled) return undefined; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [enabled]);
  return now;
}
function answerLeft(order, now) {
  if (!order || order.status !== "pending" || order.acceptedAt || order.refusedAt || !order.respondBy) return null;
  const end = new Date(order.respondBy).getTime(); if (!Number.isFinite(end)) return null;
  const windowMs = Math.max(1, Number(order.answerWindowHours || 24)) * 3600000;
  const ms = end - now; const frac = Math.max(0, Math.min(1, ms / windowMs));
  const level = ms <= 0 ? "over" : frac > 0.5 ? "ok" : frac > 0.1 ? "mid" : "hot";
  const s = Math.max(0, Math.floor(ms / 1000));
  return { ms, frac, level, h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
const two = (n) => String(n).padStart(2, "0");
// in the orders list
function AnswerCountdownChip({ order }) {
  const { lang } = useLang();
  const T = COUNTDOWN_TEXT[lang];
  const now = useNowTick(Boolean(order && order.respondBy && order.status === "pending"));
  const left = answerLeft(order, now);
  if (!left) return <span style={{ color: "#9aa5b1" }}>—</span>;
  const c = COUNTDOWN_COLORS[left.level];
  return (
    <div data-testid={`answer-countdown-${order.subOrderId}`}>
      <span className={left.level === "hot" ? "leap-blink" : undefined} style={{ display: "inline-flex", alignItems: "center", gap: 6, borderRadius: 8, padding: "4px 9px", fontWeight: 800, fontSize: 12, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", color: c.fg, background: c.bg }}>
        {left.level === "over" ? T.overdue : `⏱ ${two(left.h)}:${two(left.m)}:${two(left.s)}`}
      </span>
      {left.level !== "over" && <div style={{ width: 70, height: 4, borderRadius: 9, background: "#eef1f5", overflow: "hidden", marginTop: 4 }}><i style={{ display: "block", height: "100%", width: `${Math.round((1 - left.frac) * 100)}%`, background: c.t2 }} /></div>}
    </div>
  );
}
// large, in the order's answer box
function AnswerCountdownBig({ order }) {
  const { lang } = useLang();
  const T = COUNTDOWN_TEXT[lang];
  const now = useNowTick(true);
  const left = answerLeft(order, now);
  if (!left) return null;
  const c = COUNTDOWN_COLORS[left.level];
  const tile = (n, label) => (
    <span style={{ position: "relative", background: `linear-gradient(${c.t1} 50%, ${c.t2} 50%)`, color: "#fff", borderRadius: 8, minWidth: 58, padding: "8px 4px 5px", textAlign: "center", boxShadow: "0 3px 6px rgba(0,0,0,.2)" }}>
      <b style={{ display: "block", fontSize: 28, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{two(n)}</b>
      <small style={{ fontSize: 9.5, opacity: 0.8 }}>{label}</small>
      <span aria-hidden="true" style={{ position: "absolute", insetInlineStart: 0, insetInlineEnd: 0, top: "50%", height: 1, background: "rgba(0,0,0,.35)" }} />
    </span>
  );
  const colon = <span style={{ fontWeight: 900, color: c.t2, fontSize: 22, alignSelf: "center" }}>:</span>;
  const deadline = new Date(order.respondBy).toLocaleString(localeOf(lang), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div data-testid="answer-countdown" role="timer" aria-live="off" style={{ marginTop: 10 }}>
      {left.level === "over" ? (
        <div style={{ textAlign: "center", fontWeight: 900, fontSize: 18, color: c.fg, background: c.bg, borderRadius: 8, padding: "10px 0" }}>{T.overdue}</div>
      ) : (
        <div className={left.level === "hot" ? "leap-blink" : undefined} dir="ltr" style={{ display: "flex", gap: 4, justifyContent: "center" }}>
          {tile(left.h, T.hours)}{colon}{tile(left.m, T.min)}{colon}{tile(left.s, T.sec)}
        </div>
      )}
      {left.level !== "over" && <div style={{ height: 8, borderRadius: 9, background: "#f0e2c2", overflow: "hidden", marginTop: 8 }}><i style={{ display: "block", height: "100%", width: `${Math.round((1 - left.frac) * 100)}%`, background: c.t2 }} /></div>}
      <div style={{ fontSize: 12, color: C.muted, textAlign: "center", marginTop: 6 }}>{T.by} <b style={{ color: C.ink }}>{deadline}</b>{order.timesSent > 1 ? ` · ${T.times(order.timesSent)}` : ""}. {T.after}</div>
      {left.level === "hot" && <div style={{ marginTop: 8, fontSize: 12, background: "#fff", border: "1px solid #f2b8b2", color: "#7a0f0f", borderRadius: 8, padding: "8px 10px", fontWeight: 700 }}>{T.hot}</div>}
      <style>{"@keyframes leapBlink{50%{opacity:.55}}.leap-blink{animation:leapBlink 1s infinite}"}</style>
    </div>
  );
}

// ---------------------------------------------------------------- Orders: a NEW order is accepted or refused (24 hours to answer)
const ANSWER_TEXT = withLangs({
  en: {
    title: "Waiting for your answer", accept: "✓ Accept order", refuse: "✕ Refuse order", back: "Back", confirm: "Refuse order",
    acceptHint: "Accept = the same steps as before: preparing, then ship to the hub. After you accept, the order can no longer be refused here.",
    left: (h) => `Please answer within ${h} hour${h === 1 ? "" : "s"}: after that Leap is told.`, overdue: "The answer was due: Leap has been told. Please answer now.",
    refuseTitle: "Refuse this order?", refuseHint: "Only your part. Choose the reason: some reasons ask Leap first, and your part is cancelled only if Leap decides so.", notePlaceholder: "Write a short note", noteLabel: "Short note (required)",
    reasons: { out_of_stock: ["Out of stock", "stock set to 0"], price_changed: ["Price changed: I can't sell at this price", "ask Leap for a new price"], discontinued: ["Part discontinued", "it stops being sold"], cannot_ship_in_time: ["Can't ship in time", "ask Leap for more days"], other: ["Other", "Leap decides"] },
    // patch-refusal-requests: what the supplier asks Leap, and Leap's answer
    priceLabel: "New price per piece", priceNow: (p) => `now ${p}`, priceHint: "Leap can confirm up to 10% more. The price changes only if Leap confirms.",
    daysLabel: "Days needed to ship (1 to 10)", sendToLeap: "Send to Leap", noRequest: "Leap did not accept your earlier request: refusing again cancels your part.",
    waiting: "Waiting for Leap's decision", askedPrice: "You asked for", askedDays: (d) => `You asked for ${d} days to ship`, askedNote: "Your note",
    waitingHint: "The countdown has stopped. You will be told in the order as soon as Leap decides.",
    declined: "Leap did not accept your request. Please accept the order on the original terms, or refuse it (your part is then cancelled).",
    confirmedPrice: "Leap confirmed your new price. The order is accepted: please prepare and ship it.", confirmedDays: (d) => `Leap confirmed ${d} days to ship. The order is accepted.`, confirmed: "Leap confirmed your request. The order is accepted.", leapNote: "Leap's note",
    refused: (reason) => `You refused this order${reason ? `: ${reason}` : ""}.`,
  },
  zh: {
    title: "等待您的答复", accept: "✓ 接受订单", refuse: "✕ 拒绝订单", back: "返回", confirm: "拒绝订单",
    acceptHint: "接受 = 与以前相同的步骤：备货，然后发往中转仓。接受后，此订单无法在此处再被拒绝。",
    left: (h) => `请在 ${h} 小时内答复，否则将通知 Leap。`, overdue: "答复已超时，已通知 Leap。请立即答复。",
    refuseTitle: "拒绝此订单？", refuseHint: "仅涉及您的这部分。请选择原因：部分原因会先请 Leap 决定，只有 Leap 决定时才会取消。", notePlaceholder: "请简要说明", noteLabel: "简要说明（必填）",
    reasons: { out_of_stock: ["缺货", "库存将设为 0"], price_changed: ["价格变动：无法按此价格销售", "向 Leap 申请新价格"], discontinued: ["零件已停产", "将停止销售"], cannot_ship_in_time: ["无法按时发货", "向 Leap 申请更多天数"], other: ["其他", "由 Leap 决定"] },
    priceLabel: "新的单价", priceNow: (p) => `现价 ${p}`, priceHint: "Leap 最多可确认上涨 10%。只有 Leap 确认后价格才会更改。",
    daysLabel: "需要几天发货（1 到 10）", sendToLeap: "发送给 Leap", noRequest: "Leap 未接受您之前的申请：再次拒绝将取消您的这部分。",
    waiting: "等待 Leap 决定", askedPrice: "您申请的价格", askedDays: (d) => `您申请 ${d} 天内发货`, askedNote: "您的说明",
    waitingHint: "倒计时已停止。Leap 决定后会在订单中通知您。",
    declined: "Leap 未接受您的申请。请按原条件接受订单，或拒绝（您的这部分将被取消）。",
    confirmedPrice: "Leap 已确认您的新价格，订单已接受：请备货并发货。", confirmedDays: (d) => `Leap 已确认 ${d} 天内发货，订单已接受。`, confirmed: "Leap 已确认您的申请，订单已接受。", leapNote: "Leap 的说明",
    refused: (reason) => `您已拒绝此订单${reason ? `：${reason}` : ""}。`,
  },
});
function refusedText(lang, order) {
  const a = ANSWER_TEXT[lang];
  const label = order.refusalReason && a.reasons[order.refusalReason] ? a.reasons[order.refusalReason][0] : "";
  return a.refused(label);
}
// patch-refusal-requests: the supplier's request to Leap (shown while Leap decides), and Leap's answer (shown on the order afterwards)
function RequestWaiting({ order }) {
  const { lang } = useLang();
  const a = ANSWER_TEXT[lang];
  const rq = order.refusalRequest || {};
  return (
    <div data-testid="request-waiting">
      <b>⏳ {a.waiting}</b>
      {order.refusalReason === "price_changed" && Array.isArray(rq.prices) && <div>{a.askedPrice}: {rq.prices.map((p) => { const it = (order.items || []).find((i) => i.productId === p.productId); return `${it ? orderItemName(it, lang) : ""} ${cny(p.asked)}${p.was != null ? ` (${a.priceNow(cny(p.was))})` : ""}`; }).join(lang === "zh" ? "，" : ", ")}</div>}
      {order.refusalReason === "cannot_ship_in_time" && rq.days ? <div>{a.askedDays(rq.days)}</div> : null}
      {order.refusalReason === "other" && order.refusalNote ? <div>{a.askedNote}: {order.refusalNote}</div> : null}
      {(order.noRequest || ["out_of_stock", "discontinued"].includes(order.refusalReason)) && a.reasons[order.refusalReason] ? <div>{tx(lang, "您的原因", "Your reason")}: {a.reasons[order.refusalReason][0]}{order.refusalNote && order.refusalReason !== "other" ? ` · ${order.refusalNote}` : ""}</div> : null}      {/* patch-leap-decides-share */}
      <div style={{ fontSize: 11.5, color: C.muted, marginTop: 4 }}>{a.waitingHint}</div>
    </div>
  );
}
function RequestDecisionNote({ order }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const a = ANSWER_TEXT[lang];
  const rq = order.refusalRequest;
  if (!rq || !["declined", "confirmed"].includes(rq.status)) return null;
  if (rq.status === "declined" && !order.canAccept) return null;
  if (rq.status === "confirmed" && ["shipped", "delivered", "cancelled"].includes(order.status)) return null;
  const good = rq.status === "confirmed";
  if (good) return <ConfirmedByLeap order={order} />;      // patch-leap-decides-share
  const text = !good ? a.declined : order.refusalReason === "price_changed" ? a.confirmedPrice : order.refusalReason === "cannot_ship_in_time" ? a.confirmedDays(rq.days) : a.confirmed;
  return (
    <div data-testid="request-decision" role="status" style={{ ...font, fontSize: 12.5, lineHeight: 1.5, borderRadius: 8, padding: 10, background: good ? "#E4F5EC" : "#FDECEA", color: good ? "#14532D" : C.red, border: `1px solid ${good ? "#B9E2CB" : "#F3C1BC"}` }}>
      {text}
      {rq.adminNote ? <div style={{ marginTop: 4, color: C.ink }}><b>{a.leapNote}:</b> {rq.adminNote}</div> : null}
    </div>
  );
}
// patch-leap-decides-share: Leap's confirmation of the supplier's request, made hard to miss: a big green box with a ✓, what was confirmed and, for extra
// days, the ship-by time with a countdown (red once it has passed)
// patch-replacement-accepted: a replacement order (already accepted): what it replaces and the ship-by date, red once it has passed
function ReplacementNote({ order, compact = false }) {
  const { lang } = useLang();
  const font = useBodyFont();
  if (!order.replacementFor) return null;
  const by = order.replacementShipBy ? new Date(`${order.replacementShipBy}T23:59:59`) : null;
  const late = Boolean(by) && order.status === "preparing" && by.getTime() < Date.now();
  const day = by ? by.toLocaleDateString(localeOf(lang), { month: "short", day: "numeric" }) : null;
  if (compact) return <span data-testid={`row-replacement-${order.subOrderId}`} style={{ ...font, display: "inline-flex", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 800, whiteSpace: "nowrap", background: late ? "#FDECEA" : "#E6EDFC", color: late ? C.red : "#2350B8" }}>{tx(lang, "补发", "Replacement")}{day && order.status === "preparing" ? ` · ${tx(lang, `${day} 前发货`, `ship by ${day}`)}` : ""}</span>;
  return (
    <div role="status" data-testid="replacement-note" style={{ ...font, fontSize: 13, lineHeight: 1.5, borderRadius: 10, padding: "10px 12px", background: late ? "#FDECEA" : "#E6EDFC", color: late ? "#7F1D1D" : "#1E3A8A", border: `1px solid ${late ? "#F3C1BC" : "#C8D6F6"}` }}>
      <b>{tx(lang, `补发订单（原订单 ${order.replacementFor}）· 已接受`, `Replacement for order ${order.replacementFor} · already accepted`)}</b>
      <div>{order.status === "preparing" ? (day ? tx(lang, `请在 ${day} 前发往质检中心${late ? "（已超过您承诺的日期）" : ""}。本订单对买家免费。`, `Ship it to the inspection hub by ${day}${late ? " (the date you promised has passed)" : ""}. It is free for the buyer.`) : tx(lang, "请尽快发往质检中心。本订单对买家免费。", "Ship it to the inspection hub soon. It is free for the buyer.")) : tx(lang, "本订单对买家免费。", "It is free for the buyer.")}</div>
    </div>
  );
}
function leapWhen(d, lang) {
  const two = (n) => String(n).padStart(2, "0");
  const time = `${two(d.getHours())}:${two(d.getMinutes())}`;
  return lang === "zh" ? `${d.getMonth() + 1}月${d.getDate()}日 ${time}` : `${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })} ${time}`;
}
function leapLeft(ms, lang) {
  const mins = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(mins / 1440); const h = Math.floor((mins % 1440) / 60); const m = mins % 60;
  if (d > 0) return lang === "zh" ? `${d}天 ${h}时` : `${d}d ${h}h`;
  return lang === "zh" ? `${h}时 ${m}分` : `${h}h ${m}m`;
}
function leapShipBy(order) {
  const rq = order.refusalRequest || {};
  const days = order.refusalReason === "cannot_ship_in_time" && rq.status === "confirmed" && rq.days ? Number(rq.days) : 0;
  if (!days || !rq.decidedAt) return null;
  const t = new Date(rq.decidedAt).getTime() + days * 86400000;
  return Number.isFinite(t) ? new Date(t) : null;
}
function ConfirmedByLeap({ order }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const a = ANSWER_TEXT[lang];
  const rq = order.refusalRequest || {};
  const shipBy = leapShipBy(order);
  const now = useNowTick(Boolean(shipBy) && order.status === "preparing");
  const late = Boolean(shipBy) && shipBy.getTime() <= now;
  const prices = order.refusalReason === "price_changed" && Array.isArray(rq.prices) ? rq.prices : null;
  const days = order.refusalReason === "cannot_ship_in_time" && rq.days ? Number(rq.days) : null;
  const ink = late ? "#7F1D1D" : "#14532D"; const edge = late ? C.red : "#1E9D6B"; const bg = late ? "#FDECEA" : "#E4F5EC";
  const title = prices
    ? (prices.length === 1 ? tx(lang, `新价格已确认 · ${cny(prices[0].asked)} / 件`, `New price confirmed · ${cny(prices[0].asked)} / pc`) : tx(lang, "新价格已确认 · 订单已接受", "New prices confirmed · Order accepted"))
    : tx(lang, "Leap 已确认 · 订单已接受", "Leap confirmed · Order accepted");
  const line = prices
    ? tx(lang, "订单已接受：请备货并发货。", "The order is accepted: please prepare and ship it.")
    : days
      ? (shipBy ? tx(lang, `请在 ${days} 天内发货（截止 ${leapWhen(shipBy, lang)}）`, `Ship within ${days} day${days === 1 ? "" : "s"}, by ${leapWhen(shipBy, lang)}`) : a.confirmedDays(days))
      : tx(lang, "请备货并发货。", "Please prepare and ship it.");
  return (
    <div data-testid="request-decision" data-confirmed="1" role="status" style={{ ...font, display: "flex", alignItems: "center", gap: 14, background: bg, border: `2px solid ${edge}`, borderRadius: 14, padding: 16, color: ink, boxShadow: "0 2px 10px rgba(30,157,107,.18)" }}>
      <div aria-hidden="true" style={{ width: 48, height: 48, borderRadius: "50%", background: edge, color: "#fff", fontSize: 26, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{late ? "!" : "✓"}</div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.3 }}>{title}</div>
        <div style={{ fontSize: 13, lineHeight: 1.5, marginTop: 2 }}>{line}</div>
        {prices && prices.length > 1 && <div style={{ fontSize: 12.5, marginTop: 4 }}>{prices.map((p) => { const it = (order.items || []).find((i) => i.productId === p.productId); return `${it ? orderItemName(it, lang) : ""} ${cny(p.asked)}`; }).join(lang === "zh" ? "，" : ", ")}</div>}
        {rq.adminNote ? <div style={{ fontSize: 12.5, marginTop: 6, color: C.ink }}><b>{a.leapNote}:</b> {rq.adminNote}</div> : null}
      </div>
      {shipBy && (
        <div data-testid="ship-by-countdown" className={late ? "leap-blink" : undefined} style={{ marginInlineStart: "auto", textAlign: "center", background: "#fff", borderRadius: 10, padding: "8px 12px", border: `1px solid ${late ? "#F3C1BC" : "#B9E2CB"}`, flex: "none" }}>
          <div style={{ fontSize: 19, fontWeight: 900, color: ink, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{late ? tx(lang, "已超时", "Overdue") : leapLeft(shipBy.getTime() - now, lang)}</div>
          <div style={{ fontSize: 10.5, color: C.muted }}>{late ? tx(lang, "已过发货期限", "ship-by time passed") : tx(lang, "剩余", "left")}</div>
        </div>
      )}
    </div>
  );
}
// patch-leap-decides-share: the order list row: while Leap decides on a refusal, "Waiting for Leap" (not "waiting to accept"); after Leap confirmed a request, a green
// "✓ Confirmed by Leap" under the status (red once a confirmed ship-by time has passed)
function OrderRowStatus({ o, label }) {
  const { lang } = useLang();
  const pill = (bg, fg, text, id) => <span data-testid={id} style={{ display: "inline-flex", alignItems: "center", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 800, background: bg, color: fg, whiteSpace: "nowrap" }}>{text}</span>;
  if (o.lockReason === "leap_deciding") return pill("#FFF6E0", "#7A5300", `⏳ ${tx(lang, "等待 Leap 决定", "Waiting for Leap")}`, `row-leap-deciding-${o.subOrderId}`);
  const confirmed = o.refusalRequest && o.refusalRequest.status === "confirmed" && o.status === "preparing";
  const shipBy = confirmed ? leapShipBy(o) : null;
  const late = Boolean(shipBy) && shipBy.getTime() <= Date.now();
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
      <Badge label={label} statusKey={o.status} />
      <ReplacementNote order={o} compact />
      {confirmed && (late
        ? pill("#FDECEA", C.red, `⚠ ${tx(lang, "已过发货期限", "Ship-by time passed")}`, `row-leap-confirmed-${o.subOrderId}`)
        : pill("#E4F5EC", "#14532D", `✓ ${tx(lang, "Leap 已确认", "Confirmed by Leap")}`, `row-leap-confirmed-${o.subOrderId}`))}
    </div>
  );
}
function AnswerBlock({ order, onUpdated }) {
  const { lang } = useLang();
  const { onSessionExpired } = useSupplier();
  const font = useBodyFont();
  const inputStyle = useInputStyle();
  const a = ANSWER_TEXT[lang];
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState("");
  const [prices, setPrices] = useState({});      // patch-refusal-requests: the new price per piece, by product
  const [days, setDays] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = async (call) => {
    setBusy(true);
    setError(null);
    try { onUpdated(await call()); } catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(err.message); } finally { setBusy(false); }
  };
  const asks = Boolean(reason) && ["price_changed", "cannot_ship_in_time", "other"].includes(reason) && !order.noRequest;      // patch-refusal-requests: these ask Leap first
  const priceOk = (order.items || []).every((it) => Number(prices[it.productId]) > 0);
  const daysOk = /^\d+$/.test(String(days).trim()) && Number(days) >= 1 && Number(days) <= 10;
  const canConfirm = reason && (reason !== "other" || note.trim().length >= 3) && (!asks || reason !== "price_changed" || priceOk) && (!asks || reason !== "cannot_ship_in_time" || daysOk);
  return (
    <div data-testid="answer-block" style={{ ...font, border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, background: "#FFFBF0" }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>{a.title}</div>
      {/* the live countdown (replaces "Please answer within N hours") */}
      <AnswerCountdownBig order={order} />
      {!refusing && (
        <>
          <div data-answer-buttons="" style={{ display: "flex", gap: 8, marginTop: 10 }}>      {/* patch-supplier-phone-fixes: on a phone, fixed above the bottom bar */}
            <button data-testid="answer-accept" disabled={busy} onClick={() => run(() => acceptSubOrder(getStoredToken(), order.subOrderId))} style={{ ...font, flex: 1, padding: 10, borderRadius: 8, border: "none", background: busy ? "#D1D5DB" : C.gauge, color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: busy ? "default" : "pointer" }}>{a.accept}</button>
            <button data-testid="answer-refuse" disabled={busy} onClick={() => setRefusing(true)} style={{ ...font, flex: 1, padding: 10, borderRadius: 8, border: `1.5px solid ${C.red}`, background: "#fff", color: C.red, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>{a.refuse}</button>
          </div>
          <div style={{ fontSize: 11.5, color: C.muted, marginTop: 8, lineHeight: 1.5 }}>{a.acceptHint}</div>
        </>
      )}
      {refusing && (
        <div data-testid="refuse-dialog" role="group" aria-label={a.refuseTitle} style={{ marginTop: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>{a.refuseTitle}</div>
          <div style={{ fontSize: 11.5, color: C.muted, margin: "3px 0 8px", lineHeight: 1.5 }}>{a.refuseHint}</div>
          {order.noRequest && <div data-testid="answer-no-request" style={{ fontSize: 11.5, color: C.red, margin: "0 0 8px", lineHeight: 1.5 }}>{a.noRequest}</div>}
          {Object.keys(a.reasons).map((key) => (
            <label key={key} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", border: reason === key ? `2px solid ${C.red}` : `1px solid ${C.line}`, borderRadius: 8, marginBottom: 6, fontSize: 12.5, cursor: "pointer", background: reason === key ? C.redBg : "#fff" }}>
              <input type="radio" name="refusal-reason" data-testid={`answer-reason-${key}`} checked={reason === key} onChange={() => setReason(key)} />
              <span style={{ flex: 1 }}>{a.reasons[key][0]}</span>
              {a.reasons[key][1] && <span style={{ color: C.muted, fontSize: 11 }}>{a.reasons[key][1]}</span>}
            </label>
          ))}
          {reason === "other" && <textarea data-testid="answer-note" aria-label={a.noteLabel} value={note} onChange={(e) => setNote(e.target.value)} placeholder={a.notePlaceholder} maxLength={300} rows={2} style={{ ...inputStyle, width: "100%", resize: "vertical", marginBottom: 6 }} />}
          {asks && reason === "price_changed" && (
            <div data-testid="answer-prices" style={{ marginBottom: 6 }}>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: C.muted, marginBottom: 4 }}>{a.priceLabel}</div>
              {(order.items || []).map((it) => (
                <label key={it.productId} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, marginBottom: 4 }}>
                  <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{orderItemName(it, lang)} × {it.quantity}</span>
                  <input type="number" min="0.01" step="0.01" inputMode="decimal" data-testid={`answer-price-${it.productId}`} aria-label={`${a.priceLabel}: ${orderItemName(it, lang)}`} value={prices[it.productId] || ""} onChange={(e) => setPrices((cur) => ({ ...cur, [it.productId]: e.target.value }))} style={{ ...inputStyle, width: 110 }} />
                  {it.unitPriceCny != null && <span style={{ color: C.muted, fontSize: 11, whiteSpace: "nowrap" }}>{a.priceNow(cny(it.unitPriceCny))}</span>}
                </label>
              ))}
              <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.5 }}>{a.priceHint}</div>
            </div>
          )}
          {asks && reason === "cannot_ship_in_time" && (
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, marginBottom: 6 }}>
              <span style={{ flex: 1 }}>{a.daysLabel}</span>
              <input type="number" min="1" max="10" step="1" inputMode="numeric" data-testid="answer-days" aria-label={a.daysLabel} value={days} onChange={(e) => setDays(e.target.value)} style={{ ...inputStyle, width: 80 }} />
            </label>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <button data-testid="answer-confirm-refuse" disabled={busy || !canConfirm} onClick={() => run(() => refuseSubOrder(getStoredToken(), order.subOrderId, { reason, note, prices: asks && reason === "price_changed" ? (order.items || []).map((it) => ({ productId: it.productId, price: Number(prices[it.productId]) })) : undefined, days: asks && reason === "cannot_ship_in_time" ? Number(days) : undefined }))} style={{ ...font, padding: "9px 14px", borderRadius: 8, border: `1.5px solid ${C.red}`, background: "#fff", color: C.red, fontSize: 12.5, fontWeight: 700, opacity: busy || !canConfirm ? 0.5 : 1, cursor: busy || !canConfirm ? "default" : "pointer" }}>{asks ? a.sendToLeap : a.confirm}</button>
            <button data-testid="answer-back" disabled={busy} onClick={() => { setRefusing(false); setReason(null); setNote(""); setPrices({}); setDays(""); setError(null); }} style={{ ...font, padding: "9px 14px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>{a.back}</button>
          </div>
        </div>
      )}
      {error && <div role="alert" style={{ fontSize: 12, color: C.red, marginTop: 8 }}>{error}</div>}
    </div>
  );
}

// patch-overview-motion (style A "rise & gold glow"): when the Overview opens, its boxes rise softly into place one after another and their big numbers count
// up from 0 (the graphs already grow by themselves). Only on opening, not on the 20-second refresh. Nothing moves for "reduce motion".
const COUNT_RE = /^([^\d-]*)(\d[\d,]*)(\.\d+)?([^\d]*)$/;
function playOverviewOpening(root) {
  if (!root || typeof window === "undefined" || !window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const all = [...root.querySelectorAll('[style*="border-radius: 14px"]')];
  const boxes = all.filter((el) => !all.some((other) => other !== el && other.contains(el)));
  boxes.forEach((box, i) => {
    if (box.animate) box.animate([{ opacity: 0, transform: "translateY(18px) scale(0.98)" }, { opacity: 1, transform: "none" }], { duration: RISE_MS, delay: i * BOX_GAP_MS, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }      /* patch-rise-slow */);
    // the big numbers in this box (a text of its own, 22 px or more)
    for (const el of box.querySelectorAll("div, span, b")) {
      if (el.children.length || !el.firstChild || el.firstChild.nodeType !== 3) continue;
      if (parseFloat(window.getComputedStyle(el).fontSize) < 22) continue;
      const node = el.firstChild;
      const final = node.nodeValue;
      const m = COUNT_RE.exec(final);
      if (!m) continue;
      const whole = Number(m[2].replace(/,/g, ""));
      if (!Number.isFinite(whole) || whole === 0) continue;
      const decimals = m[3] ? m[3].length - 1 : 0;
      const target = whole + (m[3] ? Number(m[3]) : 0);
      const lead = m[1];
      const tail = m[4];
      const start = performance.now() + i * BOX_GAP_MS;
      let last = final;
      const step = (now) => {
        if (node.nodeValue !== last) return;      // the page changed the number meanwhile: leave it
        const k = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
        const v = target * (1 - Math.pow(1 - k, 3));
        last = k >= 1 ? final : lead + v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: m[2].includes(",") }) + tail;
        node.nodeValue = last;
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
  });
}

function OverviewPage({ onSessionExpired }) {
  const motionRoot = useRef(null);      // patch-overview-motion
  const played = useRef(false);
  const { t, lang } = useLang();
  const font = useBodyFont();
  const [ordersRange, setOrdersRange] = useRange("orders", "7");      // patch-overview-range
  const [data, setData] = useState(null);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    fetchMyOverview(getStoredToken())
      .then((d) => { setData(d); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  }, [onSessionExpired]);
  useAutoRefresh(() => fetchMyOverview(getStoredToken()).then(setIfChanged(setData)), { enabled: loadState === "ready" });
  useEffect(() => {      // patch-overview-motion: play once, when the page first shows its boxes
    if (loadState !== "ready" || played.current) return;
    played.current = true;
    // patch-rise-motion: "Leap is looking for" comes first: wait for it (at most 1.5 s, the page held invisible), then everything rises in order;
    // if it comes later than that, it rises when it arrives
    const root = motionRoot.current;
    if (!root || reduceMotion()) return;
    root.style.opacity = "0";
    const t0 = performance.now();
    let timer = null;
    let watch = null;
    const box = () => root.querySelector('[data-testid="opportunities-box"]');
    const go = () => {
      root.style.opacity = "";
      playOverviewOpening(root);
      if (!box() && window.MutationObserver) {
        watch = new MutationObserver(() => { const b = box(); if (b) { rise(b, 0); watch.disconnect(); watch = null; } });
        watch.observe(root, { childList: true, subtree: true });
        timer = setTimeout(() => { if (watch) { watch.disconnect(); watch = null; } }, 10000);
      }
    };
    const wait = () => { if (box() || performance.now() - t0 > 1500) go(); else timer = setTimeout(wait, 80); };
    wait();
    return () => { clearTimeout(timer); if (watch) watch.disconnect(); root.style.opacity = ""; };
  }, [loadState]);

  if (loadState === "loading") {
    return (
      <div>
        <TopBar title={t.overview.title} subtitle={tx(lang, "加载中…", "Loading…")} />
        <div style={{ padding: 24 }}><Card><div style={{ padding: 32, textAlign: "center", fontSize: 13, color: C.muted }}>{tx(lang, "加载中…", "Loading…")}</div></Card></div>
      </div>
    );
  }
  if (loadState === "error") {
    return (
      <div>
        <TopBar title={t.overview.title} subtitle="" />
        <div style={{ padding: 24 }}><Card><div style={{ padding: 32, textAlign: "center", fontSize: 13, color: C.red }}>{errorMessage}</div></Card></div>
      </div>
    );
  }

  // patch-overview-range: Last 7 days = the days of the week, as before; Last month = each day of the last 30 (from the revenue figures); Today = a number
  const monthRows = data.analytics ? data.analytics.revenueAndVolume.filter((d) => inRange(d.day, "30")) : [];
  const ordersToday = (data.analytics ? data.analytics.revenueAndVolume : []).filter((d) => inRange(d.day, "today")).reduce((s, d) => s + d.orderCount, 0);
  const dayTrend = ordersRange === "30"
    ? monthRows.map((d) => ({ d: new Date(d.day).toLocaleDateString(uiLocale(), { month: "short", day: "numeric" }), v: d.orderCount }))
    : data.ordersByDay.map(d => ({ d: new Date(d.day).toLocaleDateString(uiLocale(), { weekday: "short" }), v: d.count }));
  const l = {
    totalOrders: tx(lang, "总订单数", "Total orders"),
    pendingOrders: tx(lang, "待处理订单", "Pending orders"),
    totalListings: tx(lang, "在架商品", "Total listings"),
    pendingReturns: tx(lang, "待处理售后", "Pending returns"),
    trendTitle: tx(lang, "近 7 日订单趋势", "Orders per day (last 7 days)"),
    topProductsTitle: tx(lang, "热销商品（按销量）", "Top products (by units sold)"),
    recentOrdersTitle: tx(lang, "最近订单", "Recent orders"),
    unitsSold: tx(lang, "件", "units"),
    noOrders: tx(lang, "近 7 日暂无订单", "No orders in the last 7 days."),
    noProducts: tx(lang, "暂无销售数据", "No sales data yet."),
    noRecent: tx(lang, "暂无订单", "No orders yet."),
  };

  return (
    <div>
      <TopBar title={t.overview.title} subtitle={tx(lang, "真实数据 — 不含虚构的销售额或评分", "Real data — no fabricated sales totals or ratings")} />
      <div data-ov-navy="" ref={motionRoot} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
        {/* patch-overview-motion: on hover a box lifts a little and gets a thin gold edge with a warm glow */}
        <style>{"@media (prefers-reduced-motion: no-preference){[data-ov-navy] [style*=\"border-radius: 14px\"]{transition:transform .55s cubic-bezier(.2,.8,.2,1),box-shadow .55s}[data-ov-navy] [style*=\"border-radius: 14px\"]:hover{transform:translateY(-6px);box-shadow:0 0 0 1px rgba(249,179,23,.55),0 18px 36px -10px rgba(249,179,23,.35),0 10px 24px rgba(11,49,70,.25)!important}[data-ov-navy] [style*=\"border-radius: 14px\"] [style*=\"border-radius: 14px\"]:hover{transform:none}}"}</style>
        {/* patch-overview-navy: every box in the admin "Total sales" look: navy gradient, soft shine, raised shadow, small gold title, white numbers,
            light text, graphs on navy (English and Chinese) */}
        <style>{"[data-ov-navy] [style*=\"border-radius: 14px\"]{position:relative;background:linear-gradient(135deg,#07202F,#0B3146 55%,#1F5574)!important;border-color:#07202F!important;box-shadow:0 1px 3px rgba(11,49,70,.12),0 3px 6px rgba(11,49,70,.2),0 10px 24px rgba(11,49,70,.18)!important;color:#C9D6E0}[data-ov-navy] [style*=\"border-radius: 14px\"]::before{content:\"\";position:absolute;left:0;right:0;top:0;height:45%;background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,0));pointer-events:none}[data-ov-navy] [style*=\"border-radius: 14px\"]>div:first-child[style*=\"border-bottom\"]{background:transparent!important;border-bottom:none!important;padding:14px 18px 4px!important}[data-ov-navy] [style*=\"border-radius: 14px\"]>div:first-child[style*=\"border-bottom\"]>span{color:#F9B317!important;font-size:11px!important;font-weight:700!important;letter-spacing:.08em;text-transform:uppercase}[data-ov-navy] [style*=\"border-radius: 14px\"]>div:first-child[style*=\"border-bottom\"]>span>span[aria-hidden]{display:none}[data-ov-navy] [style*=\"color: rgb(20, 23, 28)\"]{color:#fff!important}[data-ov-navy] [style*=\"color: rgb(99, 107, 120)\"]{color:#9FB4C3!important}[data-ov-navy] [style*=\"border-bottom: 1px solid rgb(228, 230, 234)\"]{border-bottom-color:rgba(255,255,255,.1)!important}[data-ov-navy] [style*=\"background: rgb(228, 230, 234)\"],[data-ov-navy] [style*=\"background: rgb(238, 240, 243)\"],[data-ov-navy] [style*=\"background: rgb(245, 246, 248)\"]{background:rgba(255,255,255,.12)!important}[data-ov-navy] .recharts-cartesian-grid line{stroke:rgba(255,255,255,.1)}[data-ov-navy] .recharts-cartesian-axis-line{stroke:rgba(255,255,255,.15)}[data-ov-navy] .recharts-cartesian-axis-tick text{fill:#9FB4C3!important}[data-ov-navy] [data-testid=outcomes-pie] circle[stroke=\"#E4E6EA\"]{stroke:rgba(255,255,255,.12)}[data-ov-navy] [data-testid=outcomes-pie] text{fill:#9FB4C3!important}[data-ov-navy] [data-testid=outcomes-pie] [data-testid=outcomes-total]{fill:#fff!important}[data-ov-navy] svg[class*=\"lucide\"]{color:#F9B317}"}</style>
        {/* patch-overview-rows: Row 1: Payout summary | Order status breakdown | Orders | Top products (by units sold).
            Row 2: Orders per day | Recent orders | Low-stock products | Top-selling products. Row 3: Revenue trend (last 30 days). On a narrow window the rows wrap. */}
        {/* patch-overview-70: the boxes are 70% of their old height (row 1 230 px, row 2 245 px); a long list scrolls inside its box */}
        {/* patch-overview-corners: the box itself is round and keeps its shadow; only its list scrolls inside it (before, a square scroll area around
            the box cut its corners and shadow) */}
        <style>{"[data-testid=overview-row-1]>div{height:230px}[data-testid=overview-row-2]>div{height:245px}[data-testid^=overview-row-]>div>*{flex:1 1 auto;min-height:0}[data-testid^=overview-row-] [style*=\"border-radius: 14px\"]{min-height:0;overflow:hidden!important;display:flex;flex-direction:column}[data-testid^=overview-row-] [style*=\"border-radius: 14px\"]>div:last-child{flex:1 1 auto;min-height:0;overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.25) transparent;margin:0 4px 8px 0}[data-testid^=overview-row-] [style*=\"border-radius: 14px\"]>div:last-child::-webkit-scrollbar{width:6px}[data-testid^=overview-row-] [style*=\"border-radius: 14px\"]>div:last-child::-webkit-scrollbar-thumb{background:rgba(255,255,255,.25);border-radius:6px}"}</style>
        {/* patch-supplier-gaps: "Leap is looking for": the top gaps in the supplier's main brands (opens Opportunities) */}
        <OpportunitiesBox onOpen={() => window.dispatchEvent(new CustomEvent("leap:go", { detail: "opportunities" }))} onPickBrands={() => window.dispatchEvent(new CustomEvent("leap:go", { detail: "settings:verification" }))} />
        <div data-testid="overview-row-1" style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "stretch" }}>
          <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column" }}>
            {data.analytics && <SupplierAnalyticsSection analytics={data.analytics} lang={lang} part="payout" />}
          </div>
          <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column" }}>
            {data.analytics && <SupplierAnalyticsSection analytics={data.analytics} lang={lang} part="status" />}
          </div>
          <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column" }}>
            {data.analytics && data.analytics.outcomes && <OrderOutcomesCard outcomes={data.analytics.outcomes} lang={lang} style={{ flex: 1 }} />}
          </div>
          <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column" }}>
            <Card title={l.topProductsTitle} style={{ flex: 1 }}>
              <div style={{ padding: 6 }}>
                {data.topProducts.length === 0 && <div style={{ padding: 20, textAlign: "center", ...font, fontSize: 12.5, color: C.muted }}>{l.noProducts}</div>}
                {data.topProducts.map((p, i) => (
                  <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", borderBottom: i < data.topProducts.length - 1 ? `1px solid ${C.line}` : "none" }}>
                    <div style={{ width: 34, height: 34, borderRadius: 8, background: C.canvas, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <PackageSearch size={16} color={C.ink} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.ink }}>{p.name}</div>
                    </div>
                    <span style={{ ...disp, fontSize: 15, fontWeight: 700 }}>{p.units} {l.unitsSold}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>

        <div data-testid="overview-row-2" style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "stretch" }}>
          <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column" }}>
            <Card title={`${tx(lang, "订单", "Orders")} · ${rangeName(lang, ordersRange)}`} action={<RangeSelect value={ordersRange} onChange={setOrdersRange} lang={lang} testId="orders-range" />} style={{ flex: 1 }}>      {/* patch-overview-range */}
              <div style={{ padding: "10px 14px 4px", height: 150 }}>
                {ordersRange === "today" ? (
                  <TodayNumbers items={[[tx(lang, "今日订单", "Today's orders"), ordersToday]]} />
                ) : dayTrend.length === 0 ? (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", ...font, fontSize: 12.5, color: C.muted }}>{ordersRange === "30" ? tx(lang, "近一个月暂无订单", "No orders in the last month.") : l.noOrders}</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dayTrend} margin={{ insetInlineStart: 0, insetInlineEnd: 10, top: 6, bottom: 0 }}>
                      <defs>
                        <linearGradient id="ordersFillSupplier" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={C.signal} stopOpacity={0.28} />
                          <stop offset="100%" stopColor={C.signal} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke={C.line} vertical={false} />
                      <XAxis dataKey="d" tick={{ fontSize: 11, fill: C.muted, fontFamily: tx(lang, "Noto Sans SC", "Inter") }} axisLine={{ stroke: C.line }} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: C.muted, fontFamily: "Inter" }} axisLine={false} tickLine={false} width={30} allowDecimals={false} />
                      <Tooltip formatter={(v) => [v, tx(lang, "订单", "Orders")]} contentStyle={{ fontFamily: tx(lang, "Noto Sans SC", "Inter"), fontSize: 12, borderRadius: 8, border: `1px solid ${C.line}` }} />
                      <Area type="monotone" dataKey="v" stroke={C.signal} strokeWidth={2.5} fill="url(#ordersFillSupplier)" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>
          </div>
          <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column" }}>
            <Card title={l.recentOrdersTitle} style={{ flex: 1 }}>
              <div style={{ padding: 6 }}>
                {data.recentOrders.length === 0 && <div style={{ padding: 20, textAlign: "center", ...font, fontSize: 12.5, color: C.muted }}>{l.noRecent}</div>}
                {data.recentOrders.map((o, i) => (
                  <div key={o.subOrderId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderBottom: i < data.recentOrders.length - 1 ? `1px solid ${C.line}` : "none" }}>
                    <div>
                      <div style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.ink }}>{o.orderId}</div>
                      <div style={{ ...font, fontSize: 10.5, color: C.muted, marginTop: 2 }}>{new Date(o.placedAt).toLocaleDateString(uiLocale())}</div>
                    </div>
                    <Badge label={t.statusOrder[o.status] || o.status} statusKey={o.status} />
                  </div>
                ))}
              </div>
            </Card>
          </div>
          <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column" }}>
            {data.analytics && <SupplierAnalyticsSection analytics={data.analytics} lang={lang} part="lowStock" />}
          </div>
          <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column" }}>
            {data.analytics && <SupplierAnalyticsSection analytics={data.analytics} lang={lang} part="topSelling" />}
          </div>
        </div>

        <div data-testid="overview-row-3">
          {data.analytics && <SupplierAnalyticsSection analytics={data.analytics} lang={lang} part="rest" />}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  const font = useBodyFont();
  return (
    <div>
      <div style={{ ...font, fontSize: 12, fontWeight: 700, color: C.muted, marginBottom: 6 }}>{label}</div>
      {children}
    </div>
  );
}
function useInputStyle() {
  const font = useBodyFont();
  return { ...font, width: "100%", border: `1px solid ${C.line}`, borderRadius: 8, padding: "9px 11px", fontSize: 13, outline: "none", boxSizing: "border-box" };
}

// Real, fast, in-browser video duration check -- reads a real video
// file's own metadata via a temporary <video> element, without ever
// uploading it, so an obviously-too-long video is rejected instantly
// rather than after a slow real upload. Deliberately NOT the real
// authoritative check (that's the real, server-side ffprobe check) --
// this is purely for fast real feedback, since a client-side check
// alone could always be bypassed.
function getVideoDurationClientSide(file) {
  return new Promise((resolve, reject) => {
    const videoEl = document.createElement('video');
    videoEl.preload = 'metadata';
    videoEl.onloadedmetadata = () => {
      URL.revokeObjectURL(videoEl.src);
      resolve(videoEl.duration);
    };
    videoEl.onerror = () => {
      URL.revokeObjectURL(videoEl.src);
      reject(new Error(apiMessage('Could not read this video file')));
    };
    videoEl.src = URL.createObjectURL(file);
  });
}

// Matches the backend's ALLOWED_POSITIONS exactly (see
// services/api/src/modules/supplier/routes.js) — a fixed, real list,
// not free text, since "Position" means where on the vehicle the part
// sits.
const POSITION_OPTIONS = [
  withLangs({ id: "Front", zh: "前部", en: "Front" }),
  withLangs({ id: "Rear", zh: "后部", en: "Rear" }),
  withLangs({ id: "Left", zh: "左侧", en: "Left" }),
  withLangs({ id: "Right", zh: "右侧", en: "Right" }),
  withLangs({ id: "Front-Left", zh: "前左", en: "Front-Left" }),
  withLangs({ id: "Front-Right", zh: "前右", en: "Front-Right" }),
  withLangs({ id: "Rear-Left", zh: "后左", en: "Rear-Left" }),
  withLangs({ id: "Rear-Right", zh: "后右", en: "Rear-Right" }),
  withLangs({ id: "Universal", zh: "通用", en: "Universal" }),
];

// The supplier's product name rule, the same as the server's: the language is found from the name (Chinese characters, else Arabic letters,
// else English); each language has the admin's minimum (Settings: nameMinEn / nameMinZh / nameMinAr); every character counts; at most 100.
// patch-i18n-2: in Turkish and Arabic the name's language is named by its letters (a Turkish name counts as "Latin letters", the English rule)
const NAME_SCRIPT = { tr: { zh: "Çince", en: "Latin harfleri", ar: "Arapça" }, ar: { zh: "الصينية", en: "حروف لاتينية", ar: "العربية" } };
function supplierNameRule(name, requirements) {
  const text = String(name || '').trim();
  const lang = /[㐀-鿿豈-﫿]/.test(text) ? 'zh' : /[؀-ۿݐ-ݿࢠ-ࣿ]/.test(text) ? 'ar' : 'en';
  const min = withLangs({ zh: requirements?.nameMinZh ?? 5, ar: requirements?.nameMinAr ?? 15, en: requirements?.nameMinEn ?? 15 })[lang];
  return { lang, min, max: 100, length: text.length, ok: text.length >= min && text.length <= 100 };
}

// patch-add-bulk-navy: a numbered step's title: a navy strip with a gold number (Add product, Bulk upload)
function NavyStep({ n, title, note }) {
  const font = useBodyFont();
  return (
    <div style={{ ...font, display: "flex", alignItems: "center", gap: 12, margin: "-18px -18px 16px", padding: "12px 18px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff" }}>
      <span aria-hidden="true" style={{ width: 28, height: 28, borderRadius: "50%", background: C.signal, color: C.onSignal, fontWeight: 900, fontSize: 13.5, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{n}</span>
      <b style={{ fontSize: 15 }}>{title}</b>
      {note && <span style={{ marginInlineStart: "auto", display: "inline-flex" }}><InfoTip dark text={note} /></span>}      {/* patch-supplier-info-tips */}
    </div>
  );
}
const NAVY_FORM_CSS = "[data-navy-form] div[style*=\"border-radius: 12px\"][style*=\"padding: 18px\"]{border-radius:14px!important;overflow:hidden;background:#fff;box-shadow:0 1px 2px rgba(11,49,70,.06),0 4px 12px rgba(11,49,70,.06)}"
  + "[data-testid=weight-size-square]>*{background:linear-gradient(135deg,#07202F,#0B3146 55%,#1F5574)!important;border-color:#07202F!important;color:#C9D6E0;border-radius:12px!important;box-shadow:0 3px 6px rgba(11,49,70,.2),0 10px 24px rgba(11,49,70,.18)}"
  + "[data-testid=weight-size-square] [style*=\"color: rgb(20, 23, 28)\"]{color:#fff!important}[data-testid=weight-size-square] [style*=\"color: rgb(99, 107, 120)\"]{color:#9FB4C3!important}"
  + "[data-testid=weight-size-square] [style*=\"background: rgb(255, 255, 255)\"],[data-testid=weight-size-square] [style*=\"background: rgb(249, 250, 251)\"],[data-testid=weight-size-square] [style*=\"background: rgb(245, 246, 248)\"]{background:rgba(255,255,255,.08)!important}"
  + "[data-testid=weight-size-square] [style*=\"border: 1px solid rgb(228, 230, 234)\"]{border-color:rgba(255,255,255,.12)!important}"
  + "[data-navy-hero] [style*=\"color: rgb(20, 23, 28)\"]{color:#fff!important}[data-navy-hero] [style*=\"color: rgb(99, 107, 120)\"]{color:#C9D6E0!important}"
  + "[data-testid=weight-size-square] [data-testid=part-from]{background:#F9B317!important;color:#0B3146!important}[data-testid=weight-size-square]>[data-testid]{background:linear-gradient(135deg,#07202F,#0B3146 55%,#1F5574)!important}";      // patch-addform-layout: the gold "From the part" pill

// patch-photo-progress-pie: an upload that reports its progress (fetch cannot): onPct(0..99) while sending; resolves with the server's answer
function xhrUpload(url, field, file, onPct, onXhr) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest(); if (onXhr) onXhr(xhr);
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${getStoredToken()}`);
    xhr.upload.onprogress = (ev) => { if (ev.lengthComputable) onPct(Math.min(99, Math.round((ev.loaded * 100) / ev.total))); };
    xhr.onload = () => { let data = null; try { data = JSON.parse(xhr.responseText); } catch (e) { data = null; } if (xhr.status >= 200 && xhr.status < 300 && data) resolve(data); else reject(new Error((data && data.error) || `Upload failed (${xhr.status})`)); };
    xhr.onerror = () => reject(new Error("network"));
    xhr.onabort = () => reject(Object.assign(new Error("cancelled"), { cancelled: true }));
    const fd = new FormData(); fd.append(field, file); xhr.send(fd);
  });
}

// patch-photos-up-to-4: the admin's "photos" setting is the MINIMUM (when required); a supplier can add up to 4 (or the admin's number if higher)
const photoMin = (r) => (r && r.photosRequired ? Math.max(0, Number(r.minPhotos) || 0) : 0);
const photoMax = (r) => Math.max(Number(r && r.maxPhotos) || 0, 4, Number(r && r.minPhotos) || 0);
function photoRuleText(lang, r) {
  const min = photoMin(r); const max = photoMax(r);
  if (lang === "tr") return min ? `${min} zorunlu, en fazla ${max}` : `isteğe bağlı, en fazla ${max}`;
  if (lang === "ar") return min ? `${min} مطلوبة، حتى ${max}` : `اختيارية، حتى ${max}`;
  return tx(lang, min ? `至少 ${min} 张，最多 ${max} 张` : `选填，最多 ${max} 张`, min ? `${min} required, up to ${max}` : `optional, up to ${max}`);
}

function AddProductForm({ onCancel, onCreated, prefill, staysOpenAfterSave = false }) {
  const { t, lang } = useLang();
  const { onSessionExpired } = useSupplier();
  const f = t.products.addForm;
  const font = useBodyFont();
  const inputStyle = useInputStyle();

  // Basic fields
  const [nameZh, setNameZh] = useState(prefill?.name || "");
  const [descriptionZh, setDescriptionZh] = useState(prefill?.description || "");
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState("");
  const [parts, setParts] = useState([]);
  const [part, setPart] = useState("");
  const [isLoadingParts, setIsLoadingParts] = useState(false);
  const [oemNumber, setOemNumber] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("100");      // patch-stock-defaults: 100 pieces unless the supplier changes it
  const stockN = Number(stock);      // patch-stock-video-progress: stock 1 to 100
  const stockBad = stock !== "" && (!Number.isInteger(stockN) || stockN < 1 || stockN > 100);
  const [weightKg, setWeightKg] = useState("");
  const [lengthCm, setLengthCm] = useState("");
  const [widthCm, setWidthCm] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);


  // Photos
  const [photos, setPhotos] = useState([]); // [{ url, width, height }]
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [pUps, setPUps] = useState([]);      // patch-photo-progress-pie: photos uploading: [{ id, file, preview, pct, stage: up|err, error }]
  const [freshPhotos, setFreshPhotos] = useState(() => new Set());      // just uploaded: a short "✓"
  const photoXhrs = React.useRef({});
  const photoBusy = pUps.some((u) => u.stage === "up");

  // Confirmed with the person: exactly one real product video, admin-
  // configurable max duration -- checked client-side first (fast
  // feedback, no wasted upload) and server-side too (the real,
  // authoritative check, since a client-side check alone could be
  // bypassed).
  const [video, setVideo] = useState(null); // { url, durationSeconds } | null
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [vUp, setVUp] = useState(null);      // patch-stock-video-progress: the video upload under way: { stage: check|up|proc|err, loaded, total, speed, name, error }
  const vFile = React.useRef(null);
  const vXhr = React.useRef(null);
  const say4 = (zh, en, trS, arS) => (lang === "tr" ? trS : lang === "ar" ? arS : tx(lang, zh, en));
  useEffect(() => {
    if (!isUploadingVideo) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isUploadingVideo]);
  const [requirements, setRequirements] = useState({ minPhotos: 4, photosRequired: true, videoRequired: true, maxVideoDurationSeconds: 8 });

  useEffect(() => {
    fetchProductRequirements().then(setRequirements).catch(() => {}); // non-critical -- falls back to the real defaults above
  }, []);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // The vehicle picker (Brand, then Model, then Year): shared with Bulk upload. A vehicle already chosen by a buyer comes in as the starting point.
  const cascade = useVehicleCascade({ initialGenerationId: prefill?.generationId || "", initialYear: prefill?.year, onError: setError });
  const { selectedGenerationId, selectedYear } = cascade;
  // patch-supplier-gaps: from Opportunities, the brand and model come chosen (the supplier picks the year and can change them)
  const brandPrefillDone = useRef(false);
  useEffect(() => {
    if (brandPrefillDone.current || !prefill || prefill.generationId || !prefill.brandId || !cascade.brands.length) return;
    brandPrefillDone.current = true;
    (async () => { await cascade.chooseBrand(prefill.brandId); if (prefill.modelId) await cascade.chooseModel(prefill.modelId); })();
  }, [cascade.brands.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [versionChoice, setVersionChoice] = useState({ mode: "all", ids: [] });      // the optional Versions step: every version (default) or only some
  // A PART (the sub-category) whose weight and package size the admin has set supplies them: the supplier enters none, and the shipping cost uses the part's (migration 104).
  // patch-addform-layout: found by name with capitals and extra spaces ignored (as the server does); a part with only some of the four shows those.
  const selectedPart = findPartByName(parts, part);
  const partShipping = partShippingPartial(selectedPart);

  // Real categories, fetched once — a supplier picks from these, not a
  // hardcoded array, so an admin adding a category via the new
  // Categories page shows up here without a code change.
  useEffect(() => {
    fetchCategories().then((c) => {
      setCategories(c);
      if (c.length > 0) setCategory(prefill?.categoryId && c.some((x) => x.id === prefill.categoryId) ? prefill.categoryId : c[0].id);      // patch-main-categories
    }).catch((e) => setError(e.message));
  }, []);

  // Real parts, scoped to the currently selected category — cascades
  // the same way the Brand -> Model -> Generation fitment picker does.
  // Confirmed requirement: a supplier picks a real Part from a real
  // list, not free text.
  useEffect(() => {
    if (!category) return;
    setIsLoadingParts(true);
    setPart("");
    fetchPartsForCategory(category).then((p) => {
      setParts(p);
      if (p.length > 0) setPart(p[0].nameEn);
      setIsLoadingParts(false);
    }).catch((e) => { setError(e.message); setIsLoadingParts(false); });
  }, [category]);


  // patch-photo-progress-pie: each photo shows at once (dimmed) with a pie and its % inside while it uploads; several upload together; a failed one turns red with Retry
  const sendPhoto = (id, file) => {
    setPUps((list) => list.map((u) => (u.id === id ? { ...u, stage: "up", pct: 0, error: null } : u)));
    xhrUpload(`${API_BASE_URL}/uploads/product-image?purpose=product`, "image", file, (pct) => setPUps((list) => list.map((u) => (u.id === id ? { ...u, pct } : u))), (x) => { photoXhrs.current[id] = x; })
      .then((result) => {
        setPUps((list) => { const u = list.find((x) => x.id === id); if (u) URL.revokeObjectURL(u.preview); return list.filter((x) => x.id !== id); });
        setPhotos((prev) => [...prev, result]);
        setFreshPhotos((f) => new Set([...f, result.url]));
        setTimeout(() => setFreshPhotos((f) => { const n = new Set(f); n.delete(result.url); return n; }), 1800);
      })
      .catch((err) => {
        if (err.cancelled) return;
        const msg = err.message === "network" ? say4("网络连接中断，请重试。", "The connection dropped: try again.", "Bağlantı koptu: tekrar deneyin.", "انقطع الاتصال: حاول مرة أخرى.") : err.message;
        setPUps((list) => list.map((u) => (u.id === id ? { ...u, stage: "err", error: msg } : u)));
      })
      .finally(() => { delete photoXhrs.current[id]; });
  };
  const dropPhotoUp = (id) => {
    const x = photoXhrs.current[id]; if (x) x.abort();
    setPUps((list) => { const u = list.find((y) => y.id === id); if (u) URL.revokeObjectURL(u.preview); return list.filter((y) => y.id !== id); });
  };
  const handlePhotoSelect = (e) => {
    const room = Math.max(0, photoMax(requirements) - photos.length - pUps.length);
    const files = Array.from(e.target.files || []).slice(0, room);
    e.target.value = ""; // allow re-selecting the same file later
    setError(null);
    const added = files.map((file) => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, file, preview: URL.createObjectURL(file), pct: 0, stage: "up", error: null }));
    setPUps((list) => [...list, ...added]);
    added.forEach((u) => sendPhoto(u.id, u.file));
  };

  const removePhoto = (url) => setPhotos((prev) => prev.filter((p) => p.url !== url));

  // patch-stock-video-progress: the video is sent with its progress shown: check (its length) -> up (percent, MB, speed, time left; Cancel) -> proc (Leap saves it);
  // err = stopped, the file is kept for "Try again". While it uploads, the browser asks before the page is closed.
  const sendVideo = (file) => new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest(); vXhr.current = xhr;
    const t0 = Date.now();
    xhr.open("POST", `${API_BASE_URL}/uploads/product-video`);
    xhr.setRequestHeader("Authorization", `Bearer ${getStoredToken()}`);
    xhr.upload.onprogress = (ev) => { if (!ev.lengthComputable) return; const secs = Math.max(0.25, (Date.now() - t0) / 1000); setVUp((u) => u && { ...u, stage: ev.loaded >= ev.total ? "proc" : "up", loaded: ev.loaded, total: ev.total, speed: ev.loaded / secs }); };
    xhr.upload.onload = () => setVUp((u) => u && { ...u, stage: "proc", loaded: u.total });
    xhr.onload = () => { let data = null; try { data = JSON.parse(xhr.responseText); } catch (e) { data = null; } if (xhr.status >= 200 && xhr.status < 300 && data) resolve(data); else reject(new Error((data && data.error) || `Upload failed (${xhr.status})`)); };
    xhr.onerror = () => reject(new Error(say4("网络连接中断。文件已保留：请重试。", "The connection dropped. Your file is kept: try again.", "Bağlantı koptu. Dosyanız duruyor: tekrar deneyin.", "انقطع الاتصال. ملفك محفوظ: حاول مرة أخرى.")));
    xhr.onabort = () => reject(Object.assign(new Error("cancelled"), { cancelled: true }));
    const fd = new FormData(); fd.append("video", file); xhr.send(fd);
  });
  const startVideo = async (file) => {
    setError(null); vFile.current = file;
    setVUp({ stage: "check", loaded: 0, total: file.size, speed: 0, name: file.name, error: null });
      try {
        const durationSeconds = await getVideoDurationClientSide(file);
        if (durationSeconds > requirements.maxVideoDurationSeconds) {
          setError(cascadeLabel(
            tt`视频过长（${durationSeconds.toFixed(1)} 秒）。最长不能超过 ${requirements.maxVideoDurationSeconds} 秒。`,
            tt`Video is too long (${durationSeconds.toFixed(1)}s). Must be ${requirements.maxVideoDurationSeconds}s or less.`
          ));
          setVUp(null); return;
        }
      } catch (e2) {
        setVUp(null); setError(e2.message);
        return;
      }
    setIsUploadingVideo(true);
    setVUp((u) => u && { ...u, stage: "up" });
    try {
      const result = await sendVideo(file);
      setVideo(result); setVUp(null); vFile.current = null;
    } catch (err) {
      if (err.cancelled) { setVUp(null); vFile.current = null; }
      else setVUp((u) => ({ ...(u || { name: file.name, total: file.size, loaded: 0, speed: 0 }), stage: "err", error: err.message }));
    }
    vXhr.current = null;
    setIsUploadingVideo(false);
  };
  const handleVideoSelect = (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) startVideo(file); };
  const cancelVideo = () => { if (vXhr.current) vXhr.current.abort(); };

  const removeVideo = () => setVideo(null);

  const handleSubmit = async () => {
    const missing = [];
    if (!nameZh.trim()) missing.push(tx(lang, "商品名称", "product name"));
    if (!part.trim()) missing.push(tx(lang, "部件类型", "part"));
    if (!oemNumber.trim()) missing.push(tx(lang, "OEM 编号", "OEM number"));
    if (!price) missing.push(tx(lang, "价格", "price"));
    if (!selectedGenerationId) missing.push(tx(lang, "品牌、车型和年份", "brand, model and year"));
    else if (!selectedYear) missing.push(tx(lang, "年份", "year"));
    if (versionChoice.mode === "some" && versionChoice.ids.length === 0) missing.push(tx(lang, "至少一个车型版本（或选择全部版本）", "at least one version (or choose All versions)"));
    if (photos.length < photoMin(requirements)) missing.push(say4(`至少 ${photoMin(requirements)} 张照片`, `at least ${photoMin(requirements)} photos`, `en az ${photoMin(requirements)} fotoğraf`, `${photoMin(requirements)} صور على الأقل`));
    if (requirements.videoRequired && !video) missing.push(tx(lang, "商品视频", "product video"));
    if (stock === "" || stockBad) missing.push(say4("库存数量（1 到 100）", "stock quantity (1 to 100)", "stok miktarı (1–100)", "كمية المخزون (1 إلى 100)"));      // patch-stock-video-progress
    if (photoBusy) { setSaveSuccess(false); setError(say4("请等待照片上传完成。", "Wait for the photos to finish uploading.", "Fotoğrafların yüklenmesinin bitmesini bekleyin.", "انتظر حتى ينتهي رفع الصور.")); return; }      // patch-photo-progress-pie
    if (isUploadingVideo) { setSaveSuccess(false); setError(say4("请等待视频上传完成。", "Wait for the video to finish uploading.", "Videonun yüklenmesinin bitmesini bekleyin.", "انتظر حتى ينتهي رفع الفيديو.")); return; }
    // Weight and size: set by Leap (the admin), never asked of the supplier.

    if (missing.length > 0) {
      setSaveSuccess(false);
      setError((tx(lang, "请填写：", "Please fill in: ")) + missing.join(tx(lang, "、", ", ")));
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSaveSuccess(false);
    try {
      await createProduct(getStoredToken(), {
        nameZh: nameZh.trim(),
        descriptionZh: descriptionZh.trim() || undefined,
        category,
        part: part.trim(),
        oemNumber: oemNumber.trim(),
        price: parseFloat(price),
        currencyCode: "CNY",
        stockQuantity: parseInt(stock, 10) || 0,
        fitment: {
            generationId: selectedGenerationId,
            year: parseInt(selectedYear, 10),
            versionIds: versionChoice.mode === "some" ? versionChoice.ids : undefined,      // only some versions of the car (none: every version)
          },
        images: photos.map((p) => p.url),
        videoUrl: video?.url || undefined,
        // weight and size: set by Leap (the admin); the supplier sends none
        fulfillsRequestItemId: prefill?.fulfillsRequestItemId || undefined,
      });
      if (staysOpenAfterSave) {
        // Real, confirmed with the person: reset every real field
        // except the real fitment cascade -- a supplier listing many
        // real parts for the same real car shouldn't have to re-pick
        // brand, model and year every
        // single time, only until they themselves change it.
        setNameZh(""); setDescriptionZh("");
        setOemNumber(""); setPrice(""); setStock("");
        setWeightKg(""); setLengthCm(""); setWidthCm(""); setHeightCm("");
        setPhotos([]);
        setVideo(null);
        setPart(parts.length > 0 ? parts[0].nameEn : "");
        setIsSubmitting(false);
        setSaveSuccess(true);
        onCreated();
      } else {
        onCreated();
      }
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
      setIsSubmitting(false);
    }
  };

  const selectStyle = { ...inputStyle };
  const cascadeLabel = (zh, en) => tx(lang, zh, en);

  return (
    <Card title={f.title} action={<button onClick={onCancel} style={{ background: "none", border: "none", cursor: "pointer" }}><X size={17} color={C.muted} /></button>}>
      <style>{NAVY_FORM_CSS}</style>
      <div data-navy-form="" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 20 }}>

        {/* ---- Vehicle Fitment ---- */}
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 18 }}>
          <NavyStep n={1} title={cascadeLabel("适配车型", "Vehicle Fitment")} />
          {prefill?.generationId ? (
            <>
              <div style={{ ...font, fontSize: 13, color: C.ink, background: C.canvas, border: `1px solid ${C.line}`, borderRadius: 8, padding: "10px 12px" }}>
                {prefill.vehicleLabel} <span style={{ color: C.muted, fontSize: 11.5 }}>({cascadeLabel("已由买家选定，不可更改", "already chosen by the buyer, can't be changed")})</span>
              </div>
              <div style={{ marginTop: 14 }}><VersionsStep generationId={selectedGenerationId} year={selectedYear} value={versionChoice} onChange={setVersionChoice} /></div>
            </>
          ) : (
          <VehiclePicker cascade={cascade} threeCols>
            <VersionsStep generationId={selectedGenerationId} year={selectedYear} value={versionChoice} onChange={setVersionChoice} />
          </VehiclePicker>
          )}
        </div>

        {/* ---- Product Details ---- */}
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 18 }}>
          <NavyStep n={2} title={cascadeLabel("商品详情", "Product Details")} note={cascadeLabel("名称 · 类别 · 部件 · OEM · 价格 · 库存", "Name · category · part · OEM · price · stock")} />
          {/* Line 1: name, category, part. Line 2: OEM, price, stock. Beside them: the 320 x 320 Weight and size box (as the car photo above). */}
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 320px", gap: 28, alignItems: "stretch" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16, alignContent: "start", minWidth: 0 }}>
              <Field label={cascadeLabel("商品名称（中文）", "Product name (Chinese)")}>
                <input style={inputStyle} placeholder={lang === "zh" || lang === "en" ? "例如：前刹车盘 300mm" : trText(lang, "e.g. RIDEX Front Brake Disc, Vented 300mm")} value={nameZh} onChange={(e) => setNameZh(e.target.value)} maxLength={100} />
                {(() => { const rule = supplierNameRule(nameZh, requirements); return <div data-testid="name-counter" style={{ fontSize: 10.5, color: nameZh.length > 0 && !rule.ok ? C.red : C.muted, marginTop: 2 }}>{rule.length}/100 ({cascadeLabel(tt`至少 ${rule.min}`, tt`min ${rule.min}`)}, {NAME_SCRIPT[lang]?.[rule.lang] || cascadeLabel(withLangs({ zh: "中文", en: "英文", ar: "阿拉伯文" })[rule.lang], withLangs({ zh: "Chinese", en: "English", ar: "Arabic" })[rule.lang])})</div>; })()}
              </Field>
              <Field label={cascadeLabel("类别", "Category")}>
                <select style={selectStyle} value={category} onChange={(e) => setCategory(e.target.value)}>
                  {categories.map(c => <option key={c.id} value={c.id}>{lang === "zh" ? c.nameZh || c.nameEn : (lang === "ar" && c.nameAr) || (lang === "tr" && c.nameTr) || c.nameEn}</option>)}
                </select>
              </Field>
              <Field label={cascadeLabel("部件类型", "Part Class.")}>
                <select style={selectStyle} value={part} onChange={(e) => setPart(e.target.value)} disabled={isLoadingParts || parts.length === 0}>
                  {isLoadingParts && <option>{cascadeLabel("加载中…", "Loading…")}</option>}
                  {!isLoadingParts && parts.length === 0 && <option>{cascadeLabel("此类别暂无部件", "No parts yet for this category")}</option>}
                  {!isLoadingParts && parts.map(p => <option key={p.id} value={p.nameEn}>{lang === "zh" ? p.nameZh || p.nameEn : (lang === "ar" && p.nameAr) || (lang === "tr" && p.nameTr) || p.nameEn}</option>)}
                </select>
              </Field>
              <Field label={cascadeLabel("OEM 编号", "OEM Number")}>
                <input style={inputStyle} placeholder={cascadeLabel("例如：34116792217", "e.g. 34116792217")} value={oemNumber} onChange={(e) => setOemNumber(e.target.value)} />
              </Field>
              <Field label={cascadeLabel("价格 (¥ 人民币)", "Price (¥ RMB)")}>
                <input type="number" step="0.01" style={inputStyle} placeholder="0.00" value={price} onChange={(e) => setPrice(e.target.value)} />
              </Field>
              <Field label={cascadeLabel("库存数量", "Stock quantity")}>
                <div data-testid="stock-field">      {/* patch-stock-video-progress: 1 to 100, with - / + */}
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <button type="button" aria-label="-1" onClick={() => setStock((v) => String(Math.max(1, (parseInt(v, 10) || 1) - 1)))} style={{ width: 34, height: 38, flex: "none", borderRadius: 8, border: `1px solid ${C.lineStrong}`, background: "#fff", fontSize: 16, fontWeight: 800, color: C.ink, cursor: "pointer" }}>−</button>
                    <input type="number" min="1" max="100" step="1" style={{ ...inputStyle, textAlign: "center", ...(stockBad ? { borderColor: C.red, background: "#FFF8F7" } : {}) }} placeholder="1–100" value={stock} onChange={(e) => setStock(e.target.value)} aria-invalid={stockBad || undefined} />
                    <button type="button" aria-label="+1" onClick={() => setStock((v) => String(Math.min(100, (parseInt(v, 10) || 0) + 1)))} style={{ width: 34, height: 38, flex: "none", borderRadius: 8, border: `1px solid ${C.lineStrong}`, background: "#fff", fontSize: 16, fontWeight: 800, color: C.ink, cursor: "pointer" }}>+</button>
                  </div>
                  <div data-testid="stock-hint" style={{ ...font, fontSize: 11.5, marginTop: 4, fontWeight: 600, color: stockBad ? C.redInk : C.muted }}>{stockBad ? (stockN > 100 ? say4("每个商品最多 100 件", "At most 100 per product", "Ürün başına en fazla 100", "100 كحد أقصى لكل منتج") : say4("至少 1 件（没有库存的商品不能上架）", "At least 1 (a product with no stock can't be listed)", "En az 1 (stoğu olmayan ürün listelenemez)", "1 على الأقل (لا يمكن عرض منتج بلا مخزون)")) : say4("1 到 100", "1 to 100", "1 ile 100 arası", "من 1 إلى 100")}</div>
                </div>
              </Field>
          </div>
          <div data-testid="weight-size-square" style={{ width: 320, maxWidth: "100%", display: "flex", flexDirection: "column" }}>      {/* patch-addform-layout: as tall as the 6 fields */}
            {partShipping ? (
              <PartShippingBlock part={selectedPart} shipping={partShipping} fill />
            ) : (
              <div data-testid="weight-size-by-leap" style={{ width: "100%", height: "100%", boxSizing: "border-box", border: `1px solid ${C.line}`, borderRadius: 10, background: "#F9FAFB", padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ ...font, fontSize: 13, fontWeight: 700, color: C.ink }}>{cascadeLabel("重量和尺寸", "Weight and size")}</div>
                <div style={{ ...font, fontSize: 12.5, color: C.muted, lineHeight: 1.6 }}>{selectedPart ? cascadeLabel("此零件尚未设置重量和尺寸，Leap 会补充。您无需填写。", "Not set yet for this part. Leap will add it; you don't need to enter it.") : cascadeLabel("由 Leap 设置，您无需填写。", "Set by Leap. You don't need to enter them.")}</div>
              </div>
            )}
          </div>
          </div>
        </div>

        {/* Photos left, video right, on one line (they stack on a narrow window). */}
        <div data-testid="photos-video-row" style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "stretch" }}>
          {/* ---- Product Photos ---- */}
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 18, flex: "1 1 380px", minWidth: 0 }}>
            <NavyStep n={3} title={cascadeLabel("商品照片", "Product photos")} note={`${photoRuleText(lang, requirements)}${say4("，最短边至少 100 像素（800 像素以上效果最佳）", ", min 100px (800px or more looks best)", ", en az 100 px (800 px ve üzeri en iyisi)", "، 100 بكسل على الأقل (800 بكسل أو أكثر أفضل)")}`} />
            <div data-photo-slots="" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>      {/* patch-supplier-phone-fixes: 4 in a row on a phone */}
              {/* patch-photo-progress-pie: the photos uploaded, then the ones uploading (a pie with its % inside), then the empty places */}
              {photos.map((p) => (
                <div key={p.url} style={{ position: "relative", width: 72, height: 72 }}>
                  <img src={`${API_BASE_URL}${p.url}`} alt="" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 8, border: `1px solid ${C.line}` }} />
                  <button
                    onClick={() => removePhoto(p.url)}
                    style={{ position: "absolute", top: -6, insetInlineEnd: -6, width: 20, height: 20, borderRadius: "50%", border: "none", background: C.red, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                  >
                    <X size={12} />
                  </button>
                  {freshPhotos.has(p.url) && <span data-testid="photo-fresh" style={{ position: "absolute", insetInlineStart: 4, bottom: 4, fontSize: 9.5, fontWeight: 800, background: C.gaugeBg, color: C.gaugeInk, borderRadius: 5, padding: "0 5px" }}>✓</span>}
              </div>
              ))}
              {pUps.map((u) => {
                const bad = u.stage === "err";
                return (
                  <div key={u.id} data-testid="photo-uploading" title={u.error || u.file.name} style={{ position: "relative", width: 72, height: 72, borderRadius: 8, overflow: "hidden", border: `1px solid ${bad ? C.red : C.line}` }}>
                    <img src={u.preview} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                    <div style={{ position: "absolute", inset: 0, background: bad ? "rgba(120,20,12,0.55)" : "rgba(7,32,47,0.45)", display: "grid", placeItems: "center" }}>
                      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={u.pct} style={{ width: 44, height: 44, borderRadius: "50%", background: bad ? C.red : `conic-gradient(${C.signal} ${u.pct}%, rgba(255,255,255,0.28) 0)`, display: "grid", placeItems: "center", boxShadow: "0 2px 8px rgba(0,0,0,0.25)" }}>
                        <b style={{ width: 31, height: 31, borderRadius: "50%", background: "rgba(7,32,47,0.85)", color: "#fff", fontSize: 10, fontWeight: 800, display: "grid", placeItems: "center" }}>{bad ? "!" : `${u.pct}%`}</b>
                      </div>
                    </div>
                    {bad && <button type="button" data-testid="photo-retry" onClick={() => sendPhoto(u.id, u.file)} style={{ position: "absolute", left: "50%", bottom: 3, transform: "translateX(-50%)", border: "none", borderRadius: 6, padding: "1px 7px", background: "#fff", color: C.ink, fontSize: 10, fontWeight: 800, cursor: "pointer" }}>{say4("重试", "Retry", "Tekrar", "إعادة")}</button>}
                    <button type="button" aria-label={say4("移除", "Remove", "Kaldır", "إزالة")} onClick={() => dropPhotoUp(u.id)} style={{ position: "absolute", top: 3, insetInlineEnd: 3, width: 18, height: 18, borderRadius: "50%", border: "none", background: "rgba(0,0,0,0.55)", color: "#fff", cursor: "pointer", display: "grid", placeItems: "center", padding: 0 }}><X size={11} /></button>
                  </div>
                );
              })}
              {Array.from({ length: Math.max(0, photoMax(requirements) - photos.length - pUps.length) }, (_, i) => i).map((i) => {
                const needed = photos.length + pUps.length + i < photoMin(requirements);      // patch-photos-up-to-4: required places are red, the others optional
                return (
                <label key={i} data-testid={needed ? "photo-slot-required" : "photo-slot-optional"} style={{
                  width: 72, height: 72, borderRadius: 8, border: `1.5px dashed ${needed ? "#E8A9A2" : C.line}`, background: needed ? "#FFF8F7" : "transparent", display: "flex",
                  flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, cursor: "pointer", color: C.muted,
                }}>
                  <ImagePlus size={18} />
                  <span style={{ fontSize: 10 }}>{cascadeLabel("添加", "Add")}</span>
                  <span style={{ fontSize: 9, fontWeight: 800, color: needed ? C.red : C.muted }}>{needed ? say4("必填", "Required", "Zorunlu", "مطلوبة") : say4("选填", "Optional", "İsteğe bağlı", "اختيارية")}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }} onChange={handlePhotoSelect} multiple />
                </label>
                );
              })}
            </div>
            {(pUps.length > 0 || photos.length > 0 || photoMin(requirements) > 0) && (
              <div data-testid="photo-count" style={{ ...font, fontSize: 11.5, fontWeight: 700, color: C.muted, marginTop: 8 }}>
                {(() => {      // patch-photos-up-to-4: "2 of 4 · ✓ required photos added · you can add 2 more"
                  const n = photos.length; const min = photoMin(requirements); const max = photoMax(requirements); const need = Math.max(0, min - n);
                  return <>
                    {say4(`${n} / ${max} 张`, `${n} of ${max}`, `${n} / ${max}`, `${n} من ${max}`)}
                    {min > 0 && (need > 0
                      ? <span style={{ color: C.red }}> · {say4(`还需 ${need} 张`, `${need} more required`, `${need} tane daha gerekli`, `مطلوب ${need} أخرى`)}</span>
                      : <span style={{ color: C.gaugeInk || C.gauge }}> · ✓ {say4("必填照片已添加", "required photos added", "zorunlu fotoğraflar eklendi", "تمت إضافة الصور المطلوبة")}</span>)}
                    {n < max ? ` · ${say4(`还可添加 ${max - n} 张`, `you can add ${max - n} more`, `${max - n} tane daha ekleyebilirsiniz`, `يمكنك إضافة ${max - n} أخرى`)}` : ` · ${say4("已达上限", "maximum reached", "en fazla sayıya ulaşıldı", "تم بلوغ الحد الأقصى")}`}
                  </>;
                })()}
                {photoBusy ? ` · ${say4("上传中…", "uploading…", "yükleniyor…", "جارٍ الرفع…")}` : ""}
                {pUps.some((u) => u.stage === "err") && <span style={{ display: "block", color: C.redInk, marginTop: 2 }}>{pUps.find((u) => u.stage === "err").error}</span>}
              </div>
            )}
          </div>

          {/* ---- Product Video ---- */}
          <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 18, flex: "1 1 380px", minWidth: 0 }}>
            <NavyStep n={4} title={cascadeLabel("商品视频", "Product video")} note={cascadeLabel(tt`${requirements.videoRequired ? "必填" : "选填"}，最长 ${requirements.maxVideoDurationSeconds} 秒`, tt`${trText(lang, requirements.videoRequired ? "required" : "optional")}, max ${requirements.maxVideoDurationSeconds}s`)} />
            {video ? (
              <div style={{ position: "relative", width: 128, height: 72 }}>
                <video src={`${API_BASE_URL}${video.url}`} controls style={{ width: 128, height: 72, objectFit: "cover", borderRadius: 8, border: `1px solid ${C.line}` }} />
                <button
                  onClick={removeVideo}
                  style={{ position: "absolute", top: -6, insetInlineEnd: -6, width: 20, height: 20, borderRadius: "50%", border: "none", background: C.red, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  <X size={12} />
                </button>
              </div>
            ) : vUp ? (
              /* patch-stock-video-progress: the upload, step by step */
              (() => {
                const mb = (n) => (Number(n || 0) / 1048576).toFixed(1);
                const err = vUp.stage === "err";
                const pct = vUp.stage === "proc" ? 100 : vUp.total ? Math.min(100, Math.round((vUp.loaded * 100) / vUp.total)) : 0;
                const R = 19; const LEN = 2 * Math.PI * R;
                const left = vUp.speed > 0 ? Math.max(1, Math.round((vUp.total - vUp.loaded) / vUp.speed)) : null;
                const line = vUp.stage === "check" ? say4("正在检查视频时长…", "Checking the video length…", "Video süresi kontrol ediliyor…", "جارٍ التحقق من مدة الفيديو…")
                  : vUp.stage === "proc" ? say4("已上传，正在保存…", "Uploaded. Almost done…", "Yüklendi. Neredeyse bitti…", "تم الرفع. على وشك الانتهاء…")
                  : err ? vUp.error
                  : `${mb(vUp.loaded)} / ${mb(vUp.total)} MB · ${mb(vUp.speed)} MB/s${left ? ` · ${say4(`约 ${left} 秒`, `about ${left} s left`, `yaklaşık ${left} sn kaldı`, `حوالي ${left} ث متبقية`)}` : ""}`;
                const steps = [["check", say4("检查时长", "Checking length", "Süre kontrolü", "التحقق من المدة")], ["up", say4("上传中", "Uploading", "Yükleniyor", "جارٍ الرفع")], ["proc", say4("保存中", "Processing", "İşleniyor", "جارٍ المعالجة")]];
                const at = ["check", "up", "proc"].indexOf(err ? "up" : vUp.stage);
                return (
                  <div data-testid="video-progress" style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
                    <style>{".leap-vup-proc{background:repeating-linear-gradient(45deg,#F9B317 0 10px,#FFD36B 10px 20px)!important;background-size:28px 28px!important;animation:leapVupMv 1s linear infinite}@keyframes leapVupMv{to{background-position:28px 0}}@media (prefers-reduced-motion:reduce){.leap-vup-proc{animation:none}}"}</style>
                    <div style={{ position: "relative", width: 128, height: 72, borderRadius: 8, background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navySoft})`, display: "grid", placeItems: "center", flex: "none" }}>
                      <svg width="44" height="44" viewBox="0 0 44 44" style={{ position: "absolute" }} aria-hidden="true"><circle cx="22" cy="22" r={R} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="4" /><circle cx="22" cy="22" r={R} fill="none" stroke={err ? C.red : C.signal} strokeWidth="4" strokeLinecap="round" strokeDasharray={LEN} strokeDashoffset={LEN * (1 - pct / 100)} transform="rotate(-90 22 22)" style={{ transition: "stroke-dashoffset .2s" }} /></svg>
                      <b style={{ position: "relative", color: "#fff", fontSize: 11.5 }}>{vUp.stage === "check" ? "…" : err ? "!" : `${pct}%`}</b>
                    </div>
                    <div style={{ ...font, flex: "1 1 200px", minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: C.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={vUp.name}>{vUp.name}</div>
                      <div style={{ fontSize: 11.5, color: C.muted }}>{mb(vUp.total)} MB</div>
                      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} style={{ height: 8, borderRadius: 99, background: C.canvas, overflow: "hidden", margin: "8px 0 6px" }}>
                        <i className={vUp.stage === "proc" ? "leap-vup-proc" : undefined} style={{ display: "block", height: "100%", width: `${pct}%`, borderRadius: 99, background: err ? C.red : `linear-gradient(90deg, ${C.signal}, #FFD36B)`, transition: "width .2s" }} />
                      </div>
                      <div data-testid="video-progress-line" role={err ? "alert" : "status"} style={{ fontSize: 12, fontWeight: 700, color: err ? C.redInk : C.ink }}>{line}</div>
                      <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 8 }}>
                        {steps.map(([id, txt], k) => <span key={id} style={{ fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "2px 8px", background: k < at ? C.gaugeBg : k === at ? (err ? C.redBg : C.amberBg) : C.canvas, color: k < at ? C.gaugeInk : k === at ? (err ? C.redInk : C.amberInk) : C.muted }}>{k < at ? "✓ " : ""}{txt}</span>)}
                      </div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                        {vUp.stage === "up" && <button type="button" data-testid="video-cancel" onClick={cancelVideo} style={{ ...font, height: 30, padding: "0 12px", borderRadius: 8, border: `1px solid ${C.lineStrong}`, background: "#fff", fontSize: 12, fontWeight: 700, color: C.ink, cursor: "pointer", display: "inline-flex", alignItems: "center" }}>{say4("取消", "Cancel", "İptal", "إلغاء")}</button>}
                        {err && <button type="button" data-testid="video-retry" onClick={() => vFile.current && startVideo(vFile.current)} style={{ ...font, height: 30, padding: "0 12px", borderRadius: 8, border: `1px solid ${C.lineStrong}`, background: "#fff", fontSize: 12, fontWeight: 700, color: C.ink, cursor: "pointer", display: "inline-flex", alignItems: "center", background: C.signal, borderColor: C.signal, color: C.onSignal }}>{say4("重试", "Try again", "Tekrar dene", "حاول مرة أخرى")}</button>}
                        {err && <label style={{ ...font, height: 30, padding: "0 12px", borderRadius: 8, border: `1px solid ${C.lineStrong}`, background: "#fff", fontSize: 12, fontWeight: 700, color: C.ink, cursor: "pointer", display: "inline-flex", alignItems: "center" }}>{say4("选择其他文件", "Pick another file", "Başka dosya seç", "اختر ملفاً آخر")}<input type="file" accept="video/mp4,video/webm,video/quicktime" style={{ display: "none" }} onChange={handleVideoSelect} /></label>}
                        {err && <button type="button" onClick={() => { setVUp(null); vFile.current = null; }} style={{ ...font, height: 30, padding: "0 12px", borderRadius: 8, border: `1px solid ${C.lineStrong}`, background: "#fff", fontSize: 12, fontWeight: 700, color: C.ink, cursor: "pointer", display: "inline-flex", alignItems: "center" }}>{say4("移除", "Remove", "Kaldır", "إزالة")}</button>}
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              <label style={{
                width: 128, height: 72, borderRadius: 8, border: `1.5px dashed ${C.line}`, display: "flex",
                flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, cursor: "pointer", color: C.muted,
              }}>
                {isUploadingVideo ? <span style={{ fontSize: 11 }}>...</span> : <Video size={22} />}
                <span style={{ fontSize: 10 }}>{cascadeLabel("添加视频", "Add video")}</span>
                <input type="file" accept="video/mp4,video/webm,video/quicktime" style={{ display: "none" }} onChange={handleVideoSelect} disabled={isUploadingVideo} />
              </label>
            )}
          </div>
        </div>

        <div style={{ ...font, fontSize: 11, color: C.muted, background: C.canvas, borderRadius: 8, padding: 10 }}>
          {cascadeLabel(
            "提交后商品状态为「翻译审核中」。Leap 团队将审核并提供英文翻译后方可上架销售。",
            "After submitting, this listing is 'awaiting translation'. The Leap team will review and provide the English translation before it goes live to buyers."
          )}
        </div>
        <div style={{ ...font, fontSize: 11, color: C.muted, background: C.canvas, borderRadius: 8, padding: 10 }}>
          {cascadeLabel(
            "此价格为您的人民币成本。买家看到的最终美元售价由 Leap 根据平台费用（费用、运费、关税等）自动计算，不由您直接设置。",
            "This is your RMB cost. The final USD price a buyer sees is calculated automatically by Leap based on platform fees (fees, shipping, duties, etc.) — you don't set it directly."
          )}
        </div>
      </div>
      {/* patch-addform-layout: the result (saved, please fill in, an upload problem) right above the submit bar, where the button was pressed */}
      <div data-form-savebar="" style={{ margin: "0 20px 20px" }}>      {/* patch-supplier-phone-fixes: stays at the bottom of a phone screen */}
      {(error || saveSuccess) && (
        <div role={error ? "alert" : "status"} data-testid="submit-message" style={{ ...font, fontSize: 13, fontWeight: 600, padding: "10px 16px", borderRadius: "14px 14px 0 0", borderBottom: "none", ...(error ? { background: "#FBE7E5", color: "#B42318", border: "1px solid #F4C7C1" } : { background: "#EAF7EE", color: "#1E7A34", border: "1px solid #B7E4C4" }) }}>
          {error ? `⚠ ${error}` : `✓ ${f.savedKeepFitment}`}
        </div>
      )}
      <div style={{ padding: "12px 16px", borderRadius: (error || saveSuccess) ? "0 0 14px 14px" : 14, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>      {/* patch-add-bulk-navy: the navy bar */}
        <span style={{ ...font, flex: "1 1 240px", fontSize: 12.5, color: C.onNavyMuted }}>{cascadeLabel("提交后由 Leap 审核，通过后上架。", "Checked by Leap before it goes on sale.")}</span>
        <button onClick={onCancel} style={{ ...font, padding: "10px 18px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.25)", background: "transparent", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>{f.cancel}</button>
        <button onClick={handleSubmit} disabled={isSubmitting} style={{ ...font, padding: "10px 18px", borderRadius: 8, border: "none", background: isSubmitting ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 700, cursor: isSubmitting ? "default" : "pointer" }}>
          {isSubmitting ? (tx(lang, "提交中…", "Submitting…")) : f.submit}
        </button>
      </div>
      </div>
    </Card>
  );
}

const BULK_TEMPLATE_HEADERS = ['OE Number / OE编号', 'Item Name / 商品名称', 'Price (RMB) / 价格（人民币）'];
// patch-supplier-bulk-cars: optional columns after the price: the stock and the row's own car (empty: the car chosen on the page)
// patch-bulk-no-years: no From year / To year columns any more: a row's Brand and Model fit every year Leap has for the model (narrowed on the page)
const BULK_EXTRA_HEADERS = ['Stock / 库存', 'Brand / 品牌', 'Model / 车型', 'Category / 分类', 'Part / 部件', 'Position / 位置'];      // patch-pick-lists: picked from lists
// patch-bulk-photo-columns: the template's "Photo 1 / 照片1" and "Photo 2 / 照片2" columns. A picture in the cell (floating over it, or placed
// inside it by Excel or WPS) or a link (https://...) is uploaded and added to that row when the file is read.
const BULK_PHOTO_HEADERS = ['Photo 1 / 照片1 (100x100 px or larger)', 'Photo 2 / 照片2 (100x100 px or larger)'];      // patch-supplier-photos-100      // patch-bulk-template-exact
const isBulkPhotoHeader = (h) => /photo|picture|image|照片|图片/.test(h);
// patch-supplier-bulk-cars: a car cell's text (a number such as 2018, rich text, a formula's result); no car when all three are empty
const bulkCellText = (v) => (v && typeof v === 'object' ? String(v.result ?? v.text ?? (Array.isArray(v.richText) ? v.richText.map((t) => t.text).join('') : '')) : String(v ?? '')).trim();
const bulkCarOf = (brand, model, years) => { const c = { brand: bulkCellText(brand), model: bulkCellText(model), years: bulkCellText(years) }; return c.brand || c.model || c.years ? c : null; };
// patch-pick-lists: From and To -> "2016-2020" (To empty: one year); a list value "刹车 / Brakes" -> the category's id and the part's English name
const bulkFromTo = (from, to) => { const a = bulkCellText(from); const b = bulkCellText(to); return a ? (b && b !== a ? `${a}-${b}` : a) : b; };
const bulkNames = (text) => { const t = bulkCellText(text); return t ? [t, ...t.split(/\s*\/\s*/)].map((x) => x.trim().toLowerCase()).filter(Boolean) : []; };
function bulkFilePick(it, catalog) {
  const cn = bulkNames(it.category); const pn = bulkNames(it.part);
  if (!cn.length) return null;
  const c = (catalog || []).find((x) => cn.includes(String(x.nameEn || '').toLowerCase()) || (x.nameZh && cn.includes(String(x.nameZh).toLowerCase())));
  if (!c) return null;
  const p = pn.length ? c.parts.find((x) => pn.includes(String(x.nameEn || '').toLowerCase()) || (x.nameZh && pn.includes(String(x.nameZh).toLowerCase()))) : null;
  return { category: c.id, part: p ? p.nameEn : '' };
}
const bulkPositionOf = (text) => { const t = bulkCellText(text); return t ? t.split(/\s*\/\s*/).pop() : ''; };
const bulkCarKey = (car) => (car ? `|${car.brand}|${car.model}|${car.years}`.toUpperCase().replace(/\s+/g, '') : '');
// patch-bulk-same-oe-names: the same OE number with another item name (left / right) is another product; only the same OE AND the same name
// (any letter case, extra spaces ignored) is a repeat, or updates a product you already have.
const bulkNameKey = (s) => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const BULK_IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp' };
const bulkExtOf = (name) => { const m = /\.([a-z0-9]+)$/i.exec(String(name || '')); return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : 'png'; };

// The files inside an .xlsx (a zip) that `wanted(name)` asks for: name -> bytes. Pictures placed INSIDE a cell are not read by ExcelJS, so
// they are found here. Quiet: anything it cannot read is simply left out.
async function readXlsxParts(arrayBuffer, wanted) {
  const out = new Map();
  try {
    const u8 = new Uint8Array(arrayBuffer); const dv = new DataView(arrayBuffer); const dec = new TextDecoder();
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) return out;
    const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
    for (let k = 0; k < count; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true); const size = dv.getUint32(p + 20, true);
      const nl = dv.getUint16(p + 28, true); const xl = dv.getUint16(p + 30, true); const cl = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true); const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (!wanted(name)) continue;
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      const data = u8.subarray(start, start + size);
      if (method === 0) out.set(name, data);
      else if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        out.set(name, new Uint8Array(await new Response(stream).arrayBuffer()));
      }
    }
  } catch (err) { /* not readable: no in-cell pictures */ }
  return out;
}
const xmlText = (bytes) => (bytes ? new TextDecoder().decode(bytes) : '');
const relsOf = (xml) => {
  const map = {};
  for (const m of xml.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[1]); const target = /\bTarget="([^"]+)"/.exec(m[1]);
    if (id && target) map[id[1]] = target[1];
  }
  return map;
};
const resolvePart = (base, target) => {      // "xl/richData" + "../media/image1.png" -> "xl/media/image1.png"
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/').filter(Boolean);
  for (const seg of target.split('/')) { if (seg === '..') parts.pop(); else if (seg !== '.') parts.push(seg); }
  return parts.join('/');
};
const colOfRef = (ref) => { const m = /^([A-Z]+)(\d+)$/.exec(ref); if (!m) return null; let c = 0; for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64); return { row: Number(m[2]), col: c }; };

/** The first sheet's pictures: inside cells (byCell "row:col", WPS byWpsId) and floating over cells (floating: [{ row, col, pic }], 1-based). */
async function bulkSheetPictures(arrayBuffer) {
  const parts = await readXlsxParts(arrayBuffer, (n) => /^xl\/(cellimages\.xml|_rels\/cellimages\.xml\.rels|metadata\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|richData\/.*\.xml|richData\/_rels\/.*\.rels|worksheets\/sheet\d+\.xml|worksheets\/_rels\/sheet\d+\.xml\.rels|drawings\/[^/]+\.xml|drawings\/_rels\/[^/]+\.rels|media\/.+)$/.test(n));
  const byCell = new Map(); const byWpsId = new Map(); const floating = [];
  const media = (path) => (parts.has(path) ? { data: parts.get(path), ext: bulkExtOf(path) } : null);
  // WPS: =DISPIMG("ID_...",1) and xl/cellimages.xml
  const ci = xmlText(parts.get('xl/cellimages.xml'));
  if (ci) {
    const rels = relsOf(xmlText(parts.get('xl/_rels/cellimages.xml.rels')));
    for (const m of ci.matchAll(/<(?:\w+:)?cellImage\b[\s\S]*?<\/(?:\w+:)?cellImage>/g)) {
      const id = /\bname="([^"]+)"/.exec(m[0]); const emb = /r:embed="([^"]+)"/.exec(m[0]);
      const pic = id && emb && rels[emb[1]] ? media(resolvePart('xl', rels[emb[1]])) : null;
      if (pic) byWpsId.set(id[1], pic);
    }
  }
  const wb = xmlText(parts.get('xl/workbook.xml')); const wbRels = relsOf(xmlText(parts.get('xl/_rels/workbook.xml.rels')));
  const firstSheet = /<sheet\b[^>]*r:id="([^"]+)"/.exec(wb);
  const sheetPath = firstSheet && wbRels[firstSheet[1]] ? resolvePart('xl', wbRels[firstSheet[1]]) : 'xl/worksheets/sheet1.xml';
  // Floating pictures (Insert > Pictures, over the cells): the sheet's drawing, each anchored from a cell (0-based col / row in the XML)
  const sheetDir = sheetPath.replace(/\/[^/]+$/, ''); const sheetFile = sheetPath.replace(/^.*\//, '');
  const sheetRels = relsOf(xmlText(parts.get(`${sheetDir}/_rels/${sheetFile}.rels`)));
  for (const target of Object.values(sheetRels)) {
    if (!/drawings\//.test(target)) continue;
    const drawingPath = resolvePart(sheetDir, target);
    const dDir = drawingPath.replace(/\/[^/]+$/, ''); const dFile = drawingPath.replace(/^.*\//, '');
    const dRels = relsOf(xmlText(parts.get(`${dDir}/_rels/${dFile}.rels`)));
    for (const a of xmlText(parts.get(drawingPath)).matchAll(/<(?:\w+:)?(?:twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/(?:\w+:)?(?:twoCellAnchor|oneCellAnchor)>/g)) {
      const from = /<(?:\w+:)?from>([\s\S]*?)<\/(?:\w+:)?from>/.exec(a[0]);
      const col = from && /<(?:\w+:)?col>(\d+)</.exec(from[1]); const row = from && /<(?:\w+:)?row>(\d+)</.exec(from[1]);
      const emb = /r:embed="([^"]+)"/.exec(a[0]);
      const pic = emb && dRels[emb[1]] ? media(resolvePart(dDir, dRels[emb[1]])) : null;
      if (pic && col && row) floating.push({ row: Number(row[1]) + 1, col: Number(col[1]) + 1, pic });
    }
  }
  // Excel "Place in cell": a cell with vm="N" -> metadata.xml -> richData -> the picture
  const meta = xmlText(parts.get('xl/metadata.xml'));
  if (meta && parts.has('xl/richData/rdrichvalue.xml')) {
    const valueBks = [...(/<valueMetadata\b[\s\S]*?<\/valueMetadata>/.exec(meta) || [''])[0].matchAll(/<bk>[\s\S]*?<\/bk>/g)].map((b) => { const rc = /<rc\b[^>]*\bv="(\d+)"/.exec(b[0]); return rc ? Number(rc[1]) : null; });
    const futureBks = [...(/<futureMetadata\b[^>]*name="XLRICHVALUE"[\s\S]*?<\/futureMetadata>/.exec(meta) || [''])[0].matchAll(/<bk>[\s\S]*?<\/bk>/g)].map((b) => { const r = /<\w*:?rvb\b[^>]*\bi="(\d+)"/.exec(b[0]); return r ? Number(r[1]) : null; });
    const rvs = [...xmlText(parts.get('xl/richData/rdrichvalue.xml')).matchAll(/<rv\b[^>]*>([\s\S]*?)<\/rv>/g)].map((r) => { const v = /<v[^>]*>([^<]*)<\/v>/.exec(r[1]); return v ? Number(v[1]) : null; });
    const relIds = [...xmlText(parts.get('xl/richData/richValueRel.xml')).matchAll(/<rel\b[^>]*r:id="([^"]+)"/g)].map((r) => r[1]);
    const rvRels = relsOf(xmlText(parts.get('xl/richData/_rels/richValueRel.xml.rels')));
    for (const c of xmlText(parts.get(sheetPath)).matchAll(/<c\b([^>]*)>/g)) {
      const ref = /\br="([A-Z]+\d+)"/.exec(c[1]); const vm = /\bvm="(\d+)"/.exec(c[1]);
      if (!ref || !vm) continue;
      const fut = valueBks[Number(vm[1]) - 1]; const rvIndex = fut === null || fut === undefined ? null : futureBks[fut];
      const relIndex = rvIndex === null || rvIndex === undefined ? null : rvs[rvIndex];
      const rid = relIndex === null || relIndex === undefined ? null : relIds[relIndex];
      const pic = rid && rvRels[rid] ? media(resolvePart('xl/richData', rvRels[rid])) : null;
      const at = colOfRef(ref[1]);
      if (pic && at) byCell.set(`${at.row}:${at.col}`, pic);
    }
  }
  floating.sort((x, y) => x.row - y.row || x.col - y.col);
  return { byCell, byWpsId, floating };
}
const bulkPhotoFile = (pic, n) => new File([pic.data], `Photo ${n}.${pic.ext}`, { type: BULK_IMAGE_TYPES[pic.ext] || 'image/png' });


// The bulk upload template: THREE columns only (OE Number, Item Name, Price in RMB). The category and part class are found from the
// item name; the vehicle (and its versions) is chosen once for the whole file; photos and video are added row by row after the
// file is read (they never go in the sheet).
// Products > Export: every field of the products shown (it follows the All / Low stock filter), headers in Chinese and English.
// Sheet 1: one row per product, the first photo inside its cell, links to every photo and the video. Sheet 2: one row per car it fits.
const hasChinese = (s) => /[\u3400-\u9fff]/.test(String(s || ""));
async function photoThumbnail(url) {      // a small JPEG of the photo (Excel cannot show WebP); null when it cannot be read
  try {
    const response = await fetch(`${API_BASE_URL}${url}`);
    if (!response.ok) return null;
    const bitmap = await createImageBitmap(await response.blob());
    const size = 120;
    const scale = Math.min(size / bitmap.width, size / bitmap.height, 1);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
    return blob ? { buffer: await blob.arrayBuffer(), width: canvas.width, height: canvas.height } : null;
  } catch {
    return null;
  }
}
async function exportProductsWorkbook({ products, fitment, lang, categoryText, partText, statusText }) {
  const L = (zh, en) => tx(lang, zh, en);
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  const head = (sheet) => {
    const row = sheet.getRow(1);
    row.font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.alignment = { vertical: "middle", wrapText: true };
    row.height = 32;
    row.eachCell((cell) => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D4E89" } }; });
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } };
  };
  const link = (text, url) => (url ? { text, hyperlink: `${API_BASE_URL}${url}` } : "");
  const maxPhotos = Math.max(1, ...products.map((p) => (p.images || []).length));
  const fitsByProduct = {};
  for (const f of fitment) (fitsByProduct[f.productId] = fitsByProduct[f.productId] || []).push(f);
  const years = (f) => (f.yearFrom === f.yearTo ? `${f.yearFrom}` : `${f.yearFrom}–${f.yearTo}`);
  const versions = (f) => {
    const list = lang === "zh" ? f.versionsZh : f.versionsEn;
    return list && list.length > 0 ? list.join(L("；", "; ")) : L("全部版本", "All versions");
  };

  const sheet = workbook.addWorksheet(L("商品", "Products"));
  sheet.columns = [
    { header: "商品编号\nProduct ID", width: 16 }, { header: "照片\nPhoto", width: 10 },
    { header: "商品名称（中文）\nName (Chinese)", width: 30 }, { header: "英文名称\nName (English)", width: 32 },
    { header: "分类\nCategory", width: 14 }, { header: "部件类型\nClassification", width: 18 }, { header: "OE 编号\nOE number", width: 18 },
    { header: moneyCurrency() === "CNY" ? "价格 (¥)\nPrice" : `Price (${moneyCurrency()})`, width: 11 }, { header: "库存\nStock", width: 8 }, { header: "库存预警\nLow-stock alert", width: 11 },
    { header: "状态\nStatus", width: 14 }, { header: "拒绝原因\nRejection reasons", width: 24 }, { header: "拒绝说明\nRejection note", width: 28 },
    { header: "适配车型\nFits", width: 40 }, { header: "重量 kg\nWeight", width: 9 }, { header: "尺寸 cm\nSize (L×W×H)", width: 14 },
    ...Array.from({ length: maxPhotos }, (_, i) => ({ header: `照片${i + 1}\nPhoto ${i + 1}`, width: 10 })),
    { header: "视频\nVideo", width: 9 }, { header: "创建日期\nCreated", width: 12 },
  ];
  head(sheet);
  const thumbs = await Promise.all(products.map((p) => ((p.images || [])[0] ? photoThumbnail(p.images[0]) : null)));
  products.forEach((p, i) => {
    const fits = fitsByProduct[p.id] || [];
    const size = [p.lengthCm, p.widthCm, p.heightCm].every((v) => v != null) ? `${p.lengthCm}×${p.widthCm}×${p.heightCm}` : "";
    const row = sheet.addRow([
      p.id, "", p.nameZh || p.name, p.name && !hasChinese(p.name) ? p.name : "—",
      categoryText(p), partText(p), p.oemNumber, Number(p.price), p.stockQuantity, p.lowStockThreshold,
      statusText(p), p.rejected ? rejectionReasonsText(p.rejectionReasons, lang) : "", p.rejected ? p.rejectionNote || "" : "",
      fits.map((f) => `${f.brand} ${f.model} ${f.generation} ${years(f)}${L("（", " (")}${versions(f)}${L("）", ")")}`).join(L("；", "; ")),
      p.weightKg ?? "", size,
      ...Array.from({ length: maxPhotos }, (_, k) => link(L(tt`照片${k + 1}`, tt`Photo ${k + 1}`), (p.images || [])[k])),
      link(L("视频", "Video"), p.videoUrl), p.createdAt ? String(p.createdAt).slice(0, 10) : "",
    ]);
    row.height = 48;
    row.alignment = { vertical: "top", wrapText: true };
    row.getCell(8).numFmt = "0.00";
    row.eachCell((cell) => { if (cell.value && cell.value.hyperlink) cell.font = { color: { argb: "FF1D4E89" }, underline: true }; });
    if (thumbs[i]) {
      const id = workbook.addImage({ buffer: thumbs[i].buffer, extension: "jpeg" });
      const k = 44 / Math.max(thumbs[i].width, thumbs[i].height);
      sheet.addImage(id, { tl: { col: 1.1, row: row.number - 1 + 0.1 }, ext: { width: thumbs[i].width * k, height: thumbs[i].height * k } });
    }
  });

  const fitSheet = workbook.addWorksheet(L("适配车型", "Fitment"));
  fitSheet.columns = [
    { header: "商品编号\nProduct ID", width: 16 }, { header: "OE 编号\nOE number", width: 18 }, { header: "商品名称（中文）\nName (Chinese)", width: 30 },
    { header: "品牌\nBrand", width: 14 }, { header: "车型\nModel", width: 16 }, { header: "代别\nGeneration", width: 16 },
    { header: "年份\nYears", width: 12 }, { header: "版本\nVersions", width: 40 },
  ];
  head(fitSheet);
  for (const p of products) {
    for (const f of fitsByProduct[p.id] || []) {
      fitSheet.addRow([p.id, p.oemNumber, p.nameZh || p.name, f.brand, f.model, f.generation, years(f), versions(f)]).alignment = { vertical: "top", wrapText: true };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `products-${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

// patch-pick-lists: the bulk template with dropdown lists (mockup "Pick from lists, don't type"). Made fresh at every download from Leap's
// current lists (GET /supplier/me/products/template-lists): Brand, Model (only the chosen brand's), From and To year, Category, Part (only the
// chosen category's) and Position are picked from a list; Excel and WPS refuse anything else with a message in Chinese and English.
// The lists live on a hidden sheet "Lists"; Model and Part use INDIRECT("M_"&MATCH(brand…)) and named ranges M_1…, P_1….
// In the Chinese portal the names read "丰田 / Toyota" (the upload accepts either part).
async function downloadBulkTemplate(lang) {
  const ExcelJS = await loadExcelJS();
  const lists = await fetchTemplateLists(getStoredToken());
  const both = (zh, en) => (lang === 'zh' && zh && zh !== en ? `${zh} / ${en}` : en);
  const POSITION_ZH = { Front: '前', Rear: '后', Left: '左', Right: '右', 'Front-Left': '左前', 'Front-Right': '右前', 'Rear-Left': '左后', 'Rear-Right': '右后', Universal: '通用' };
  const ROWS = 1000;      // as many rows as one upload takes
  const col = (n) => { let s = ''; for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s; return s; };
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Products', { views: [{ state: 'frozen', ySplit: 1, topLeftCell: 'A2', activeCell: 'A2' }], properties: { defaultRowHeight: 78.6 } });
  const help = workbook.addWorksheet('How to 使用说明');
  const ls = workbook.addWorksheet('Lists', { state: 'veryHidden' });

  // ---- the lists
  const brands = lists.brands || [];
  const cats = lists.categories || [];
  const years = []; for (let y = lists.years.to; y >= lists.years.from; y -= 1) years.push(y);
  const positions = (lists.positions || []).map((p) => both(POSITION_ZH[p], p));
  const put = (c, values) => values.forEach((v, i) => { ls.getCell(`${col(c)}${i + 2}`).value = v; });
  ls.getCell('A1').value = 'Brands'; put(1, brands.map((b) => both(b.nameZh, b.name)));
  ls.getCell('B1').value = 'Categories'; put(2, cats.map((c) => both(c.nameZh, c.nameEn)));
  ls.getCell('C1').value = 'Positions'; put(3, positions);
  ls.getCell('D1').value = 'Years'; put(4, years);
  let c = 6;
  brands.forEach((b, i) => {
    ls.getCell(`${col(c)}1`).value = b.name; put(c, b.models.map((m) => both(m.nameZh, m.name)));
    workbook.definedNames.add(`Lists!$${col(c)}$2:$${col(c)}$${Math.max(2, b.models.length + 1)}`, `M_${i + 1}`);
    c += 1;
  });
  cats.forEach((k, i) => {
    ls.getCell(`${col(c)}1`).value = k.nameEn; put(c, k.parts.map((p) => both(p.nameZh, p.nameEn)));
    workbook.definedNames.add(`Lists!$${col(c)}$2:$${col(c)}$${Math.max(2, k.parts.length + 1)}`, `P_${i + 1}`);
    c += 1;
  });
  const range = (letter, n) => `Lists!$${letter}$2:$${letter}$${Math.max(2, n + 1)}`;

  // ---- the product sheet: the same look as Leap's own template (navy header, tall rows for a picture)
  const cur = moneyCurrency();
  const PRICE_HEADER = { SAR: 'Price (SAR) / السعر (ريال سعودي)', TRY: 'Price (TRY) / Fiyat (TL)' };
  const centre = { horizontal: 'center', vertical: 'middle', wrapText: true };
  const heads = [BULK_TEMPLATE_HEADERS[0], BULK_TEMPLATE_HEADERS[1], PRICE_HEADER[cur] || BULK_TEMPLATE_HEADERS[2], ...BULK_EXTRA_HEADERS, ...BULK_PHOTO_HEADERS];
  sheet.columns = [22.4, 29.4, 15.6, 10, 18, 22, 20, 24, 14, 19.3, 19.3].map((width) => ({ width, style: { alignment: centre } }));
  sheet.addRow(heads);
  const header = sheet.getRow(1);
  header.height = 36.6;
  header.eachCell((cell, n) => {
    cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: n >= 5 && n <= 9 ? 'FF1E7A52' : 'FF17365D' } };      // green: picked from a list
    cell.alignment = centre;
  });
  for (let r = 2; r <= 201; r += 1) sheet.getRow(r).height = 78.6;
  const stop = (title) => ({ showErrorMessage: true, errorStyle: 'stop', errorTitle: 'Leap', error: `请从列表中选择 / Choose from the list (${title})`, showInputMessage: false });
  const listOf = (formula, title) => ({ type: 'list', allowBlank: true, formulae: [formula], ...stop(title) });
  for (let r = 2; r <= ROWS + 1; r += 1) {
    sheet.getCell(`C${r}`).dataValidation = { type: 'decimal', operator: 'greaterThan', allowBlank: true, formulae: [0], showErrorMessage: true, errorStyle: 'stop', errorTitle: 'Leap', error: '价格必须大于 0 / The price must be more than 0' };
    sheet.getCell(`D${r}`).dataValidation = { type: 'whole', operator: 'between', allowBlank: true, formulae: [1, 100], showErrorMessage: true, errorStyle: 'stop', errorTitle: 'Leap', error: '库存为 1 到 100 的整数 / Stock: a whole number from 1 to 100' };
    sheet.getCell(`E${r}`).dataValidation = listOf(range('A', brands.length), 'Brand 品牌');
    sheet.getCell(`F${r}`).dataValidation = listOf(`INDIRECT("M_"&MATCH($E${r},${range('A', brands.length)},0))`, 'Model 车型');
    sheet.getCell(`G${r}`).dataValidation = listOf(range('B', cats.length), 'Category 分类');
    sheet.getCell(`H${r}`).dataValidation = listOf(`INDIRECT("P_"&MATCH($G${r},${range('B', cats.length)},0))`, 'Part 部件');
    sheet.getCell(`I${r}`).dataValidation = listOf(range('C', positions.length), 'Position 位置');
  }
  // patch-bulk-no-sample-row: no example product in the product sheet any more (it sat below the empty rows, was never deleted and was read
  // in with every upload, with a car Leap does not have). The example is on the Help sheet instead.

  [
    ['示例 / Example'],
    ['一行 = 一个商品，例如：34116792217 · 前刹车盘 300mm · 200 · 库存 10 · 品牌、车型、分类、部件从下拉列表选择。', 'One row = one product, for example: 34116792217 · Front brake disc 300mm · 200 · stock 10 · Brand, Model, Category and Part picked from the lists.'],
    [''],
    ['下拉列表 / Lists'],
    ['1. 绿色列（品牌、车型、分类、部件、位置）请从下拉列表中选择，不要输入。先选品牌，车型列表才会出现；先选分类，部件列表才会出现。', '1. Pick the green columns (Brand, Model, Category, Part, Position) from their lists; don\'t type. Choose the Brand first, then the Model list appears; the Category first, then the Part list.'],
    ['2. 只填品牌和车型 = 适配 Leap 车型库中该车型的所有年份；上传后可在页面上缩小年份。品牌和车型都留空的行使用页面上选择的车型。', '2. Brand and Model only = every year Leap has for that model; you can narrow the years on the page after upload. A row with no Brand and Model uses the car chosen on the page.'],
    ['3. 库存为 1 到 100；留空时使用页面上的「每件库存」。位置可以留空（按名称识别）。', '3. Stock is 1 to 100; left empty it uses "Stock each" on the page. Position may stay empty (found from the name).'],
    ['4. 列表来自 Leap 的车型和部件库，每次下载都是最新的。找不到车型？请联系 Leap。', '4. The lists are Leap\'s current cars and parts, fresh at every download. A car is missing? Tell Leap.'],
    [''],
    ['照片 / Photos'],
    ['1. 每个商品最多 2 张照片，放在「照片1」「照片2」列。最短边至少 100 像素，800 像素以上效果最佳（JPG、PNG 或 WebP）。', '1. Up to 2 photos per product, in the "Photo 1" and "Photo 2" columns. Shortest side at least 100 px; 800 px or more looks best (JPG, PNG or WebP).'],
    ['2. Excel：插入 › 图片 › 放置在单元格上，然后把图片拖到该行的照片单元格。WPS：插入 › 图片，也可以使用「嵌入单元格」。', '2. Excel: Insert › Pictures › Place over cells, then drag it onto the row\'s photo cell. WPS: Insert › Picture, or "Place in cell".'],
    ['3. 也可以填写图片的网址（https://…），或把照片列留空，之后在页面上逐行添加照片和视频。', "3. Or type the photo's web address (https://…), or leave the photo cells empty and add photos and the video on the page, row by row."],
  ].forEach((line) => help.addRow(line));
  help.getRow(1).font = { bold: true }; help.getRow(4).font = { bold: true }; help.getRow(10).font = { bold: true };      // patch-bulk-no-sample-row: + Example
  help.columns = [{ width: 80 }, { width: 90 }];
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = lang === 'zh' ? 'Leap_批量添加商品模板.xlsx' : 'Leap_Add_Bulk_Products_Template.xlsx';
  a.click();
  URL.revokeObjectURL(url);
}

// Real, case-insensitive header matching -- a supplier's own column
// order or exact casing shouldn't matter as long as the real header
// names are recognizable.
function normalizeHeader(h) {
  return String(h || '').trim().toLowerCase();
}

async function parseBulkUploadFile(file) {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  const buffer = await file.arrayBuffer();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const headerRow = sheet.getRow(1);
  const columnIndex = {};
  headerRow.eachCell((cell, colNumber) => {
    const h = normalizeHeader(cell.value);
    if (isBulkPhotoHeader(h)) { (columnIndex.photos = columnIndex.photos || []).push(colNumber); return; }      // patch-bulk-photo-columns
    if (h.includes('stock') || h.includes('库存') || h.includes('qty') || h.includes('quantity') || h.includes('数量')) { columnIndex.stock = colNumber; return; }      // patch-supplier-mass-ready
    if (h.includes('brand') || h.includes('品牌') || h.includes('make')) { columnIndex.carBrand = colNumber; return; }      // patch-supplier-bulk-cars: the row's own car
    if (h.includes('model') || h.includes('车型')) { columnIndex.carModel = colNumber; return; }
    if (h.includes('from') || h.includes('起始')) { columnIndex.carFrom = colNumber; return; }      // patch-pick-lists: From and To picked from lists
    if (h.includes('to year') || h.includes('结束')) { columnIndex.carTo = colNumber; return; }
    if (h.includes('year') || h.includes('年份') || h.includes('年款')) { columnIndex.carYears = colNumber; return; }
    if (h.includes('oe') || h.includes('oem')) columnIndex.oemNumber = colNumber;
    else if (h.includes('item name') || h.includes('name') || h.includes('名称')) columnIndex.itemName = colNumber;
    else if (h.includes('price') || h.includes('价格')) columnIndex.price = colNumber;
    else if (h.includes('category')) columnIndex.category = colNumber;
    else if (h.includes('part')) columnIndex.part = colNumber;
    else if (h.includes('position')) columnIndex.position = colNumber;
    else if (h.includes('weight')) columnIndex.weightKg = colNumber;
    else if (h.includes('length')) columnIndex.lengthCm = colNumber;
    else if (h.includes('width')) columnIndex.widthCm = colNumber;
    else if (h.includes('height')) columnIndex.heightCm = colNumber;
  });

  // patch-bulk-photo-columns: the pictures of the photo columns (floating, in the cell, WPS) and links, per row, in column order
  const photoCols = (columnIndex.photos || []).sort((x, y) => x - y);
  const pics = photoCols.length ? await bulkSheetPictures(buffer) : null;
  const rowPhotos = (row, rowNumber) => {
    if (!pics) return [];
    const out = []; const used = new Set();
    for (const c of photoCols) {
      const v = row.getCell(c).value;
      const inCell = pics.byCell.get(`${rowNumber}:${c}`);
      const wps = v && typeof v === 'object' && typeof v.formula === 'string' ? /DISPIMG\("([^"]+)"/.exec(v.formula) : null;
      const text = v && typeof v === 'object' ? String(v.hyperlink || v.text || (Array.isArray(v.richText) ? v.richText.map((t) => t.text).join('') : '') || '') : String(v == null ? '' : v);
      const link = /https?:\/\/[^\s"'<>]+/i.exec(text);
      const fl = pics.floating.find((f) => f.row === rowNumber && f.col === c && !used.has(f));
      if (inCell) out.push({ pic: inCell });
      else if (wps && pics.byWpsId.get(wps[1])) out.push({ pic: pics.byWpsId.get(wps[1]) });
      else if (fl) { used.add(fl); out.push({ pic: fl.pic }); }
      else if (link) out.push({ url: link[0] });
    }
    for (const f of pics.floating) if (f.row === rowNumber && f.col >= photoCols[0] && !used.has(f)) { used.add(f); out.push({ pic: f.pic }); }      // more pictures starting in this row
    return out;
  };

  const items = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // header
    const get = (key) => (columnIndex[key] ? row.getCell(columnIndex[key]).value : undefined);
    const oemNumber = get('oemNumber');
    const itemName = get('itemName');
    if (!oemNumber && !itemName) return; // a genuinely blank row, not a real item
    // patch-bulk-no-sample-row: the example row of templates downloaded before this change is not a product: skipped quietly
    if (String(oemNumber ?? '').trim() === '34116792217' && ['front brake disc 300mm', '前刹车盘 300mm'].includes(String(itemName ?? '').trim().toLowerCase())) return;
    items.push({
      oemNumber: oemNumber != null ? String(oemNumber).trim() : '',
      itemName: itemName != null ? String(itemName).trim() : '',
      price: get('price') != null ? Number(get('price')) : null,
      category: get('category') != null ? String(get('category')).trim() : undefined,
      part: get('part') != null ? String(get('part')).trim() : undefined,
      position: get('position') != null ? String(get('position')).trim() : undefined,
      weightKg: get('weightKg') != null ? Number(get('weightKg')) : undefined,
      lengthCm: get('lengthCm') != null ? Number(get('lengthCm')) : undefined,
      widthCm: get('widthCm') != null ? Number(get('widthCm')) : undefined,
      heightCm: get('heightCm') != null ? Number(get('heightCm')) : undefined,
      photos: rowPhotos(row, rowNumber),      // patch-bulk-photo-columns
      // patch-bulk-stock-shown: a Stock cell that is not a whole number from 1 to 100 is kept as text (stockBad) and the row uses "Stock each"
      ...(() => { const v = get('stock'); const t = v != null ? bulkCellText(v) : ''; if (t === '') return { stock: null }; const n = Number(t); return Number.isInteger(n) && n >= 1 && n <= 100 ? { stock: n } : { stock: null, stockBad: t }; })(),      // patch-supplier-mass-ready
      car: bulkCarOf(get('carBrand'), get('carModel'), bulkCellText(get('carYears')) || bulkFromTo(get('carFrom'), get('carTo'))),      // patch-supplier-bulk-cars      // patch-pick-lists: or From / To
    });
  });
  return items;
}

// "34116792217-2.jpg" -> { key: "34116792217", n: 2, kind: "image" }; "34116792217.mp4" -> { key, n: 0, kind: "video" }; anything else -> null.
function bulkMediaFileInfo(fileName) {
  const m = /^(.*)\.([a-z0-9]+)$/i.exec(String(fileName || ''));
  if (!m) return null;
  const ext = m[2].toLowerCase();
  const kind = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? 'image' : ['mp4', 'webm', 'mov'].includes(ext) ? 'video' : null;
  if (!kind) return null;
  const parts = /^(.*?)(?:[-_ ](\d{1,2}))?$/.exec(m[1].trim());
  return { key: bulkOeKey(parts[1]), n: parts[2] ? Number(parts[2]) : 0, kind };
}
const bulkOeKey = (s) => String(s || '').toUpperCase().replace(/[\s\-_.]/g, '');

function BulkUploadPanel({ onCancel, onImported }) {
  const { t, lang } = useLang();
  const b = t.products.bulk;
  const font = useBodyFont();
  const L = (zh, en) => tx(lang, zh, en);

  const [step, setStep] = useState('setup'); // 'setup' | 'preview' | 'results'
  const [stockEach, setStockEach] = useState(100);      // patch-stock-defaults: was 10      // patch-supplier-mass-ready: the stock of every row that has none in the file (1 to 100)
  const [error, setError] = useState(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [rows, setRows] = useState([]);          // { oemNumber, itemName, price, category, part, match, images: [url], video: {url}|null, busy, rowError }
  const [catalog, setCatalog] = useState([]);    // [{ id, nameEn, nameZh, parts: [{ nameEn, nameZh, hasShipping }] }]
  const [unplaced, setUnplaced] = useState([]);  // file names that matched no row
  const [xlsPhotos, setXlsPhotos] = useState(null);      // patch-bulk-photo-columns: { total, done, failed, running } for the photos taken from the file
  const [results, setResults] = useState(null);
  const [requirements, setRequirements] = useState({ minPhotos: 4, photosRequired: true, videoRequired: true, maxVideoDurationSeconds: 8 });
  const [versionChoice, setVersionChoice] = useState({ mode: 'all', ids: [] });

  // The vehicle (Brand, Model, Year, then its versions): the same as the single-product form; it applies to every row.
  const cascade = useVehicleCascade({ onError: setError });
  const { selectedGenerationId, selectedYear } = cascade;
  useEffect(() => { fetchProductRequirements().then(setRequirements).catch(() => {}); }, []);
  // patch-bulk-car-after: the car chosen for the rows without one, as text, and the "already yours" check for those rows once it is chosen
  const pageCarText = selectedGenerationId && selectedYear ? [cascade.selectedBrand, cascade.selectedModel].map((o) => (o ? (lang === 'zh' && o.nameZh ? o.nameZh : o.name) : null)).filter(Boolean).concat(String(selectedYear)).join(' ') + (versionChoice.mode === 'some' ? L(tt`（${versionChoice.ids.length} 个版本）`, tt` (${versionChoice.ids.length} version${versionChoice.ids.length === 1 ? '' : 's'})`) : L('（所有版本）', ', all versions')) : '';
  const versionKey = versionChoice.mode === 'some' ? versionChoice.ids.join(',') : 'all';
  useEffect(() => {
    if (step !== 'preview' || !selectedGenerationId || !selectedYear) return undefined;
    const idx = rows.map((r, k) => (!r.car ? k : -1)).filter((k) => k >= 0);
    if (!idx.length) return undefined;
    let live = true;
    const batchCar = { generationId: selectedGenerationId, year: Number(selectedYear), ...(versionChoice.mode === 'some' ? { versionIds: versionChoice.ids } : {}) };
    matchBulkItemNames(getStoredToken(), idx.map((k) => rows[k].itemName), idx.map((k) => rows[k].oemNumber), batchCar).then((found) => {
      if (!live) return;
      const have = new Set(found.existingOeNames || []);
      setRows((prev) => prev.map((r) => (r.car ? r : { ...r, exists: Boolean(String(r.oemNumber ?? '').trim()) && have.has(`${String(r.oemNumber ?? '').trim().toUpperCase()}|${bulkNameKey(r.itemName)}`) })));
    }).catch(() => {});
    return () => { live = false; };
  }, [step, selectedGenerationId, selectedYear, versionKey, rows.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateRow = (i, patch) => setRows((prev) => prev.map((r, k) => (k === i ? { ...r, ...(typeof patch === 'function' ? patch(r) : patch) } : r)));
  // patch-bulk-no-years: a row's years, narrowed on the page (empty = every year Leap has for the model); checked again by the server
  const narrowYears = (i) => {
    const r = rows[i]; if (!r || !r.car) return;
    const car = { ...r.car, years: String(r.yearsEdit || '').trim() };
    updateRow(i, { car, carCheck: null, yearsEdit: undefined });
    checkBulkCars(getStoredToken(), [car]).then(([c]) => updateRow(i, { carCheck: c || null })).catch(() => {});
  };
  const catName = (c) => (lang === "zh" ? c.nameZh || c.nameEn : (lang === "ar" && c.nameAr) || (lang === "tr" && c.nameTr) || c.nameEn);
  const partsOf = (categoryId) => (catalog.find((c) => c.id === categoryId) || { parts: [] }).parts;
  const partInfo = (r) => partsOf(r.category).find((p) => p.nameEn === r.part) || null;
  const photosOk = (r) => r.images.length >= photoMin(requirements) && r.images.length <= photoMax(requirements);      // patch-photos-up-to-4
  // patch-bulk-slots-from-settings: the table offers exactly the number of photos Settings asks for (none when photos are off), and a
  // Video column only when Settings requires a video. The columns share the screen width.
  const bulkSlots = requirements.photosRequired ? Math.max(1, Number(requirements.minPhotos) || 0) : 0;
  const showVideo = Boolean(requirements.videoRequired);
  const bulkCols = (() => {
    const ph = bulkSlots ? Math.max(7, bulkSlots * 3.4 + 2.5) : 0; const vd = showVideo ? 8 : 0;
    const base = [11, 20, 8, 13, 11, 12]; const sum = base.reduce((a, x) => a + x, 0);
    return base.map((x) => (x * (100 - ph - vd)) / sum).concat(ph ? [ph] : [], vd ? [vd] : []);
  })();
  const videoOk = (r) => !requirements.videoRequired || Boolean(r.video);
  // What the row will become: the server decides in the end (weight and size are set by Leap, never asked of the supplier).
  const rowState = (r) => {
    if (r.repeatOf !== null && r.repeatOf !== undefined) return 'repeated';   // skipped: the first row with this OE number counts
    if (r.exists) return 'update';                                           // updates the price of the supplier's product with this OE number
    if (!r.category || !r.part) return 'choose';
    if (!photosOk(r)) return 'photos';
    if (!videoOk(r)) return 'video';
    return 'ready';
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setIsParsing(true);
    try {
      const items = await parseBulkUploadFile(file);
      if (items.length === 0) {
        setError(L('未能在此文件中识别出任何商品行。', "Couldn't recognize any product rows in this file."));
        return;
      }
      let found = { catalog: [], results: [] };
      const batchCar = { generationId: selectedGenerationId, year: Number(selectedYear), ...(versionChoice.mode === 'some' ? { versionIds: versionChoice.ids } : {}) };
      try { found = await matchBulkItemNames(getStoredToken(), items.map((it) => it.itemName), items.map((it) => it.oemNumber), batchCar); }
      catch (err) { if (err instanceof SessionExpiredError) throw err; setError(L('无法根据名称识别分类，请逐行选择。', 'The category could not be found from the names; choose it on each row.')); }
      setCatalog(found.catalog || []);
      // An OE number the supplier already has updates that product's price; the same OE number again in this file is skipped (only its first row counts).
      const haveOe = new Set(found.existingOeNames || []);      // patch-bulk-same-oe-names: "OE|name" you already have for this car
      const firstRowOf = new Map();
      const rowKey = (it) => `${String(it.oemNumber ?? '').trim().toUpperCase()}|${bulkNameKey(it.itemName)}${bulkCarKey(it.car)}`;
      items.forEach((it, i) => { const k = String(it.oemNumber ?? '').trim().toUpperCase(); if (k && !firstRowOf.has(rowKey(it))) firstRowOf.set(rowKey(it), i); });      // patch-supplier-bulk-cars: the same OE for another car is another product
      setRows(items.map((it, i) => {
        const m = (found.results || [])[i] || { state: 'none' };
        const k = String(it.oemNumber ?? '').trim().toUpperCase();
        const first = firstRowOf.get(rowKey(it));
        // the other rows of this file with this OE number (and car) but another name: each is its own product
        const sameOe = k && first === i ? items.map((x, j) => j).filter((j) => j !== i && firstRowOf.get(rowKey(items[j])) === j && String(items[j].oemNumber ?? '').trim().toUpperCase() === k && bulkCarKey(items[j].car) === bulkCarKey(it.car)) : [];
        return { sameOe, exists: !it.car && Boolean(k) && haveOe.has(`${k}|${bulkNameKey(it.itemName)}`), car: it.car || null, carCheck: null, repeatOf: k && first !== i ? first : null, oemNumber: it.oemNumber, itemName: it.itemName, price: it.price, stock: it.stock ?? null, stockBad: it.stockBad || null, ...(() => { const fp = bulkFilePick(it, found.catalog); return { category: (fp && fp.category) || m.category || '', part: (fp && fp.category ? fp.part : '') || m.part || '', position: bulkPositionOf(it.position) }; })(),      // patch-pick-lists
         match: m.state || 'none', candidates: m.candidates || [], images: [], video: null, busy: 0, rowError: null };
      }));
      setUnplaced([]);
      setStep('preview');
      // patch-supplier-bulk-cars: the cars written in the file, checked once (a misspelt brand or model shows on its row)
      if (items.some((it) => it.car)) {
        checkBulkCars(getStoredToken(), items.map((it) => it.car)).then((checked) => setRows((prev) => prev.map((r, i) => (r.car ? { ...r, carCheck: checked[i] || null } : r)))).catch(() => {});
      }
      importSheetPhotos(items, (i) => { const k = String(items[i].oemNumber ?? '').trim().toUpperCase(); return Boolean(k) && firstRowOf.get(rowKey(items[i])) !== i; });      // patch-bulk-photo-columns
    } catch (err) {
      setError(L('无法读取此文件，请确认它是有效的 .xlsx 文件。', "Couldn't read this file — make sure it's a valid .xlsx file."));
    } finally {
      setIsParsing(false);
    }
  };

  // One photo or one video for one row (the same checks as for one product: the server checks the photo; the video's length is checked here first).
  const uploadToRow = async (i, file, kind) => {
    updateRow(i, (r) => ({ busy: r.busy + 1, rowError: null }));
    try {
      if (kind === 'video') {
        const seconds = await getVideoDurationClientSide(file);
        if (seconds > requirements.maxVideoDurationSeconds) throw new Error(L(tt`视频过长（${seconds.toFixed(1)} 秒），最长 ${requirements.maxVideoDurationSeconds} 秒`, tt`Video too long (${seconds.toFixed(1)}s), max ${requirements.maxVideoDurationSeconds}s`));
        const result = await uploadProductVideo(getStoredToken(), file);
        updateRow(i, { video: result });
      } else {
        const result = await uploadProductImage(getStoredToken(), file);
        updateRow(i, (r) => ({ images: r.images.length < bulkSlots ? [...r.images, result.url] : r.images }));      // patch-bulk-slots-from-settings
      }
      return true;
    } catch (err) {
      updateRow(i, { rowError: `${file.name}: ${err.message}` });
      return false;
    } finally {
      updateRow(i, (r) => ({ busy: r.busy - 1 }));
    }
  };
  // patch-bulk-photo-columns: the photos found in the file are uploaded one at a time and added to their rows (a repeated OE number's are skipped)
  const importSheetPhotos = async (items, isRepeat) => {
    if (!bulkSlots) { setXlsPhotos(null); return; }      // patch-bulk-slots-from-settings: photos are off in Settings
    const jobs = [];
    items.forEach((it, i) => { if (!isRepeat(i)) (it.photos || []).forEach((p, k) => jobs.push({ i, p, n: k + 1 })); });
    if (!jobs.length) { setXlsPhotos(null); return; }
    let done = 0; let failed = 0;
    const show = (running) => setXlsPhotos({ total: jobs.length, done, failed, running });
    show(true);
    for (const j of jobs) {
      let file = j.p.pic ? bulkPhotoFile(j.p.pic, j.n) : null;
      if (!file && j.p.url) {
        try {
          const res = await fetch(j.p.url);
          if (!res.ok) throw new Error(String(res.status));
          const blob = await res.blob();
          if (!/^image\//.test(blob.type)) throw new Error('not a picture');
          file = new File([blob], `Photo ${j.n}.${bulkExtOf(`x.${(blob.type.split('/')[1] || 'jpg')}`)}`, { type: blob.type });
        } catch (err) {
          failed += 1;
          updateRow(j.i, { rowError: L(tt`照片${j.n}（链接）无法下载：请把图片本身放进单元格`, tt`Photo ${j.n} (link) could not be downloaded: put the picture itself in the cell`) });
          show(true);
          continue;
        }
      }
      if (await uploadToRow(j.i, file, 'image')) done += 1; else failed += 1;
      show(true);
    }
    show(false);
  };
  const handleRowFiles = async (i, e, kind) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    for (const f of files) await uploadToRow(i, f, kind);   // one at a time, in order
  };

  // Many files at once, each to the row of its OE number ("34116792217-1.jpg", "34116792217.mp4").
  const handleBulkMedia = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const byKey = new Map();      // patch-bulk-same-oe-names: files named by OE go to the FIRST row with that OE (not a skipped repeat)
    rows.forEach((r, i) => { const k = bulkOeKey(r.oemNumber); if (k && !byKey.has(k) && (r.repeatOf === null || r.repeatOf === undefined)) byKey.set(k, i); });
    const jobs = [];
    const notPlaced = [];
    for (const f of files) {
      const info = bulkMediaFileInfo(f.name);
      const i = info ? byKey.get(info.key) : undefined;
      if (i === undefined) notPlaced.push(f.name); else jobs.push({ i, f, info });
    }
    setUnplaced(notPlaced);
    jobs.sort((x, y) => x.i - y.i || x.info.n - y.info.n);
    for (const j of jobs) await uploadToRow(j.i, j.f, j.info.kind);
  };

  const handleSubmitImport = async () => {
    if ((!selectedGenerationId || !selectedYear) && rows.some((r) => !r.car)) { setError(L('请在上方黄色框中为没有车型的行选择车型', 'Choose the car for the rows without one, in the yellow box above.')); return; }      // patch-supplier-bulk-cars
    // patch-bulk-stock-shown: "Stock each" is checked only when some row uses it
    if (rows.some((r) => r.stock == null) && (!Number.isInteger(Number(stockEach)) || Number(stockEach) < 1 || Number(stockEach) > 100)) { setError(L('库存必须是 1 到 100 的整数', 'Stock must be a whole number from 1 to 100.')); return; }      // patch-supplier-mass-ready
    if (versionChoice.mode === 'some' && versionChoice.ids.length === 0) { setError(L('请至少选择一个版本，或选择"所有版本"', 'Tick at least one version, or choose "All versions".')); return; }
    setIsSubmitting(true);
    setError(null);
    try {
      const fitment = selectedGenerationId && selectedYear ? { generationId: selectedGenerationId, year: Number(selectedYear), ...(versionChoice.mode === 'some' ? { versionIds: versionChoice.ids } : {}) } : undefined;      // patch-supplier-bulk-cars
      const data = await bulkImportProducts(getStoredToken(), {
        fitment,
        items: rows.map((r) => ({ oemNumber: r.oemNumber, itemName: r.itemName, price: r.price, stockQuantity: r.stock ?? stockEach, car: r.car || undefined, category: r.category || undefined, part: r.part || undefined, position: r.position || undefined, images: r.images, videoUrl: r.video ? r.video.url : null })),
      });
      setResults(data.results);
      setStep('results');
      onImported?.();
    } catch (err) {
      if (err instanceof SessionExpiredError) { setError(err.message); return; }
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const closeButton = <button onClick={onCancel} aria-label={L('关闭', 'Close')} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={17} color={C.muted} /></button>;
  const chip = (text, color, bg) => <span style={{ ...font, fontSize: 11.5, fontWeight: 700, color, background: bg, borderRadius: 6, padding: '3px 8px', whiteSpace: 'nowrap' }}>{text}</span>;
  const GREEN = ['#127A4B', '#E6F5EE'];
  const AMBER = ['#8A5A12', '#FDF3E1'];
  const nameRuleText = (r) => {
    const rule = supplierNameRule(r.itemName, requirements);
    return rule.length > rule.max ? L(tt`名称过长：最多 ${rule.max} 个字符（现有 ${rule.length}），仍会导入`, tt`Name too long: at most ${rule.max} characters (has ${rule.length}), still imported`)
      : L(tt`名称过短：至少 ${rule.min} 个字符（现有 ${rule.length}），仍会导入`, tt`Name too short: at least ${rule.min} characters (has ${rule.length}), still imported`);
  };
  const missingText = (m) => ({ category: L('分类', 'category'), part: L('部件', 'part'), dimensions: L('重量和尺寸', 'weight and size'), photos: L('照片', 'photos'), video: L('视频', 'video'), position: L('位置', 'position') }[m] || m);

  if (step === 'results') {
    const ok = results.filter((r) => r.success);
    const review = ok.filter((r) => r.status === 'translating').length;
    const updated = ok.filter((r) => r.status === 'updated').length;
    const drafts = ok.length - review - updated;
    const skipped = results.filter((r) => r.repeated).length;
    const failed = results.length - ok.length - skipped;
    return (
      <Card title={b.title} action={closeButton}>
        <div style={{ padding: 20 }}>
          <div data-testid="bulk-results-summary" style={{ ...font, fontSize: 14, fontWeight: 700, color: C.ink, marginBottom: 6 }}>
            {L(tt`导入完成：${review} 件已交给 Leap 审核`, tt`Import complete: ${review} sent to Leap for review`)}{drafts > 0 && L(tt`，${drafts} 件为草稿`, tt`, ${drafts} saved as drafts`)}{updated > 0 && L(tt`，${updated} 件已更新价格`, tt`, ${updated} prices updated`)}{skipped > 0 && L(tt`，${skipped} 件重复已跳过`, tt`, ${skipped} repeated rows skipped`)}{failed > 0 && L(tt`，${failed} 件失败`, tt`, ${failed} failed`)}
          </div>
          {ok.some((r) => r.status === 'translating' && (r.missing || []).length) && <div data-testid="bulk-results-leap-asks" style={{ ...font, fontSize: 12.5, color: C.muted, marginBottom: 14 }}>{L('如有缺少的内容，Leap 会通知您补充（产品 › 未发布）。', 'If anything is missing, Leap will ask you (Products › Not published).')}</div>}{/* patch-moderation-everything */}
          {drafts > 0 && <div style={{ ...font, fontSize: 12.5, color: C.muted, marginBottom: 14 }}>{L('草稿请前往"我的草稿（未发布）"补全缺少的内容。', 'Finish the drafts in My Drafts (Not published): each one says what it still needs.')}</div>}
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><Th>{L('行', 'Row')}</Th><Th>OE Number</Th><Th>{L('名称', 'Name')}</Th><Th align="right">{L('价格 (¥)', 'Price (¥)')}</Th><Th>{L('状态', 'Status')}</Th></tr></thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.index}>
                  <Td>{r.index + 1}</Td>
                  <Td>{rows[r.index]?.oemNumber}</Td>
                  <Td>{rows[r.index]?.itemName}</Td>
                  <Td align="right">{rows[r.index]?.price ?? '—'}</Td>
                  <Td>{!r.success ? (r.repeated ? chip(L('文件中重复：已跳过', 'Repeated in this file: skipped'), C.muted, '#EEF0F3') : <span style={{ ...font, color: C.red, fontSize: 12 }}>{apiMessage(r.error)}</span>)
                    : r.status === 'updated' ? chip(L('已更新价格', 'Price updated'), '#1D4E89', '#E5EEF9')
                    : r.status === 'translating' && (r.missing || []).length ? chip(L(tt`已交给 Leap · 缺少 ${(r.missing || []).map(missingText).join('、')}`, tt`Sent to Leap · ${(r.missing || []).map(missingText).join(', ')} missing`), ...AMBER)      // patch-moderation-everything
                    : r.status === 'translating' ? chip(L('已提交审核', 'Sent for review'), ...GREEN)
                    : chip(L(tt`草稿：缺少 ${(r.missing || []).map(missingText).join('、')}`, tt`Draft: needs ${(r.missing || []).map(missingText).join(', ')}`), ...AMBER)}
                    {r.success && r.nameWarning && <div style={{ ...font, fontSize: 11, color: '#8A5A12', marginTop: 4 }}>{L('名称不符合字数要求', 'Name outside the length rule')}</div>}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          <button onClick={onCancel} style={{ ...font, marginTop: 16, padding: '9px 16px', borderRadius: 8, border: 'none', background: C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
            {L('完成', 'Done')}
          </button>
        </div>
      </Card>
    );
  }

  const selectStyle = { ...font, width: '100%', border: `1px solid ${C.line}`, borderRadius: 6, padding: '6px 8px', fontSize: 12, background: '#fff', boxSizing: 'border-box' };
  const box = { border: `1px solid ${C.line}`, borderRadius: 14, padding: 18, marginBottom: 16, background: "#fff", overflow: "hidden", boxShadow: SHADOW.card };      // patch-add-bulk-navy
  const slot = { width: 30, height: 30, borderRadius: 6,      // patch-bulk-same-oe-names: 30 px so 4 photos fit the column
    border: `1.5px dashed ${C.line}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: C.muted, cursor: 'pointer', flex: 'none' };
  const busyAny = rows.some((r) => r.busy > 0);
  const stockMissing = rows.filter((r) => r.stock == null && (r.repeatOf === null || r.repeatOf === undefined)).length;      // patch-bulk-stock-shown
  const counts = rows.reduce((acc, r) => { const s = rowState(r); acc[s] = (acc[s] || 0) + 1; acc[r.match] = (acc[r.match] || 0) + 1; return acc; }, {});

  return (
    <Card title={b.title} action={closeButton}>
      <div style={{ padding: 20 }}>
        {/* patch-bulk-like-add: a problem shows above the navy bar at the bottom (as Add product) */}
        <style>{NAVY_FORM_CSS}</style>
        {step === 'setup' && (
          <>
            {/* patch-bulk-car-after: no vehicle step first: each row's car comes from the sheet; a car is asked after the import, only for rows without one */}

            {/* patch-bulk-like-add: the name language and the file side by side (as Photos and Video on Add product); the template is inside the file step */}
            {/* patch-supplier-phone-fixes: no "Item name language" step: the server tells it from each name (Chinese characters = Chinese) */}
            <div data-testid="bulk-lang-file-row" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16, alignItems: 'stretch', marginBottom: 16 }}>
            <div style={{ ...box, marginBottom: 0 }}>
            <NavyStep n={1} title={L('上传文件', 'Upload the file')} note={L('每行的车型取自表格中的品牌和车型（该车型的所有年份，可在下方缩小）；没有车型的行在上传后选择', "each row's car comes from its Brand and Model in the sheet (every year of the model; narrow it below); rows without one: you choose after the upload")} />
            <div data-navy-hero="" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, borderRadius: 12, marginBottom: 12, flexWrap: 'wrap' }}>
              <span style={{ width: 38, height: 38, borderRadius: 10, background: 'rgba(249,179,23,0.15)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><FileSpreadsheet size={20} color={C.signal} /></span>
              <div style={{ flex: '1 1 220px' }}>
                <div style={{ ...font, fontSize: 13, fontWeight: 700, color: C.ink }}>{L('Excel 模板：3 列必填，另有可选列', 'Excel template: 3 columns, plus optional ones')}</div>
                <div style={{ ...font, fontSize: 11.5, color: C.muted }}>{L('OE 编号 · 商品名称 · 价格（人民币）。可选：库存、品牌、车型（每行自己的车型）。分类和部件类型将根据商品名称自动识别。', 'OE Number · Item Name · Price (RMB). Optional: Stock, Brand, Model (each row\'s own car). The category and part class are found from the item name.')}</div>
              </div>
              <button onClick={() => downloadBulkTemplate(lang)} style={{ ...font, display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 8, border: 'none', background: C.signal, color: C.onSignal, boxShadow: SHADOW.goldRaised, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                <Download size={13} /> {b.download}
              </button>
            </div>
            <label style={{ display: 'block', border: `2px dashed ${C.navySoft}`, background: '#F4F8FD', borderRadius: 12, padding: 22, textAlign: 'center', color: C.muted, cursor: 'pointer', opacity: 1 }}>
              <Upload size={20} style={{ marginBottom: 6 }} />
              <div style={{ ...font, fontSize: 12.5 }}>{isParsing ? L('正在读取文件…', 'Reading file…') : b.dropHint}</div>
              <input type="file" accept=".xlsx" style={{ display: 'none' }} onChange={handleFileSelect} disabled={isParsing} />
            </label>
            </div>
            </div>
          </>
        )}

        {step === 'preview' && (
          <div style={box}>
            <NavyStep n={2} title={L('导入前请检查每一行', 'Check the rows before importing')} note={[cascade.selectedBrand, cascade.selectedModel].map((o) => (o ? (lang === 'zh' && o.nameZh ? o.nameZh : o.name) : null)).concat(selectedYear || null).filter(Boolean).join(' · ')} />
            {(() => {      /* patch-bulk-car-after: the car for the rows that have none in the file */
              const noCar = rows.map((r, k) => (!r.car && (r.repeatOf === null || r.repeatOf === undefined) ? k + 1 : null)).filter(Boolean);
              if (!noCar.length) return null;
              const list = noCar.length > 12 ? `${noCar.slice(0, 12).join(', ')}…` : noCar.join(', ');
              return (
                <div data-testid="bulk-nocar-panel" style={{ background: '#FFF9EC', border: '1.5px solid #F2C46D', borderRadius: 12, padding: '14px 16px', marginBottom: 14 }}>
                  <div style={{ ...font, fontSize: 14.5, fontWeight: 800, color: '#7A4E0A' }}>{L(tt`文件中有 ${noCar.length} 行没有车型：请为它们选择车型`, tt`${noCar.length} row${noCar.length === 1 ? ' has' : 's have'} no car in the file: choose their car`)}</div>
                  <div style={{ ...font, fontSize: 12.5, color: '#7A4E0A', margin: '2px 0 10px' }}>{L(tt`第 ${list} 行。其他行使用表格中的车型。`, tt`Row${noCar.length === 1 ? '' : 's'} ${list}. The other rows keep the car from the sheet.`)}</div>
                  <VehiclePicker cascade={cascade} idPrefix="bulk" threeCols>
                    <VersionsStep generationId={selectedGenerationId} year={selectedYear} value={versionChoice} onChange={setVersionChoice} />
                  </VehiclePicker>
                </div>
              );
            })()}
            {xlsPhotos && (      /* patch-bulk-photo-columns */
              <div data-testid="bulk-xls-photos" style={{ ...font, display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, padding: '8px 12px', borderRadius: 10, fontSize: 12.5, fontWeight: 700,
                background: xlsPhotos.running ? '#EEF3F7' : xlsPhotos.failed ? '#FFF1D6' : '#DDF5EA', color: xlsPhotos.running ? C.navy : xlsPhotos.failed ? '#8A5A00' : '#0F6B47' }}>
                {xlsPhotos.running
                  ? L(tt`正在上传文件中的照片：${xlsPhotos.done + xlsPhotos.failed} / ${xlsPhotos.total}…`, tt`Uploading the photos from the file: ${xlsPhotos.done + xlsPhotos.failed} of ${xlsPhotos.total}…`)
                  : `${xlsPhotos.failed ? '⚠' : '✓'} ${L(tt`已从文件添加 ${xlsPhotos.done} 张照片`, tt`${xlsPhotos.done} photos taken from the file`)}${xlsPhotos.failed ? ` · ${L(tt`${xlsPhotos.failed} 张无法使用（原因见该行）`, tt`${xlsPhotos.failed} could not be used (see the row)`)}` : ''}`}
              </div>
            )}
            <div data-testid="bulk-counts" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              {chip(L(tt`${rows.length} 行`, tt`${rows.length} rows`), C.ink, '#EEF0F3')}
              {chip(L(tt`${counts.found || 0} 行已根据名称识别`, tt`${counts.found || 0} found from the name`), ...GREEN)}
              {(counts.choose || 0) > 0 && chip(L(tt`${counts.choose} 行需要选择`, tt`${counts.choose} need a choice`), ...AMBER)}
              {rows.filter((r) => !supplierNameRule(r.itemName, requirements).ok).length > 0 && chip(L(tt`${rows.filter((r) => !supplierNameRule(r.itemName, requirements).ok).length} 行名称不符合字数要求（仍会导入）`, tt`${rows.filter((r) => !supplierNameRule(r.itemName, requirements).ok).length} names outside the length rule (still imported)`), ...AMBER)}
              {chip(L(tt`${counts.ready || 0} 行可提交审核`, tt`${counts.ready || 0} ready for review`), ...GREEN)}
              {(counts.update || 0) > 0 && chip(L(tt`${counts.update} 行此车型已有此 OE 编号（更新价格）`, tt`${counts.update} already yours for this car (price updated)`), '#1D4E89', '#E5EEF9')}
              {rows.some((r) => r.sameOe && r.sameOe.length) && chip(L(tt`${rows.filter((r) => r.sameOe && r.sameOe.length).length} 行 OE 编号相同但名称不同：各为一个商品`, tt`${rows.filter((r) => r.sameOe && r.sameOe.length).length} same OE, different name: each its own product`), ...GREEN)}
              {(counts.repeated || 0) > 0 && chip(L(tt`${counts.repeated} 行在文件中重复（跳过）`, tt`${counts.repeated} repeated in this file (skipped)`), C.muted, '#EEF0F3')}
              {rows.length - (counts.ready || 0) - (counts.update || 0) - (counts.repeated || 0) > 0 && chip(L(tt`${rows.length - (counts.ready || 0) - (counts.update || 0) - (counts.repeated || 0)} 行缺少内容：也交给 Leap，Leap 会通知您`, tt`${rows.length - (counts.ready || 0) - (counts.update || 0) - (counts.repeated || 0)} miss something: sent to Leap too, Leap will ask you`), ...AMBER)}{/* patch-moderation-everything */}
            </div>

            {(bulkSlots > 0 || showVideo) && <div style={{ display: 'flex', alignItems: 'center', gap: 12, border: '1.5px dashed #9DB4D6', background: '#F4F8FD', borderRadius: 10, padding: '12px 14px', marginBottom: 12, flexWrap: 'wrap' }}>
              <ImagePlus size={22} color={C.torque} />
              <div style={{ flex: '1 1 300px' }}>
                <div style={{ ...font, fontSize: 13, fontWeight: 700, color: C.ink }}>{L('一次为多行添加照片和视频', 'Add photos and videos for many rows at once')}</div>
                <div style={{ ...font, fontSize: 11.5, color: C.muted }}>{L('按 OE 编号命名文件：34116792217-1.jpg、34116792217-2.jpg、34116792217.mp4。每个文件会放到对应的行。', 'Name each file by its OE number: 34116792217-1.jpg, 34116792217-2.jpg, 34116792217.mp4. Each file goes to its row.')}</div>
              </div>
              <label style={{ ...font, padding: '8px 14px', borderRadius: 8, border: '1px solid #9DB4D6', background: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                {L('选择文件', 'Choose files')}
                <input type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" style={{ display: 'none' }} onChange={handleBulkMedia} data-testid="bulk-media-input" />
              </label>
            </div>}
            {unplaced.length > 0 && (
              <div data-testid="bulk-unplaced" style={{ ...font, fontSize: 12, color: '#8A5A12', background: '#FDF3E1', borderRadius: 8, padding: 10, marginBottom: 12 }}>
                {L('这些文件没有对应的 OE 编号，请在对应行手动添加：', 'These files match no OE number; add them on their row by hand: ')}{unplaced.join(', ')}
              </div>
            )}

            {/* patch-bulk-same-oe-names: the heading row stays on top while the rows scroll; the columns share the screen width (no sideways scroll) */}
            <style>{`.bulk-fit{max-height:560px;overflow-y:auto;overflow-x:hidden;border:1px solid ${C.line};border-radius:10px}
.bulk-fit table{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:0}
.bulk-fit thead th{position:sticky;top:0;z-index:2;background:${C.navy}!important;color:#fff!important;white-space:normal!important;padding:9px 8px!important;line-height:1.25;vertical-align:bottom}
.bulk-fit tbody td{padding:8px!important;vertical-align:top!important;overflow-wrap:anywhere;font-size:12.5px!important}
.bulk-fit [data-testid^=bulk-status-] > span{white-space:normal!important;max-width:100%;line-height:1.3;border-radius:8px!important}
.bulk-fit select{width:100%!important;min-width:0!important}
.bulk-fit .bulk-pair td:first-child{box-shadow:inset 3px 0 0 #127A4B}`}</style>
            <div className="bulk-fit" data-testid="bulk-table">
              <table>
                <colgroup>{bulkCols.map((w, k) => <col key={k} style={{ width: `${w}%` }} />)}</colgroup>
                <thead><tr>
                  <Th>OE Number</Th><Th>{L('商品名称', 'Item Name')}</Th><Th align="right">{L('价格 (¥)', 'Price (¥)')}</Th><Th>{L('车型', 'Car')}</Th>      {/* patch-supplier-bulk-cars */}
                  <Th>{L('分类', 'Category')}</Th><Th>{L('部件类型', 'Part class')}</Th>
                  {bulkSlots > 0 && <Th>{L(tt`照片（需 ${bulkSlots} 张）`, tt`Photos (${bulkSlots} required)`)}</Th>}
                  {showVideo && <Th>{L('视频（必填）', 'Video (required)')}</Th>}
                </tr></thead>
                <tbody>
                  {rows.map((r, i) => {
                    const state = rowState(r);
                    const needsChoice = !r.category || !r.part;
                    const warn = needsChoice ? { border: '1.5px solid #B26A00' } : {};
                    return (
                      <tr key={i} data-testid={`bulk-row-${i}`} className={(r.sameOe && r.sameOe.length) || rows.some((x) => x.sameOe && x.sameOe.includes(i)) ? 'bulk-pair' : undefined}>
                        <Td>{r.oemNumber || <span style={{ color: C.red }}>{L('缺失', 'missing')}</span>}</Td>
                        <Td>
                          <div style={{ fontWeight: 600 }}>{r.itemName || <span style={{ color: C.red }}>{L('缺失', 'missing')}</span>}</div>
                          <div style={{ marginTop: 5, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }} data-testid={`bulk-status-${i}`}>
                          {state === 'repeated' ? chip(L(tt`与第 ${r.repeatOf + 1} 行 OE 编号和名称相同：跳过`, tt`Same OE and name as row ${r.repeatOf + 1}: skipped`), C.muted, '#EEF0F3')
                            : state === 'update' ? chip(L('此车型已有此 OE 编号和名称：将更新价格', 'Already yours for this car: price will be updated'), '#1D4E89', '#E5EEF9')
                            : state === 'ready' ? chip(L('可提交审核', 'Ready: goes to review'), ...GREEN)
                            : state === 'choose' ? chip(r.match === 'many' ? L(tt`${r.candidates.length} 个可能：请选择`, tt`${r.candidates.length} possible: choose`) : L('未识别：请选择', 'Not found: choose'), ...AMBER)
                            : chip(L(tt`缺少${missingText(state)}：Leap 会通知您`, tt`${missingText(state)} missing: Leap will ask you`), ...AMBER)}{/* patch-moderation-everything */}
                          {state !== 'repeated' && ((r.sameOe && r.sameOe.length) || rows.some((x) => x.sameOe && x.sameOe.includes(i))) && <span data-testid={`bulk-same-oe-${i}`} style={{ ...font, fontSize: 11, color: '#127A4B', fontWeight: 700 }}>{L('同一 OE 编号、不同名称：独立商品', 'Same OE, other name: its own product')}</span>}
                          {!supplierNameRule(r.itemName, requirements).ok && <div data-testid={`bulk-name-warning-${i}`} style={{ ...font, fontSize: 11, color: '#8A5A12' }}>{nameRuleText(r)}</div>}
                          {r.rowError && <div style={{ ...font, fontSize: 11, color: C.red }}>{r.rowError}</div>}
                          </div>
                        </Td>
                        <Td align="right">
                          {r.price ?? <span style={{ color: C.red }}>{L('缺失', 'missing')}</span>}
                          {/* patch-bulk-stock-shown: the stock that will be saved for this row */}
                          <div data-testid={`bulk-stock-${i}`} style={{ ...font, fontSize: 11, marginTop: 4, color: r.stockBad ? '#B42318' : C.muted, fontWeight: r.stock != null ? 400 : 600 }}>
                            {r.stockBad ? L(tt`库存“${r.stockBad}”无效（1–100）：用 ${stockEach}`, tt`Stock “${r.stockBad}” is not 1–100: uses ${stockEach}`)
                              : r.stock != null ? L(tt`库存 ${r.stock}`, tt`Stock ${r.stock}`) : L(tt`库存 ${stockEach}（下方）`, tt`Stock ${stockEach} (below)`)}
                          </div>
                        </Td>
                        <Td style={{ fontSize: 12 }} data-testid={`bulk-car-${i}`}>{!r.car ? (pageCarText ? <span style={{ color: '#8A5A12', fontWeight: 700 }}>{L(tt`上方所选：${pageCarText}`, tt`From the choice above: ${pageCarText}`)}</span> : <span style={{ color: '#B26A00', fontWeight: 700 }}>{L('请在上方选择车型', 'Choose the car above')}</span>)
                          : !r.carCheck ? <span style={{ color: C.muted }}>{r.car.brand} {r.car.model} {r.car.years}</span>
                          : r.carCheck.error ? <span style={{ color: C.red, fontWeight: 700 }}>⚠ {r.carCheck.error}</span>
                          : <span><span style={{ color: '#127A4B', fontWeight: 700 }}>✓</span> {r.carCheck.label}{r.carCheck.allYears ? <span style={{ color: C.muted }}> · {L('全部年份', 'all years')}</span> : null}{r.carCheck.missingYears && r.carCheck.missingYears.length && !r.carCheck.allYears ? <span style={{ color: '#8A5A12' }}> · {L('不在列表中：', 'not in the list: ')}{r.carCheck.missingYears.join(', ')}</span> : null}</span>}
                          {r.car && r.carCheck && !r.carCheck.error && (r.yearsEdit === undefined
                            ? <div><button type="button" data-testid={`bulk-years-${i}`} onClick={() => updateRow(i, { yearsEdit: r.car.years || '' })} style={{ border: 0, background: 'none', padding: '2px 0', color: '#1D4E89', fontWeight: 700, fontSize: 12, cursor: 'pointer', textDecoration: 'underline' }}>{r.car.years ? L('修改年份', 'Change years') : L('缩小年份', 'Narrow the years')}</button></div>
                            : <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 3 }}>
                              <input aria-label={L(tt`第 ${i + 1} 行年份`, tt`Years of row ${i + 1}`)} data-testid={`bulk-years-input-${i}`} value={r.yearsEdit} placeholder="2016-2020" onChange={(e) => updateRow(i, { yearsEdit: e.target.value })} style={{ width: 110, height: 30, border: `1.5px solid ${C.line}`, borderRadius: 7, padding: '0 7px', fontSize: 13 }} />
                              <button type="button" data-testid={`bulk-years-ok-${i}`} onClick={() => narrowYears(i)} style={{ height: 30, borderRadius: 7, border: 'none', background: C.navy, color: '#fff', fontWeight: 700, fontSize: 12, padding: '0 10px', cursor: 'pointer' }}>OK</button>
                              <button type="button" onClick={() => updateRow(i, { yearsEdit: undefined })} aria-label={L('取消', 'Cancel')} style={{ height: 30, border: 0, background: 'none', color: C.muted, cursor: 'pointer' }}>✕</button>
                            </div>)}{/* patch-bulk-no-years: empty = every year of the model; or 2016-2020, 2018, 2016, 2018 */}</Td>      {/* patch-supplier-bulk-cars */}
                        <Td>
                          <select aria-label={L(tt`第 ${i + 1} 行分类`, tt`Category of row ${i + 1}`)} style={{ ...selectStyle, ...warn }} value={r.category} onChange={(e) => updateRow(i, { category: e.target.value, part: '', match: 'chosen' })}>
                            <option value="">{L('请选择…', 'Choose…')}</option>
                            {catalog.map((c) => <option key={c.id} value={c.id}>{catName(c)}</option>)}
                          </select>
                        </Td>
                        <Td>
                          <select aria-label={L(tt`第 ${i + 1} 行部件类型`, tt`Part class of row ${i + 1}`)} style={{ ...selectStyle, ...warn }} value={r.part} onChange={(e) => updateRow(i, { part: e.target.value, match: 'chosen' })} disabled={!r.category}>
                            <option value="">{L('请选择…', 'Choose…')}</option>
                            {partsOf(r.category).map((p) => <option key={p.nameEn} value={p.nameEn}>{lang === "zh" ? p.nameZh || p.nameEn : (lang === "ar" && p.nameAr) || (lang === "tr" && p.nameTr) || p.nameEn}</option>)}
                          </select>
                        </Td>
                        {bulkSlots > 0 && <Td>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            {Array.from({ length: bulkSlots }, (_, k) => k).map((k) => (r.images[k] ? (
                              <div key={k} style={{ position: 'relative', width: 30, height: 30, flex: 'none' }}>
                                <img src={`${API_BASE_URL}${r.images[k]}`} alt="" style={{ width: 30, height: 30, objectFit: 'cover', borderRadius: 6, border: `1px solid ${C.line}` }} />
                                <button aria-label={L('删除照片', 'Remove photo')} onClick={() => updateRow(i, (row) => ({ images: row.images.filter((_, x) => x !== k) }))} style={{ position: 'absolute', top: -6, insetInlineEnd: -6, width: 16, height: 16, borderRadius: '50%', border: 'none', background: C.red, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><X size={10} /></button>
                              </div>
                            ) : (
                              <label key={k} style={slot} aria-label={L(tt`第 ${i + 1} 行添加照片`, tt`Add a photo to row ${i + 1}`)}>
                                {r.busy > 0 && k === r.images.length ? <span style={{ fontSize: 10 }}>…</span> : <Plus size={14} />}
                                <input type="file" multiple accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={(e) => handleRowFiles(i, e, 'image')} />
                              </label>
                            )))}
                          </div>
                        </Td>}
                        {showVideo && <Td>
                          {r.video ? (
                            <div style={{ position: 'relative', width: 44, height: 32 }}>
                              <div style={{ width: 44, height: 32, borderRadius: 6, background: '#C9D6E8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Video size={14} color={C.ink} /></div>
                              <button aria-label={L('删除视频', 'Remove video')} onClick={() => updateRow(i, { video: null })} style={{ position: 'absolute', top: -6, insetInlineEnd: -6, width: 16, height: 16, borderRadius: '50%', border: 'none', background: C.red, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><X size={10} /></button>
                            </div>
                          ) : (
                            <label style={{ ...slot, width: 44 }} aria-label={L(tt`第 ${i + 1} 行添加视频`, tt`Add a video to row ${i + 1}`)}>
                              <Video size={14} />
                              <input type="file" accept="video/mp4,video/webm,video/quicktime" style={{ display: 'none' }} onChange={(e) => handleRowFiles(i, e, 'video')} />
                            </label>
                          )}
                        </Td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ ...font, fontSize: 11.5, color: C.muted, marginTop: 10 }}>
              {L('每一行都可以在这里修改。每一行都会交给 Leap 审核；缺少内容的行，Leap 会在"未发布"中通知您补充。', 'Every row can be changed here. Every row goes to Leap for review; for a row still missing something, Leap asks you for the rest in Not published.')}{/* patch-moderation-everything */}
            </div>
          </div>
        )}
      </div>
      {/* patch-bulk-like-add: the navy bar (as Add product), a problem shown right above it */}
      <div style={{ margin: "0 20px 20px" }}>
        {error && <div role="alert" data-testid="bulk-message" style={{ ...font, fontSize: 13, fontWeight: 600, padding: "10px 16px", borderRadius: "14px 14px 0 0", background: "#FBE7E5", color: "#B42318", border: "1px solid #F4C7C1", borderBottom: "none" }}>⚠ {error}</div>}
        <div style={{ padding: "12px 16px", borderRadius: error ? "0 0 14px 14px" : 14, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ ...font, flex: "1 1 240px", fontSize: 12.5, color: C.onNavyMuted }}>{step === 'preview' ? L('每一行都交给 Leap 审核；缺少的内容 Leap 会通知您。', 'Every row goes to Leap for review; Leap asks you for anything missing.') : L('先选择车型，再上传文件。导入前您会逐行检查。', 'Choose the car, then upload the file. You check every row before anything is imported.')}</span>
          {step === 'preview' ? (
            <>
              {/* patch-supplier-mass-ready: the stock of rows with none in the file */}
              {/* patch-bulk-stock-shown: only when some rows have no (valid) stock in the file, with how many */}
              {stockMissing > 0 && <label style={{ ...font, display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, color: "#fff" }} title={L('文件中有“库存”列时，以该列为准', 'A Stock column in the file wins')}>
                {L(tt`没有库存的 ${stockMissing} 行，每件库存`, tt`Stock for the ${stockMissing} row${stockMissing === 1 ? '' : 's'} without stock`)}
                <input type="number" min={1} max={100} step={1} value={stockEach} data-testid="bulk-stock-each"
                  onChange={(e) => setStockEach(e.target.value === '' ? '' : Math.round(Number(e.target.value)))}
                  style={{ ...font, width: 64, padding: "7px 8px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.35)", fontSize: 13, fontWeight: 700 }} />
              </label>}
              <button onClick={() => setStep('setup')} style={{ ...font, padding: "10px 18px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.25)", background: "transparent", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>{L('返回', 'Back')}</button>
              <button disabled={isSubmitting || busyAny} onClick={handleSubmitImport} style={{ ...font, padding: "10px 18px", borderRadius: 8, border: "none", background: isSubmitting || busyAny ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 700, cursor: isSubmitting || busyAny ? "not-allowed" : "pointer" }}>
                {isSubmitting ? L('导入中…', 'Importing…') : busyAny ? L('正在上传…', 'Uploading…') : L(tt`导入 ${rows.length} 项`, tt`Import ${rows.length} items`)}
              </button>
            </>
          ) : (
            <button onClick={onCancel} style={{ ...font, padding: "10px 18px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.25)", background: "transparent", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>{L('取消', 'Cancel')}</button>
          )}
        </div>
      </div>
    </Card>
  );
}

// Real "finish this listing" step (new) -- shows only whichever real
// fields this specific draft is still missing (per its real `missing`
// array from GET /me/products/drafts), plus its real required photos
// (always needed, since photos are never in the bulk-import sheet).
// Why Leap rejected a product (Catalog moderation, migration 118): the keys the admin ticks, in the portal's language.
const REJECTION_REASON_TEXT = {
  wrong_category: withLangs({ zh: "分类错误", en: "Wrong category" }), wrong_photos: withLangs({ zh: "照片不符", en: "Wrong photos" }),
  wrong_part: withLangs({ zh: "部件类型错误", en: "Wrong part classification" }), wrong_fitment: withLangs({ zh: "适配车型错误", en: "Wrong vehicle (fitment)" }),
  wrong_oe: withLangs({ zh: "OE 编号错误", en: "Wrong OE number" }), wrong_price: withLangs({ zh: "价格异常", en: "Price looks wrong" }),
  unclear_text: withLangs({ zh: "名称或描述不清楚", en: "Name or description not clear" }), duplicate: withLangs({ zh: "重复商品", en: "Duplicate product" }),
  other: withLangs({ zh: "其他", en: "Other" }),
};
const rejectionReasonsText = (keys, lang) => (keys || []).map((k) => REJECTION_REASON_TEXT[k]?.[lang] || k).join(tx(lang, "、", ", "));

function CompleteDraftForm({ draft, onCancel, onCompleted }) {
  const { t, lang } = useLang();
  const font = useBodyFont();
  const selectStyle = useInputStyle();
  const cascadeLabel = (zh, en) => tx(lang, zh, en);

  // a product Leap rejected can change its category and part too (and its name, OE number and price, below)
  const needsCategory = Boolean(draft.rejected) || draft.missing.includes('category') || draft.missing.includes('part');
  const needsPrice = !draft.rejected && (draft.missing || []).includes('price');      // patch-smart-import

  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState(draft.category || '');
  const [parts, setParts] = useState([]);
  const [part, setPart] = useState(draft.part || '');
  const [nameZh, setNameZh] = useState(draft.nameZh || draft.name || '');
  const [oemNumber, setOemNumber] = useState(draft.oemNumber || '');
  const [price, setPrice] = useState(draft.price != null ? String(draft.price) : '');
  // Weight and size: set by Leap (the admin), never asked of the supplier.
  const [photos, setPhotos] = useState(draft.images ? draft.images.map((url) => ({ url })) : []);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [video, setVideo] = useState(draft.videoUrl ? { url: draft.videoUrl } : null);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [requirements, setRequirements] = useState({ minPhotos: 4, photosRequired: true, videoRequired: true, maxVideoDurationSeconds: 8 });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchProductRequirements().then(setRequirements).catch(() => {}); // non-critical -- falls back to the real defaults above
  }, []);

  useEffect(() => {
    if (!needsCategory) return;
    fetchCategories().then((c) => { setCategories(c); if (!category && c.length > 0) setCategory(c[0].id); }).catch((e) => setError(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!needsCategory || !category) return;
    const keep = part;      // the part already chosen stays when it belongs to this category (a rejected product opens with its own)
    setPart(""); // real fix: a stale part from a PREVIOUS category selection must not survive a category change
    fetchPartsForCategory(category).then((p) => { setParts(p); if (p.length > 0) setPart(p.some((x) => x.nameEn === keep) ? keep : p[0].nameEn); }).catch((e) => setError(e.message));
  }, [category]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePhotoSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    setIsUploadingPhoto(true);
    setError(null);
    for (const file of files) {
      try {
        const result = await uploadProductImage(getStoredToken(), file);
        setPhotos((prev) => [...prev, result]);
      } catch (err) {
        setError(err.message);
      }
    }
    setIsUploadingPhoto(false);
  };
  const removePhoto = (url) => setPhotos((prev) => prev.filter((p) => p.url !== url));

  const handleVideoSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    try {
      const durationSeconds = await getVideoDurationClientSide(file);
      if (durationSeconds > requirements.maxVideoDurationSeconds) {
        setError(cascadeLabel(
          tt`视频过长（${durationSeconds.toFixed(1)} 秒）。最长不能超过 ${requirements.maxVideoDurationSeconds} 秒。`,
          tt`Video is too long (${durationSeconds.toFixed(1)}s). Must be ${requirements.maxVideoDurationSeconds}s or less.`
        ));
        return;
      }
    } catch (e2) {
      setError(e2.message);
      return;
    }
    setIsUploadingVideo(true);
    try {
      const result = await uploadProductVideo(getStoredToken(), file);
      setVideo(result);
    } catch (err) {
      setError(err.message);
    }
    setIsUploadingVideo(false);
  };

  const removeVideo = () => setVideo(null);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      if (draft.rejected) {
        await resubmitRejectedProduct(getStoredToken(), draft.id, {
          nameZh: nameZh.trim(), category, part, oemNumber: oemNumber.trim(), price: Number(price),
          images: photos.map((p) => p.url), videoUrl: video?.url || undefined,
        });
        onCompleted();
        return;
      }
      await completeDraftProduct(getStoredToken(), draft.id, {
        price: needsPrice ? Number(price) : undefined,      // patch-smart-import: a draft read from a file without a price
        category: needsCategory ? category : undefined,
        part: needsCategory ? part : undefined,
        images: photos.map((p) => p.url),
        videoUrl: video?.url || undefined,
      });
      onCompleted();
    } catch (err) {
      if (err instanceof SessionExpiredError) throw err;
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card title={draft.name} action={<button onClick={onCancel} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={17} color={C.muted} /></button>}>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {error && <div style={{ ...font, fontSize: 12, color: C.red, background: '#FBE7E5', borderRadius: 8, padding: 10 }}>{error}</div>}
        {draft.askedAt && !draft.rejected && <div style={{ marginBottom: 12 }}><LeapAskedBox d={draft} /></div>}{/* patch-moderation-everything */}
        {draft.rejected ? (
          <>
            <div data-testid="rejection-box" style={{ ...font, background: C.redBg, borderRadius: 8, padding: '10px 12px', fontSize: 12.5, color: C.ink }}>
              <b style={{ color: C.red }}>{cascadeLabel('拒绝原因：', 'Why it was rejected: ')}</b>{rejectionReasonsText(draft.rejectionReasons, lang)}
              {draft.rejectionNote && <div style={{ marginTop: 4, color: C.muted }}>{cascadeLabel('说明：', 'Note: ')}{draft.rejectionNote}</div>}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 12 }}>
              <Field label={cascadeLabel('商品名称（中文）', 'Product name (Chinese)')}>
                <input style={selectStyle} value={nameZh} onChange={(e) => setNameZh(e.target.value)} maxLength={100} />
              </Field>
              <Field label={cascadeLabel('OEM 编号', 'OEM Number')}>
                <input style={selectStyle} value={oemNumber} onChange={(e) => setOemNumber(e.target.value)} />
              </Field>
              <Field label={cascadeLabel('价格 (¥ 人民币)', 'Price (¥ RMB)')}>
                <input type="number" step="0.01" style={selectStyle} value={price} onChange={(e) => setPrice(e.target.value)} />
              </Field>
            </div>
          </>
        ) : needsPrice ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>{/* patch-smart-import: the price the file didn't have */}
            <div style={{ ...font, fontSize: 12, color: C.muted, alignSelf: 'end' }}>{draft.oemNumber}</div>
            <Field label={cascadeLabel('价格（每件）', 'Price (each)')}>
              <input type="number" min="0.01" step="0.01" data-testid="draft-price" style={selectStyle} value={Number(price) > 0 ? price : ''} onChange={(e) => setPrice(e.target.value)} />
            </Field>
          </div>
        ) : (
          <div style={{ ...font, fontSize: 12, color: C.muted }}>
            {draft.oemNumber} · {moneySymbol()}{Number(draft.price).toFixed(2)}
          </div>
        )}

        {needsCategory && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label={cascadeLabel('分类', 'Category')}>
              <select style={selectStyle} value={category} onChange={(e) => setCategory(e.target.value)}>
                {categories.map((c) => <option key={c.id} value={c.id}>{lang === "zh" ? c.nameZh || c.nameEn : (lang === "ar" && c.nameAr) || (lang === "tr" && c.nameTr) || c.nameEn}</option>)}
              </select>
            </Field>
            <Field label={cascadeLabel('部件', 'Part Class.')}>
              <select style={selectStyle} value={part} onChange={(e) => setPart(e.target.value)} disabled={parts.length === 0}>
                {parts.map((p) => <option key={p.nameEn} value={p.nameEn}>{lang === "zh" ? p.nameZh || p.nameEn : (lang === "ar" && p.nameAr) || (lang === "tr" && p.nameTr) || p.nameEn}</option>)}
              </select>
            </Field>
          </div>
        )}

        {/* Position: not required any more (not asked). */}
        <div>
          <div style={{ ...font, fontSize: 13, fontWeight: 700, color: C.ink, marginBottom: 8 }}>
            {cascadeLabel(
              "商品照片",
              "Product photos"
            )} ({photoRuleText(lang, requirements)})
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {Array.from({ length: photoMax(requirements) }, (_, i) => i).map((i) => {
              const p = photos[i];
              if (p) {
                return (
                  <div key={p.url} style={{ position: 'relative', width: 84, height: 84 }}>
                    <img src={`${API_BASE_URL}${p.url}`} alt="" style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 8, border: `1px solid ${C.line}` }} />
                    <button onClick={() => removePhoto(p.url)} style={{ position: 'absolute', top: -6, insetInlineEnd: -6, width: 20, height: 20, borderRadius: '50%', border: 'none', background: C.red, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <X size={12} />
                    </button>
                  </div>
                );
              }
              return (
                <label key={i} style={{ width: 84, height: 84, borderRadius: 8, border: `1.5px dashed ${C.line}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', color: C.muted }}>
                  {isUploadingPhoto ? <span style={{ fontSize: 11 }}>...</span> : <ImagePlus size={20} />}
                  <span style={{ fontSize: 10 }}>{cascadeLabel('添加', 'Add')}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={handlePhotoSelect} disabled={isUploadingPhoto} />
                </label>
              );
            })}
          </div>
        </div>

        <div>
          <div style={{ ...font, fontSize: 13, fontWeight: 700, color: C.ink, marginBottom: 8 }}>
            {cascadeLabel(
              tt`商品视频（${requirements.videoRequired ? "必填" : "选填"}，最长 ${requirements.maxVideoDurationSeconds} 秒）`,
              tt`Product video (${requirements.videoRequired ? "required" : "optional"}, max ${requirements.maxVideoDurationSeconds}s)`
            )}
          </div>
          {video ? (
            <div style={{ position: 'relative', width: 160, height: 120 }}>
              <video src={`${API_BASE_URL}${video.url}`} controls style={{ width: 160, height: 120, objectFit: 'cover', borderRadius: 8, border: `1px solid ${C.line}` }} />
              <button onClick={removeVideo} style={{ position: 'absolute', top: -6, insetInlineEnd: -6, width: 20, height: 20, borderRadius: '50%', border: 'none', background: C.red, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <X size={12} />
              </button>
            </div>
          ) : (
            <label style={{ width: 160, height: 120, borderRadius: 8, border: `1.5px dashed ${C.line}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', color: C.muted }}>
              {isUploadingVideo ? <span style={{ fontSize: 11 }}>...</span> : <Video size={22} />}
              <span style={{ fontSize: 10 }}>{cascadeLabel('添加视频', 'Add video')}</span>
              <input type="file" accept="video/mp4,video/webm,video/quicktime" style={{ display: 'none' }} onChange={handleVideoSelect} disabled={isUploadingVideo} />
            </label>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={onCancel} style={{ ...font, padding: '9px 16px', borderRadius: 8, border: `1px solid ${C.line}`, background: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
            {cascadeLabel('取消', 'Cancel')}
          </button>
          <button disabled={isSubmitting} onClick={handleSubmit} style={{ ...font, padding: '9px 16px', borderRadius: 8, border: 'none', background: isSubmitting ? '#D1D5DB' : C.gauge, color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: isSubmitting ? 'default' : 'pointer' }}>
            {isSubmitting ? cascadeLabel('提交中…', 'Submitting…') : draft.rejected ? cascadeLabel('重新提交审核', 'Submit for review again') : cascadeLabel('提交审核', 'Submit for review')}
          </button>
        </div>
      </div>
    </Card>
  );
}

// patch-moderation-everything: what Leap asked for (and its note): the supplier sends it with Complete, and it goes back to Leap marked
function LeapAskedBox({ d }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const name = { photos: ['照片', 'photos'], price: ['价格', 'the price'], video: ['视频', 'the video'], category: ['分类和部件类型', 'the category and part'], other: ['其他信息', 'more information'] };
  const asks = (d.askedFor || []).map((a) => (name[a] ? (lang === 'zh' ? name[a][0] : name[a][1]) : a));
  return (
    <div data-testid="leap-asked" style={{ ...font, fontSize: 12, color: C.ink, marginTop: 6, background: '#FFF4D6', border: '1px solid #F2D58A', borderRadius: 8, padding: '6px 8px' }}>
      <b style={{ color: '#8A5A00' }}>{tx(lang, 'Leap 需要您补充：', 'Leap asked you for: ')}</b>{asks.join(tx(lang, '、', ', '))}
      {d.askNote && <div style={{ fontSize: 11.5, color: C.muted, marginTop: 3 }}>{tx(lang, '说明：', 'Note: ')}{d.askNote}</div>}
    </div>
  );
}

// Real list of a supplier's own bulk-imported drafts still needing
// completion (new) -- see GET /me/products/drafts.
export function DraftsPanel({ onCancel }) {      // patch-not-published-cards: exported for its test
  const { lang } = useLang();
  const font = useBodyFont();
  const cascadeLabel = (zh, en) => tx(lang, zh, en);
  const [drafts, setDrafts] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [editingId, setEditingId] = useState(null);
  const [filter, setFilter] = useState('all');      // all | rejected | incomplete
  const [draftQuery, setDraftQuery] = useState('');      // patch-supplier-draft-cards: search by name or OEM number
  const [draftCats, setDraftCats] = useState({});      // the category names for the cards (a draft keeps the category id)
  useEffect(() => { fetchCategories().then((list) => setDraftCats(Object.fromEntries((Array.isArray(list) ? list : []).map((c) => [c.id, c])))).catch(() => {}); }, []);

  const load = () => {
    setLoadState('loading');
    fetchMyDrafts(getStoredToken())
      .then((data) => { setDrafts(data); setLoadState('ready'); })
      .catch(() => setLoadState('error'));
  };
  useEffect(load, []);

  if (editingId) {
    const draft = drafts.find((d) => d.id === editingId);
    return <CompleteDraftForm draft={draft} onCancel={() => setEditingId(null)} onCompleted={() => { setEditingId(null); load(); }} />;
  }

  // What a draft still needs, in the portal's language (weight and size are set by Leap, so never listed).
  const rejectedCount = drafts.filter((d) => d.rejected).length;
  const draftNeedle = draftQuery.trim().toLowerCase();
  const shown = drafts      /* patch-products-tidy: always all */
    .filter((d) => !draftNeedle || [d.name, d.nameZh, d.oemNumber].some((s) => s && String(s).toLowerCase().includes(draftNeedle)));
  // patch-smart-import: + price
  const draftMissingText = (m) => ({ price: cascadeLabel('价格', 'price'), category: cascadeLabel('分类', 'category'), part: cascadeLabel('部件类型', 'classification'), position: cascadeLabel('位置', 'position'), photos: cascadeLabel('照片', 'photos'), video: cascadeLabel('视频', 'video') }[m] || m);

  // patch-not-published-cards (design B, confirmed with the person via mockup): wider cards (about 3 a row), the state as a chip on the photo
  // (Rejected / Leap asks you to fix / Needs completing), the reason and what to fix, the price with its money said once, the button inside.
  const kind = (d) => (d.rejected ? 'rejected' : d.askedAt ? 'asked' : 'incomplete');
  const counts = { all: shown.length, asked: shown.filter((d) => kind(d) !== 'rejected').length, rejected: shown.filter((d) => kind(d) === 'rejected').length };
  const listed = shown.filter((d) => filter === 'all' || (filter === 'rejected' ? kind(d) === 'rejected' : kind(d) !== 'rejected'));
  const money = (d) => { const n = Number(d.price).toFixed(2); const c = d.currencyCode || ''; return c === 'CNY' ? `¥${n}` : c === 'TRY' ? `₺${n}` : `${c} ${n}`.trim(); };
  const chipStyle = (k) => ({ rejected: { background: '#FDEEEC', color: '#A12A21' }, asked: { background: '#FFF4D6', color: '#8A5A00' }, incomplete: { background: '#E8EEF7', color: '#1D3F73' } })[k];
  const chipText = (k) => ({ rejected: cascadeLabel('✕ 已拒绝', '✕ Rejected'), asked: cascadeLabel('! Leap 需要您修改', '! Leap asks you to fix'), incomplete: cascadeLabel('待完善', 'Needs completing') })[k];
  const dateOf = (d) => { const v = d.rejected ? d.rejectedAt : d.askedAt || d.createdAt; return v ? new Date(v).toLocaleDateString(uiLocale()) : ''; };
  const filterBtn = (id, label) => (
    <button key={id} type="button" data-testid={`np-filter-${id}`} onClick={() => setFilter(id)} aria-pressed={filter === id}
      style={{ ...font, border: `1px solid ${filter === id ? C.navy || '#0B3146' : C.line}`, background: filter === id ? (C.navy || '#0B3146') : '#fff', color: filter === id ? '#fff' : C.ink, borderRadius: 999, padding: '5px 11px', fontSize: 12, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' }}>
      {label} <span style={{ display: 'inline-grid', placeItems: 'center', minWidth: 18, height: 18, borderRadius: 999, background: filter === id ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.07)', fontSize: 11, padding: '0 4px', marginInlineStart: 3 }}>{counts[id]}</span>
    </button>
  );

  return (
    <Card title={cascadeLabel('未发布', 'Not published')} action={<span style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '0 1 auto', minWidth: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      {loadState === 'ready' && drafts.length > 0 && <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{[filterBtn('all', cascadeLabel('全部', 'All')), filterBtn('asked', cascadeLabel('需要修改', 'Leap asks you to fix')), filterBtn('rejected', cascadeLabel('已拒绝', 'Rejected'))]}</span>}
      {loadState === 'ready' && drafts.length > 3 && <span data-testid="drafts-search" style={{ display: 'flex', alignItems: 'center', gap: 6, border: `1px solid ${C.line}`, borderRadius: 9, padding: '5px 9px', background: '#fff' }}>
        <Search size={14} color={C.muted} />
        <input value={draftQuery} onChange={(e) => setDraftQuery(e.target.value)} placeholder={cascadeLabel('按名称或 OEM 编号搜索…', 'Search by name or OEM number…')} aria-label={cascadeLabel('搜索草稿', 'Search drafts')} style={{ ...font, border: 'none', outline: 'none', fontSize: 12.5, width: 190, background: 'transparent' }} />
      </span>}
      <button onClick={onCancel} aria-label={cascadeLabel('关闭', 'Close')} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={17} color={C.muted} /></button></span>}>
      <div style={{ padding: 6 }}>
        {loadState === 'loading' && <div style={{ padding: 24, textAlign: 'center', ...font, fontSize: 13, color: C.muted }}>{cascadeLabel('加载中…', 'Loading…')}</div>}
        {loadState === 'error' && <div style={{ padding: 24, textAlign: 'center', ...font, fontSize: 13, color: C.red }}>{cascadeLabel('无法加载，请稍后再试。', 'Could not load. Please try again.')}</div>}
        {loadState === 'ready' && drafts.length === 0 && (
          <div data-testid="np-empty" style={{ padding: '32px 24px', textAlign: 'center', ...font, fontSize: 13, color: C.muted }}>
            <div style={{ fontSize: 15.5, fontWeight: 800, color: C.ink, marginBottom: 4 }}>{cascadeLabel('✓ 没有需要处理的商品', '✓ Nothing to fix')}</div>
            {cascadeLabel('Leap 需要您修改或拒绝的商品会显示在这里。', 'Products Leap asks you to fix, or rejects, will appear here.')}
          </div>
        )}
        {loadState === 'ready' && drafts.length > 0 && listed.length === 0 && (
          <div style={{ padding: 24, textAlign: 'center', ...font, fontSize: 13, color: C.muted }}>{cascadeLabel('没有符合条件的商品。', 'Nothing matches.')}</div>
        )}
        {loadState === 'ready' && listed.length > 0 && (
          <>
            <div style={{ ...font, fontSize: 12.5, color: C.muted, padding: '4px 10px 12px' }}>{cascadeLabel('修改后重新提交，Leap 会在上架前再次检查。', 'Fix these and send them back. Leap checks them again before they go live.')}</div>
            <div data-testid="drafts-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(max(165px, calc((100% - 60px) / 6)), 1fr))', gap: 12, padding: '0 8px 8px' }}>{/* patch-np-six: smaller cards, 6 a row at most (fewer on a narrow screen) */}
              {listed.map((d) => {
                const k = kind(d);
                const needs = d.missing.filter((m) => m !== 'dimensions' && m !== 'position');
                const img = d.images && d.images[0];
                const catRow = draftCats[d.category];
                const cat = [d.category && (catRow ? (lang === "zh" ? catRow.nameZh || catRow.nameEn : (lang === "ar" && catRow.nameAr) || (lang === "tr" && catRow.nameTr) || catRow.nameEn) : d.category), d.part].filter(Boolean).join(' › ');
                return (
                  <div key={d.id} data-testid="draft-card" data-kind={k} style={{ display: 'flex', flexDirection: 'column', background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, overflow: 'hidden', boxShadow: '0 1px 2px rgba(11,49,70,0.05)', minWidth: 0 }}>
                    <div style={{ position: 'relative', aspectRatio: '4 / 3', background: C.canvas, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {img ? <img src={img.startsWith('http') ? img : `${API_BASE_URL}${img}`} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                        : <span style={{ ...font, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, fontSize: 11.5, color: C.muted }}><ImagePlus size={24} color={C.muted} />{cascadeLabel('还没有照片', 'No photo yet')}</span>}
                      <span data-testid="draft-badge" style={{ ...font, ...chipStyle(k), position: 'absolute', top: 8, insetInlineStart: 8, borderRadius: 999, padding: '2px 8px', fontSize: 10.5, fontWeight: 800, maxWidth: 'calc(100% - 16px)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', boxShadow: '0 2px 6px rgba(0,0,0,0.12)' }}>{chipText(k)}</span>
                    </div>
                    <div style={{ ...font, padding: '10px', flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div style={{ fontSize: 13, fontWeight: 800, color: C.ink, lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{d.name}</div>
                      <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.45, minWidth: 0 }}>
                        {cat && <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cat}</div>}
                        <div>{d.oemNumber ? `OEM ${d.oemNumber}` : ''}{d.oemNumber && dateOf(d) ? ' · ' : ''}{dateOf(d)}</div>
                      </div>
                      {k === 'rejected' && (
                        <div data-testid="np-why" style={{ fontSize: 11.5, color: '#5B1A14', background: '#FDEEEC', borderRadius: 9, padding: '6px 8px', lineHeight: 1.4 }}>
                          <b style={{ display: 'block', fontSize: 10.5, letterSpacing: '.05em', textTransform: 'uppercase', color: '#A12A21' }}>{cascadeLabel('拒绝原因', 'Why')}</b>
                          {rejectionReasonsText(d.rejectionReasons, lang)}
                          {d.rejectionNote && <div style={{ fontSize: 12, marginTop: 3 }}>{d.rejectionNote}</div>}
                        </div>
                      )}
                      {k === 'asked' && <LeapAskedBox d={d} />}
                      {k !== 'rejected' && needs.length > 0 && (
                        <div data-testid="np-needs" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', fontSize: 11 }}>
                          <span style={{ color: C.muted, fontWeight: 700 }}>{cascadeLabel('缺少：', 'Still needs:')}</span>
                          {needs.map(draftMissingText).map((txt) => <span key={txt} style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 7, padding: '1px 8px', fontWeight: 700 }}>{txt}</span>)}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 6, padding: '8px 10px 10px', borderTop: `1px solid ${C.line}`, background: C.surfaceHigh }}>{/* patch-np-six: the price, then the button across the card */}
                      {Number(d.price) > 0 && <span data-testid="np-price" style={{ ...font, fontSize: 14, fontWeight: 900, color: C.ink, whiteSpace: 'nowrap' }}>{money(d)}</span>}
                      <button onClick={() => setEditingId(d.id)} style={{ ...font, width: '100%', padding: '7px 8px', borderRadius: 9, border: 'none', background: C.signal, color: C.onSignal, fontSize: 12, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {k === 'incomplete' ? cascadeLabel('完善', 'Complete') : cascadeLabel('修改并重新提交', 'Fix and resubmit')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

// Real "request a part we don't carry" fulfillment page (RFQ),
// visible only to the real "Leap Supplier" account -- confirmed with
// the person through a real, direct correction mid-session: this
// used to live in the admin portal with its own simplified pricing
// flow, but real staff now fulfil a request item through this exact
// same real, full product submission form every other supplier uses,
// with zero shortcuts (real CNY pricing, real weight/dimensions, a
// real OEM number, at least 3 real photos).
function PartRequestsPage({ onSessionExpired }) {
  const [selectedId, setSelectedId] = useState(null);
  return selectedId
    ? <PartRequestDetail requestId={selectedId} onBack={() => setSelectedId(null)} onSessionExpired={onSessionExpired} />
    : <PartRequestQueue onSelect={setSelectedId} onSessionExpired={onSessionExpired} />;
}

function PartRequestQueue({ onSelect, onSessionExpired }) {
  const { t, lang } = useLang();
  const font = useBodyFont();
  const [queue, setQueue] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    setLoadState("loading");
    fetchPartRequestQueue(getStoredToken())
      .then((q) => { setQueue(q); setLoadState("ready"); })
      .catch((e) => {
        if (e instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(e.message);
        setLoadState("error");
      });
  }, [onSessionExpired]);
  useAutoRefresh(() => fetchPartRequestQueue(getStoredToken()).then(setIfChanged(setQueue)), { enabled: loadState === "ready" });

  const statusStyle = {
    submitted: { bg: C.amberBg, text: C.amber },
    quoted: { bg: C.gaugeBg, text: C.gauge },
    ordered: { bg: C.torqueBg, text: C.torque },
  };

  return (
    <div style={{ padding: 24 }}>
      {errorMessage && <div style={{ ...font, fontSize: 12.5, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 16 }}>{errorMessage}</div>}
      <Card title={tx(lang, "求购请求", "Part Requests")}>
        <div style={{ padding: 16 }}>
          {loadState === "loading" && <div style={{ ...font, fontSize: 12.5, color: C.muted }}>{tx(lang, "加载中…", "Loading…")}</div>}
          {loadState === "ready" && queue.length === 0 && <div style={{ ...font, fontSize: 12.5, color: C.muted }}>{tx(lang, "暂无待处理请求。", "No open requests right now.")}</div>}
          {loadState === "ready" && queue.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {queue.map((r) => {
                const style = statusStyle[r.status] || { bg: C.canvas, text: C.muted };
                return (
                  <button
                    key={r.id}
                    onClick={() => onSelect(r.id)}
                    style={{ display: "flex", alignItems: "center", gap: 12, border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, background: "#fff", cursor: "pointer", textAlign: "start", width: "100%" }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ ...disp, fontSize: 15, fontWeight: 700, margin: 0, color: C.ink }}>{r.buyerName}</p>
                      <p style={{ ...font, fontSize: 12, color: C.muted, margin: 0 }}>{r.itemCount} {tx(lang, "件商品", tt`item${r.itemCount === 1 ? "" : "s"}`)}</p>
                    </div>
                    <span style={{ ...font, fontSize: 11, fontWeight: 700, color: style.text, background: style.bg, borderRadius: 20, padding: "3px 10px", textTransform: "capitalize" }}>{(withLangs({ zh: { submitted: "待报价", quoted: "已报价", ordered: "已下单" }, en: { submitted: "Submitted", quoted: "Quoted", ordered: "Ordered" } })[lang])[r.status] || r.status}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function PartRequestDetail({ requestId, onBack, onSessionExpired }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const [request, setRequest] = useState(null);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [fulfillingItem, setFulfillingItem] = useState(null); // the item currently being fulfilled via AddProductForm
  const [isSending, setIsSending] = useState(false);

  const load = () => {
    setLoadState("loading");
    fetchPartRequestDetail(getStoredToken(), requestId)
      .then((r) => { setRequest(r); setLoadState("ready"); })
      .catch((e) => {
        if (e instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(e.message);
        setLoadState("error");
      });
  };
  useEffect(load, [requestId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSendQuote = async () => {
    setIsSending(true);
    setErrorMessage(null);
    try {
      await sendPartRequestQuote(getStoredToken(), requestId);
      load();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSending(false);
    }
  };

  if (fulfillingItem && request) {
    const vehicleLabel = vehicleSummary({ brand: request.brand, model: request.model, generation: request.generation, year: request.year });
    return (
      <div style={{ padding: 24 }}>
        <AddProductForm
          prefill={{
            name: fulfillingItem.name,
            description: fulfillingItem.description,
            generationId: request.generationId,
            year: request.year,
            vehicleLabel,
            fulfillsRequestItemId: fulfillingItem.id,
          }}
          onCancel={() => setFulfillingItem(null)}
          onCreated={() => { setFulfillingItem(null); load(); }}
        />
      </div>
    );
  }

  if (loadState === "loading") return <div style={{ padding: 24 }}><div style={{ ...font, fontSize: 12.5, color: C.muted }}>{tx(lang, "加载中…", "Loading…")}</div></div>;
  if (loadState === "error" || !request) return <div style={{ padding: 24 }}><div style={{ ...font, fontSize: 12.5, color: C.red, background: C.redBg, borderRadius: 8, padding: 10 }}>{errorMessage || (tx(lang, "加载失败。", "Couldn't load this request."))}</div></div>;

  const readyCount = request.items.filter((i) => i.status !== "pending").length;

  return (
    <div style={{ padding: 24 }}>
      <button onClick={onBack} style={{ ...font, fontSize: 12.5, fontWeight: 600, color: C.muted, background: "none", border: "none", cursor: "pointer", padding: 0, marginBottom: 16, display: "flex", alignItems: "center", gap: 4 }}>
        <ChevronLeft size={14} /> {tx(lang, "返回列表", "Back to queue")}
      </button>
      {errorMessage && <div style={{ ...font, fontSize: 12.5, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 16 }}>{errorMessage}</div>}

      <Card title={`${request.brand || ""} ${request.model || ""} ${request.generation ? `(${request.generation})` : ""} · ${request.year}`}>
        <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
          {request.items.map((item) => (
            <div key={item.id} style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ ...disp, fontSize: 15, fontWeight: 700, margin: 0, color: C.ink }}>{item.name}</p>
                {item.description && <p style={{ ...font, fontSize: 12, color: C.muted, margin: "2px 0 0" }}>{item.description}</p>}
                <p style={{ ...font, fontSize: 11.5, color: C.muted, margin: "2px 0 0" }}>{tx(lang, "数量", "Qty")}: {item.quantity}</p>
              </div>
              {item.status === "pending" && request.status === "submitted" && (
                <button onClick={() => setFulfillingItem(item)} style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.onSignal, background: C.signal, border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer", whiteSpace: "nowrap" }}>
                  {tx(lang, "创建商品", "Create listing")}
                </button>
              )}
              {item.status === "priced" && <span style={{ ...font, fontSize: 11, fontWeight: 700, color: C.gauge, background: C.gaugeBg, borderRadius: 20, padding: "3px 10px" }}>{tx(lang, "已就绪", "Ready")}</span>}
              {item.status === "unavailable" && <span style={{ ...font, fontSize: 11, fontWeight: 700, color: C.red, background: C.redBg, borderRadius: 20, padding: "3px 10px" }}>{tx(lang, "无法提供", "Unavailable")}</span>}
            </div>
          ))}
        </div>
      </Card>

      {request.status === "submitted" && (
        <div style={{ marginTop: 16 }}>
          <p style={{ ...font, fontSize: 12.5, fontWeight: 600, color: readyCount > 0 ? C.gauge : C.amber, marginBottom: 10 }}>
            {readyCount} {tx(lang, "/", "of")} {request.items.length} {tx(lang, "件已处理", tt`item${request.items.length === 1 ? "" : "s"} addressed`)}
            {readyCount < request.items.length ? (tx(lang, "，其余将标记为无法提供", " -- the rest will be marked unavailable")) : ""}
          </p>
          <button
            disabled={isSending}
            onClick={handleSendQuote}
            style={{ ...font, padding: "10px 20px", borderRadius: 8, border: "none", background: isSending ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 700, cursor: isSending ? "default" : "pointer" }}
          >
            {isSending ? (tx(lang, "发送中…", "Sending…")) : (tx(lang, "发送报价给买家", "Send quote to buyer"))}
          </button>
        </div>
      )}
    </div>
  );
}

// Products: everything is a tab under the header: All (n), Low stock (n), Add product, Bulk upload, My Drafts, Export, Bulk edit.
function ProductsPage({ openProductId = null, addFor = null } = {}) {
  const [tab, setTab] = useState(addFor ? (addFor.how === "file" ? "fromFile" : "add") : "all");      // patch-opp-add-choice: One product -> Add single product, From a file -> Add from a file      // patch-supplier-gaps: opened from Opportunities: Add, with the brand and model chosen
  const [productQuery, setProductQuery] = useState("");      // patch-products-layout: the search box beside the tabs
  const [addDetailed, setAddDetailed] = useState(false);      // patch-pick-lists: the detailed Add form (versions, engine) instead of the one row
  useEffect(() => { if (tab !== "add") setAddDetailed(false); }, [tab]);
  const mode = ["add", "drafts", "fromFile", "photos"].includes(tab) ? tab : "list";      // patch-smart-import: + fromFile; patch-remove-bulk-tab: no "bulk"; patch-product-photos: + photos
  const [products, setProducts] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [editingProduct, setEditingProduct] = useState(null);
  const stockFilter = tab === "lowStock" ? "lowStock" : "all";
  const [isExporting, setIsExporting] = useState(false);      // the Excel export is being built (photos are fetched)
  // Real bulk price update (new) -- closes a real gap: there was no
  // way to adjust multiple real products' prices at once before this.
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [showBulkPriceModal, setShowBulkPriceModal] = useState(false);
  // patch-supplier-delete-products: Bulk edit > Delete, shown only when Leap allowed this supplier to delete (asked again each time Bulk edit opens)
  const [canDelete, setCanDelete] = useState(false);
  // patch-product-photos: how many photos are too small for Leap to improve (the "Photos to improve" tab shows the number)
  const [photoCount, setPhotoCount] = useState(0);
  const loadPhotoCount = () => fetchPhotosToImprove(getStoredToken()).then((d) => setPhotoCount((d.items || []).length)).catch(() => {});
  useEffect(() => { loadPhotoCount(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [showDelete, setShowDelete] = useState(false);
  useEffect(() => {
    if (tab !== "bulkEdit" && tab !== "all") return undefined;      // patch-products-tabs-merge: Bulk edit is part of All
    let live = true;
    fetchMySupplierProfile(getStoredToken()).then((p) => { if (live) setCanDelete(Boolean(p && p.canDeleteProducts)); }).catch(() => {});
    return () => { live = false; };
  }, [tab]);
  const [successMessage, setSuccessMessage] = useState(null);
  const { t, lang } = useLang();
  const { onSessionExpired } = useSupplier();
  // The category NAMES for the list (a product keeps the category id).
  const [categoryById, setCategoryById] = useState({});
  useEffect(() => { fetchCategories().then((list) => setCategoryById(Object.fromEntries((Array.isArray(list) ? list : []).map((c) => [c.id, c])))).catch(() => {}); }, []);
  // The classifications' Chinese names (a product keeps the English one): "category|part" -> Chinese.
  const [partZhByKey, setPartZhByKey] = useState({});
  useEffect(() => {
    const ids = Object.keys(categoryById);
    if (ids.length === 0) return undefined;
    let live = true;
    Promise.all(ids.map((id) => fetchPartsForCategory(id).then((list) => (Array.isArray(list) ? list : []).map((p) => [`${id}|${p.nameEn}`, p.nameZh])).catch(() => [])))
      .then((pairs) => { if (live) setPartZhByKey(Object.fromEntries(pairs.flat().filter(([, zh]) => zh))); });
    return () => { live = false; };
  }, [categoryById]);

  const load = () => {
    setLoadState("loading");
    fetchMyProducts(getStoredToken())
      .then((data) => { setProducts(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => fetchMyProducts(getStoredToken()).then(setIfChanged(setProducts)), { enabled: loadState === "ready" && mode === "list" && !editingProduct && !showBulkPriceModal });
  // patch-supplier-search-logo: opened from the search: that product's edit window
  useEffect(() => {
    if (!openProductId || loadState !== "ready") return;
    const found = products.find((p) => String(p.id) === String(openProductId));
    if (found) setEditingProduct(found);
  }, [openProductId, loadState]); // eslint-disable-line react-hooks/exhaustive-deps

  const lowStockProducts = products.filter((p) => p.stockQuantity < p.lowStockThreshold);
  const visibleProducts = stockFilter === "lowStock" ? lowStockProducts : products;
  const ready = loadState === "ready";
  // the tabs, left to right
  const sayTab = (zh, en, trS, arS) => (lang === "tr" ? trS : lang === "ar" ? arS : tx(lang, zh, en));      // patch-tab-names-brand-logos
  const productTabs = [
    { id: "all", label: ready ? `${t.products.filterAll} (${products.length})` : t.products.filterAll },
    // patch-tab-names-brand-logos: clearer tab names, in every language
    { id: "add", label: sayTab("添加单个商品", "Add single product", "Tek ürün ekle", "إضافة منتج واحد") },
    // patch-remove-bulk-tab: "Add bulk products" removed; "Add from a file" reads any file, Leap's old template too
    { id: "fromFile", label: sayTab("从文件添加", "Add from a file", "Dosyadan ekle", "من ملف") },      // patch-smart-import
    { id: "lowStock", label: ready ? t.products.filterLowStock(lowStockProducts.length) : t.products.filterLowStock("…") },      // patch-supplier-tabs-order: after the two Add tabs
    { id: "drafts", label: sayTab("未发布", "Not published", "Yayınlanmadı", "غير منشورة") },
    // patch-not-published-cards: the Export tab is hidden for now (the person may ask for it back; its code below stays)
    // patch-products-tabs-merge: "Bulk edit" is now part of "All" (tick products there); "Price & stock file" and "Photos to improve" are removed
  ];
  const header = <TopBar title={t.products.title} subtitle={ready ? t.products.subtitle(products.length) : "…"} tabs={{ label: t.products.title, tabs: productTabs, activeId: tab, onSelect: setTab, maxVisible: productTabs.length }}      // patch-remove-bulk-tab: every tab shown, no "More"
    tabsAside={null} />;      // patch-supplier-info-tips: no "Search by name or OEM number" box (the search at the top finds products)
  // Export: every field of the products chosen (all, or the low-stock ones): sheet 1 the products with their first photo, sheet 2 the cars they fit.
  const runExport = async (list) => {
    setIsExporting(true);
    try {
      const fitment = await fetchMyProductsFitmentForExport(getStoredToken());
      const ids = new Set(list.map((p) => p.id));
      await exportProductsWorkbook({
        products: list,
        fitment: fitment.filter((f) => ids.has(f.productId)),
        lang,
        categoryText: (p) => { const c = categoryById[p.category]; return c ? (lang === "zh" ? c.nameZh || c.nameEn : (lang === "ar" && c.nameAr) || (lang === "tr" && c.nameTr) || c.nameEn) : p.category || ""; },
        partText: (p) => (lang === "zh" && partZhByKey[`${p.category}|${p.part}`]) || p.part || "",
        statusText: (p) => t.statusProduct[p.rejected ? "rejected" : p.status] || p.status,
      });
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsExporting(false);
    }
  };

  if (mode === "add" && !addDetailed) return <div>{header}<div style={{ padding: 24 }}><OneRowAdd onCreated={load} onDetailed={() => setAddDetailed(true)} prefill={addFor ? { brandId: addFor.brandId, modelId: addFor.modelId, categoryId: addFor.categoryId || undefined, years: addFor.years || "" } : null} /></div></div>;      // patch-opp-add-choice: from Opportunities too (the car already chosen)      // patch-pick-lists
  if (mode === "add") return <div>{header}<div style={{ padding: 24 }}><AddProductForm onCancel={() => setTab("all")} onCreated={() => { load(); }} staysOpenAfterSave prefill={addFor ? { brandId: addFor.brandId, modelId: addFor.modelId, categoryId: addFor.categoryId || undefined } : undefined} /></div></div>;
  if (tab === "priceStock") return <div>{header}<div style={{ padding: 24 }}><PriceStockPanel products={products} onDone={load} /></div></div>;      // patch-supplier-bulk-cars
  if (mode === "fromFile") return <div>{header}<div style={{ padding: 24 }}><SmartImport onSaved={load} forCar={addFor && addFor.how === "file" && addFor.carText ? { text: addFor.carText, years: addFor.years || "", label: [addFor.carText, addFor.years].filter(Boolean).join(" · ") } : null} /></div></div>;      // patch-opp-add-choice      // patch-smart-import
  if (mode === "photos") return <div>{header}<div style={{ padding: 24 }}><PhotosToImprove onChanged={() => { loadPhotoCount(); load(); }} onSessionExpired={onSessionExpired} /></div></div>;      // patch-product-photos
  if (mode === "drafts") return <div>{header}<div style={{ padding: 24 }}><DraftsPanel onCancel={() => { setTab("all"); load(); }} /></div></div>;
  if (tab === "export") {
    const font = { fontFamily: tx(lang, "'Noto Sans SC', sans-serif", "'Inter', sans-serif") };
    const say4 = (zh, en, trS, arS) => (lang === "tr" ? trS : lang === "ar" ? arS : tx(lang, zh, en));      // patch-products-select-tabs
    const pickedList = products.filter((p) => selectedIds.has(p.id));
    const exportButton = (list, label, testId, main = false) => (      // patch-filters-first: main = the gold button
      <button data-testid={testId} disabled={!ready || list.length === 0 || isExporting} onClick={() => runExport(list)} style={{ ...toolbarButtonStyle(!ready || list.length === 0 || isExporting, font), ...(main && !isExporting ? { background: C.signal, borderColor: C.signal, color: C.onSignal } : {}) }}>
        <Download size={13} /> {isExporting ? (tx(lang, "导出中…", "Exporting…")) : label}
      </button>
    );
    return (
      <div>
        {header}
        <div style={{ padding: 24 }}>
          {/* patch-filters-first: the filters first, then this Export box (buttons beside the title), then the products to tick */}
          {(() => {
            const exportBox = (
              <Card>
                <div style={{ padding: "16px 20px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
                    <div style={{ flex: "1 1 320px" }}>
                      <div style={{ ...font, fontSize: 15, fontWeight: 700, color: C.ink }}>{tx(lang, "导出商品（Excel）", "Export products (Excel)")}</div>
                      <div style={{ ...font, fontSize: 12.5, color: C.muted, marginTop: 4 }}>{tx(lang, "包含每个字段：第 1 张表是商品及其首张照片，第 2 张表是适配车型。", "Every field: sheet 1 the products with their first photo, sheet 2 the cars they fit.")}</div>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      {pickedList.length > 0 ? exportButton(pickedList, say4(`导出所选商品 (${pickedList.length})`, `Export selected (${pickedList.length})`, `Seçilenleri dışa aktar (${pickedList.length})`, `تصدير المحدد (${pickedList.length})`), "products-export-selected", true)
                        : <span data-testid="products-export-hint" style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.muted, padding: "0 4px" }}>{say4("在下方勾选要导出的商品", "Tick products below to export them", "Dışa aktarmak için aşağıdan ürün seçin", "حدّد المنتجات أدناه لتصديرها")}</span>}
                      {exportButton(products, tx(lang, tt`导出全部商品 (${products.length})`, tt`Export all products (${products.length})`), "products-export")}
                      {exportButton(lowStockProducts, tx(lang, tt`导出库存预警商品 (${lowStockProducts.length})`, tt`Export low-stock products (${lowStockProducts.length})`), "products-export-low")}
                    </div>
                  </div>
                  {errorMessage && <div role="alert" style={{ ...font, fontSize: 12, color: C.red, marginTop: 12 }}>{errorMessage}</div>}
                </div>
              </Card>
            );
            return loadState === "ready" ? (
              <ProductBrowser query={productQuery} onQueryChange={setProductQuery} products={products} lang={lang} categoryById={categoryById} partZhByKey={partZhByKey}
                selectedIds={selectedIds} setSelectedIds={setSelectedIds} apiBase={API_BASE_URL} selectable belowFilters={exportBox}      /* patch-products-tidy: Export cards only tick (no Edit) */
                reasonsText={(p) => rejectionReasonsText(p.rejectionReasons, lang)} />
            ) : exportBox;
          })()}
        </div>
        {editingProduct && <EditProductModal product={editingProduct} onClose={() => setEditingProduct(null)} onSaved={() => { setEditingProduct(null); load(); }} />}
      </div>
    );
  }

  return (
    <div>
      {header}
      {/* patch-bulk-edit-in-filters: Bulk edit's "Change prices" is now inside the filter box below (bulkAction) */}
      {/* patch-filters-first: a message shows under the filter box (belowFilters); only while the products load does it show here */}
      {successMessage && loadState !== "ready" && (
        <div style={{ margin: "14px 24px 0", padding: "10px 14px", borderRadius: 8, background: C.gaugeBg, color: C.gauge, fontSize: 12.5, fontWeight: 700 }}>
          {successMessage}
        </div>
      )}
      <div style={{ padding: 24 }}>
        {loadState === "loading" && <Card><div style={{ padding: 32, textAlign: "center", fontSize: 13, color: C.muted }}>{tx(lang, "加载中…", "Loading…")}</div></Card>}
        {loadState === "error" && <Card><div style={{ padding: 32, textAlign: "center", fontSize: 13, color: C.red }}>{errorMessage}</div></Card>}
        {loadState === "ready" && (
          /* patch-supplier-product-cards: the products as cards, with filters (the list was a table) */
          <ProductBrowser query={productQuery} onQueryChange={setProductQuery} products={visibleProducts} lang={lang} categoryById={categoryById} partZhByKey={partZhByKey}
            selectedIds={selectedIds} setSelectedIds={setSelectedIds} onEdit={setEditingProduct} apiBase={API_BASE_URL}
            reasonsText={(p) => rejectionReasonsText(p.rejectionReasons, lang)}
            selectable={tab === "bulkEdit" || tab === "all" || tab === "lowStock"}      /* patch-products-tidy: Low stock has the same bulk edit */      /* patch-products-tabs-merge: All ticks cards and has Bulk edit's buttons (Export ticks its own) */
            belowFilters={successMessage ? <div data-testid="products-success" style={{ padding: "10px 14px", borderRadius: 8, background: C.gaugeBg, color: C.gauge, fontSize: 12.5, fontWeight: 700 }}>{successMessage}</div> : null}      /* patch-filters-first */
            bulkAction={tab === "bulkEdit" || tab === "all" || tab === "lowStock" ? (
              <span data-testid="products-bulk-edit" style={{ display: "inline-flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "5px 5px 5px 14px", borderRadius: 12, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, fontFamily: tx(lang, "'Noto Sans SC', sans-serif", "'Inter', sans-serif") }}>
                <span style={{ fontSize: 12.5, fontWeight: selectedIds.size === 0 ? 600 : 700, color: selectedIds.size === 0 ? C.onNavyMuted : "#fff" }}>{selectedIds.size === 0 ? (canDelete ? tx(lang, "请先勾选要调整价格或删除的商品", "Tick the products to change their prices or delete them") : tx(lang, "请先勾选要调整价格的商品", "Tick the products whose prices you want to change")) : t.products.bulkPriceSelected(selectedIds.size)}</span>      {/* patch-supplier-delete-products: + or delete */}
                <button type="button" disabled={selectedIds.size === 0} onClick={() => setShowBulkPriceModal(true)}
                  style={{ fontFamily: "inherit", display: "inline-flex", alignItems: "center", gap: 6, border: "none", borderRadius: 8, padding: "8px 14px", fontSize: 12.5, fontWeight: 800, cursor: selectedIds.size === 0 ? "default" : "pointer", background: selectedIds.size === 0 ? "rgba(255,255,255,0.12)" : C.signal, color: selectedIds.size === 0 ? C.onNavyMuted : C.onSignal }}>
                  <Settings size={13} /> {tx(lang, "调整价格", "Change prices")}
                </button>
                {canDelete ? (      /* patch-supplier-delete-products */
                  <button type="button" data-testid="bulk-delete" disabled={selectedIds.size === 0} onClick={() => setShowDelete(true)}
                    style={{ fontFamily: "inherit", display: "inline-flex", alignItems: "center", gap: 6, border: "none", borderRadius: 8, padding: "8px 14px", fontSize: 12.5, fontWeight: 800, cursor: selectedIds.size === 0 ? "default" : "pointer", background: selectedIds.size === 0 ? "rgba(255,255,255,0.12)" : C.red, color: selectedIds.size === 0 ? C.onNavyMuted : "#fff" }}>
                    <Trash2 size={13} /> {tx(lang, "删除", "Delete")}{selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
                  </button>
                ) : (
                  <span data-testid="bulk-delete-locked" title={tx(lang, "Leap 尚未允许您的店铺删除商品", "Leap has not allowed deleting for your shop")} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: C.onNavyMuted, padding: "0 8px" }}>
                    🔒 {tx(lang, "删除：请联系 Leap 开通", "Delete: ask Leap to allow it")}
                  </span>
                )}
              </span>
            ) : null} />
        )}
      </div>
      {editingProduct && (
        <EditProductModal
          product={editingProduct}
          onClose={() => setEditingProduct(null)}
          onSaved={() => { setEditingProduct(null); load(); }}
        />
      )}
      {showDelete && (      /* patch-supplier-delete-products */
        <DeleteProductsDialog
          productIds={[...selectedIds]}
          onClose={() => setShowDelete(false)}
          onSessionExpired={onSessionExpired}
          onDeleted={(r) => {
            setShowDelete(false);
            setSelectedIds(new Set((r.kept || []).map((x) => x.id)));
            const n = (r.deleted || []).length, k = (r.kept || []).length;
            setSuccessMessage(tx(lang, `已删除 ${n} 个商品。` + (k ? `${k} 个保留：有买家在等待。` : ""), `${n} deleted.` + (k ? ` ${k} kept: a buyer is waiting for it.` : "")));
            setTimeout(() => setSuccessMessage(null), 6000);
            load();
          }}
        />
      )}
      {showBulkPriceModal && (
        <BulkPriceModal
          selectedCount={selectedIds.size}
          onClose={() => setShowBulkPriceModal(false)}
          onApplied={(count) => {
            setShowBulkPriceModal(false);
            setSelectedIds(new Set());
            setSuccessMessage(t.products.bulkPriceSuccess(count));
            setTimeout(() => setSuccessMessage(null), 4000);
            load();
          }}
          productIds={[...selectedIds]}
          products={products.filter((p) => selectedIds.has(p.id))}      // patch-bulk-edit-quick: for the before → after list
          onSessionExpired={onSessionExpired}
        />
      )}
    </div>
  );
}

// Real product edit -- confirmed scope: price, stock, and the real
// supplier-configurable low-stock alert threshold (migration 037).
// updateProduct() itself already existed in this app's own API client
// but was never actually called anywhere -- there was genuinely no
// way to edit a real existing product's price or stock at all before
// this, only at creation time.
function EditProductModal({ product, onClose, onSaved }) {
  const { lang } = useLang();
  const { onSessionExpired } = useSupplier();
  const L = (zh, en) => tx(lang, zh, en);
  const [price, setPrice] = useState(String(product.price));
  const [stockQuantity, setStockQuantity] = useState(String(product.stockQuantity));
  const [lowStockThreshold, setLowStockThreshold] = useState(String(product.lowStockThreshold ?? 5));
  // The category and the classification (the part) change together: the classification list is the chosen category's parts.
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState(product.category || "");
  const [parts, setParts] = useState([]);
  const [part, setPart] = useState(product.part || "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => { fetchCategories().then(setCategories).catch(() => {}); }, []);
  useEffect(() => {
    if (!category) { setParts([]); return undefined; }
    let live = true;
    fetchPartsForCategory(category).then((list) => { if (live) setParts(Array.isArray(list) ? list : []); }).catch(() => { if (live) setParts([]); });
    return () => { live = false; };
  }, [category]);

  const [sentToLeap, setSentToLeap] = useState(false);      // patch-moderation-everything
  const handleSave = async () => {
    const priceNum = parseFloat(price);
    const stockNum = parseInt(stockQuantity, 10);
    const thresholdNum = parseInt(lowStockThreshold, 10);
    if (!Number.isFinite(priceNum) || priceNum <= 0) { setError(L("请输入有效价格", "Enter a valid price.")); return; }
    if (!Number.isInteger(stockNum) || stockNum < 0 || (stockNum > 100 && stockNum !== product.stockQuantity)) { setError(lang === "tr" ? "Stok miktarı: 0 ile 100 arası (0 = stokta yok)." : lang === "ar" ? "كمية المخزون: من 0 إلى 100 (0 = غير متوفر)." : L("库存数量：0 到 100（0 = 缺货）。", "Stock quantity: 0 to 100 (0 = out of stock).")); return; }      // patch-stock-video-progress
    if (!Number.isInteger(thresholdNum) || thresholdNum < 0) { setError(L("请输入有效的库存预警阈值", "Enter a valid low-stock threshold.")); return; }
    const classificationChanged = category !== (product.category || "") || part !== (product.part || "");
    if (classificationChanged && (!category || !part)) { setError(L("请选择分类和部件类型", "Choose the category and the classification.")); return; }
    setIsSaving(true);
    setError(null);
    try {
      const saved = await updateProduct(getStoredToken(), product.id, { price: priceNum, stockQuantity: stockNum, lowStockThreshold: thresholdNum, ...(classificationChanged ? { category, part } : {}) });
      if (saved && saved.pendingChange && saved.pendingChange.status === "waiting") { setSentToLeap(true); return; }      // patch-moderation-everything: say so before closing
      onSaved();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const label = { fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 };
  const input = { width: "100%", padding: "8px 11px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 13, marginBottom: 12, boxSizing: "border-box", background: "#fff" };
  const catLabel = (c) => (lang === "zh" ? c.nameZh || c.nameEn : (lang === "ar" && c.nameAr) || (lang === "tr" && c.nameTr) || c.nameEn);
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(7,32,47,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 }}>
      <div role="dialog" aria-label={L("编辑商品", "Edit product")} style={{ background: "#fff", borderRadius: 12, padding: 24, width: 440, maxWidth: "92vw" }}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>{lang === "zh" ? product.nameZh || product.name : product.name}</div>
        <div style={{ fontSize: 12, color: C.muted, marginBottom: 16 }}>{L("编辑价格、分类、部件类型、库存与库存预警阈值", "Edit price, category, classification, stock and low-stock threshold")}</div>
        {/* patch-moderation-everything: a live product's new price or category waits for Leap; stock changes at once */}
        {product.status === "active" && !sentToLeap && <div data-testid="edit-leap-note" style={{ fontSize: 12, color: "#8A5A00", background: "#FFF4D6", borderRadius: 8, padding: "6px 9px", marginBottom: 12 }}>{L("上架中的商品：新价格、分类和部件类型需 Leap 批准后生效，买家在此之前看到原来的。库存立即更新。", "Live product: a new price, category or part goes live once Leap approves it; buyers see the current one until then. Stock changes at once.")}</div>}
        {product.pendingChange && product.pendingChange.status === "waiting" && !sentToLeap && <div style={{ fontSize: 12, color: C.muted, marginBottom: 12 }}>⏳ {pendingChangeText(product.pendingChange, lang === "zh" ? "zh" : "en", moneySymbol())}</div>}
        {sentToLeap && (
          <div data-testid="edit-sent-to-leap" role="status" style={{ fontSize: 13, color: "#0E5C40", background: "#DDF3E8", borderRadius: 8, padding: "10px 12px", marginBottom: 12 }}>
            {L("已保存。新价格/分类已交给 Leap 批准；库存已更新。", "Saved. The new price / category was sent to Leap for approval; the stock is updated.")}
            <div style={{ marginTop: 8 }}><button type="button" onClick={onSaved} style={{ padding: "6px 14px", borderRadius: 8, border: "none", background: C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>{L("好的", "OK")}</button></div>
          </div>
        )}

        <label style={label} htmlFor="edit-price">{L("价格 (¥ 人民币)", "Price (¥ RMB)")}</label>
        <input id="edit-price" type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} style={input} />

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <label style={label} htmlFor="edit-category">{L("分类", "Category")}</label>
            <select id="edit-category" value={category} onChange={(e) => { setCategory(e.target.value); setPart(""); }} style={input}>
              {!categories.some((c) => c.id === category) && <option value={category}>{category || L("请选择…", "Choose…")}</option>}
              {categories.map((c) => <option key={c.id} value={c.id}>{catLabel(c)}</option>)}
            </select>
          </div>
          <div>
            <label style={label} htmlFor="edit-part">{L("部件类型", "Classification")}</label>
            <select id="edit-part" value={part} onChange={(e) => setPart(e.target.value)} style={input} disabled={!category}>
              <option value="">{L("请选择…", "Choose…")}</option>
              {part && !parts.some((p) => p.nameEn === part) && <option value={part}>{part}</option>}
              {parts.map((p) => <option key={p.nameEn} value={p.nameEn}>{lang === "zh" ? p.nameZh || p.nameEn : (lang === "ar" && p.nameAr) || (lang === "tr" && p.nameTr) || p.nameEn}</option>)}
            </select>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <label style={label} htmlFor="edit-stock">{L("库存数量", "Stock quantity")}</label>
            <input id="edit-stock" type="number" step="1" min="0" max="100" value={stockQuantity} onChange={(e) => setStockQuantity(e.target.value)} style={input} />
          </div>
          <div>
            <label style={label} htmlFor="edit-threshold">{L("库存预警阈值", "Low-stock threshold")}</label>
            <input id="edit-threshold" type="number" step="1" min="0" value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} style={input} />
          </div>
        </div>
        <div style={{ fontSize: 11, color: C.muted, marginTop: -6, marginBottom: 12 }}>{L("库存降至此数量或以下时，您将收到通知。", "You'll be notified once when stock falls to the threshold or below.")}</div>

        {error && <div role="alert" style={{ fontSize: 12, color: C.red, marginBottom: 12 }}>{error}</div>}

        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button onClick={onClose} disabled={isSaving} style={{ flex: 1, padding: "9px 0", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{L("取消", "Cancel")}</button>
          <button onClick={handleSave} disabled={isSaving} style={{ flex: 1, padding: "9px 0", borderRadius: 8, border: "none", background: C.signal, color: C.onSignal, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>{isSaving ? "…" : L("保存", "Save")}</button>
        </div>
      </div>
    </div>
  );
}
// patch-bulk-edit-quick: Bulk edit with one-tap buttons (+5%, +10%, −5%, −10%, another %, set a price; stock 100, out of stock, another
// number; low-stock alert) and, under them, every selected product's price and stock before → after, so nothing is a surprise.
// patch-bulk-edit-premium: the premium look (a navy title band with a gold line, each change in its own card that lights up when used,
// before → after as coloured tags, a summary beside Apply) and the window grows with what is changed (560 / 620 / 760 / 900 px, never
// wider than the screen) so every column fits on one line.
function BulkPriceModal({ selectedCount, productIds, products = [], onClose, onApplied, onSessionExpired }) {
  const { t, lang } = useLang();
  const L = (zh, en) => tx(lang, zh, en);
  const [price, setPrice] = useState("none");      // none | 5 | 10 | -5 | -10 | pct | set
  const [priceValue, setPriceValue] = useState("");
  const [stock, setStock] = useState("none");      // none | 100 | 0 | other
  const [stockValue, setStockValue] = useState("");
  const [alertAt, setAlertAt] = useState("none");      // none | 5 | 10 | other
  const [alertValue, setAlertValue] = useState("");
  const [isApplying, setIsApplying] = useState(false);
  const [error, setError] = useState(null);

  // what each choice means (null: no change, NaN: not finished)
  const priceChange = price === "none" ? null
    : price === "set" ? (parseFloat(priceValue) > 0 ? { type: "set", value: parseFloat(priceValue) } : NaN)
    : price === "pct" ? (Number.isFinite(parseFloat(priceValue)) && parseFloat(priceValue) !== 0 ? { type: "percent", value: parseFloat(priceValue) } : NaN)
    : { type: "percent", value: Number(price) };
  const stockNum = stock === "none" ? null : stock === "other" ? (/^\d+$/.test(stockValue) && Number(stockValue) <= 100 ? Number(stockValue) : NaN) : Number(stock);
  const alertNum = alertAt === "none" ? null : alertAt === "other" ? (/^\d+$/.test(alertValue) ? Number(alertValue) : NaN) : Number(alertAt);
  const unfinished = Number.isNaN(priceChange) || Number.isNaN(stockNum) || Number.isNaN(alertNum);
  const nothing = priceChange === null && stockNum === null && alertNum === null;
  const newPrice = (p) => {
    if (!priceChange || Number.isNaN(priceChange)) return p;
    const v = priceChange.type === "set" ? priceChange.value : p * (1 + priceChange.value / 100);
    return Math.max(0.01, Math.round(v * 100) / 100);
  };

  const handleApply = async () => {
    if (unfinished || nothing) return;
    setIsApplying(true);
    setError(null);
    try {
      const updated = await bulkUpdateProducts(getStoredToken(), {
        productIds,
        ...(priceChange ? { priceAdjustment: priceChange } : {}),
        ...(stockNum !== null ? { stockQuantity: stockNum } : {}),
        ...(alertNum !== null ? { lowStockThreshold: alertNum } : {}),
      });
      onApplied(updated.length);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setIsApplying(false);
    }
  };

  // the look
  const NAVY = "#0B3146", NAVY2 = "#173F57", DEEP = "#07202F", GREEN = "#13714B", RED = "#B3261E", SOFT = "#F5F7F9", LINE = "#E6EAEE";
  const changes = (priceChange !== null ? 1 : 0) + (stockNum !== null ? 1 : 0) + (alertNum !== null ? 1 : 0);
  const width = [560, 620, 760, 900][changes];
  const chip = (on, tone, quiet) => ({
    padding: "8px 14px", borderRadius: 999, fontSize: 13, fontWeight: quiet ? 700 : 800, cursor: "pointer", transition: "all .15s",
    border: `1px solid ${on && !quiet ? "transparent" : LINE}`,
    background: on ? (quiet ? SOFT : `linear-gradient(135deg, ${NAVY}, ${NAVY2})`) : "#fff",
    color: on ? (quiet ? C.ink : "#fff") : quiet ? C.muted : tone === "up" ? GREEN : tone === "down" ? RED : C.ink,
    boxShadow: on && !quiet ? "0 6px 14px -8px rgba(11,49,70,0.8)" : "0 1px 0 rgba(16,24,40,0.04)",
  });
  const card = (key, icon, title, picked, chosenText, choices, value, set, extra) => (
    <div data-testid={`bulk-card-${key}`} style={{ border: `1px solid ${picked ? "#CFDBE4" : LINE}`, borderRadius: 16, padding: "14px 14px 12px", marginBottom: 12, background: "linear-gradient(180deg, #fff, #FBFCFD)", boxShadow: picked ? "0 8px 22px -16px rgba(11,49,70,0.5)" : "none", transition: "all .2s" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: 9, display: "grid", placeItems: "center", fontSize: 15, fontWeight: 800, background: picked ? `linear-gradient(135deg, ${NAVY}, ${NAVY2})` : SOFT, color: picked ? "#F9C440" : C.muted }}>{icon}</span>
        <b style={{ fontSize: 14 }}>{title}</b>
        <small style={{ marginInlineStart: "auto", fontSize: 12, fontWeight: 700, color: picked ? GREEN : C.muted }}>{picked ? `✓ ${chosenText}` : L("不修改", "no change")}</small>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
        {choices.map(([v, text, tone]) => (
          <button key={v} type="button" data-testid={`bulk-${key}-${v}`} aria-pressed={value === v} onClick={() => set(v)} style={chip(value === v, tone, v === "none")}>{text}</button>
        ))}
      </div>
      {extra}
    </div>
  );
  const box = { width: 140, height: 40, borderRadius: 11, border: `1px solid ${LINE}`, padding: "0 12px", fontSize: 15, fontWeight: 700, marginTop: 10, boxSizing: "border-box", outline: "none" };
  const hint = { fontSize: 12.5, color: C.muted, marginTop: 10 };
  const shown = products.slice(0, 8);
  const fmt = (n) => `¥${Number(n).toFixed(2)}`;
  const change = (o, n, f = (x) => x) => (o === n
    ? <b>{f(o)}</b>
    : <span><span style={{ color: "#9AA4AE", textDecoration: "line-through", fontWeight: 600 }}>{f(o)}</span><span style={{ color: "#B6BFC7", margin: "0 5px" }}>→</span>
      <span style={{ display: "inline-block", borderRadius: 8, padding: "2px 8px", fontWeight: 800, color: n > o ? GREEN : RED, background: n > o ? "#E9F6EE" : "#FBECEB" }}>{f(n)}</span></span>);
  const priceText = price === "set" ? (priceChange && !Number.isNaN(priceChange) ? `¥${priceChange.value}` : L("统一价格", "set a price")) : price === "pct" ? (priceChange && !Number.isNaN(priceChange) ? `${priceChange.value > 0 ? "+" : ""}${priceChange.value}%` : "…") : `${Number(price) > 0 ? "+" : "−"}${Math.abs(Number(price))}%`;
  const stockText = Number.isNaN(stockNum) ? "…" : stockNum === 0 ? L("缺货", "out of stock") : L(`设为 ${stockNum}`, `set to ${stockNum}`);
  const alertText = Number.isNaN(alertNum) ? "…" : L(`预警 ${alertNum}`, `alert at ${alertNum}`);
  const summary = [priceChange !== null && `${L("价格", "price")} ${priceText}`, stockNum !== null && `${L("库存", "stock")} ${stockText}`, alertNum !== null && alertText].filter(Boolean);
  const off = isApplying || nothing || unfinished;
  const th = { textAlign: "start", padding: "9px 14px", color: C.muted, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", borderBottom: `1px solid ${LINE}`, whiteSpace: "nowrap", fontWeight: 800 };
  const td = { padding: "10px 14px", whiteSpace: "nowrap" };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(7,32,47,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 12, boxSizing: "border-box" }}>
      <div role="dialog" aria-label={L("批量编辑", "Bulk edit")} data-testid="bulk-dialog" style={{ background: "#fff", borderRadius: 22, width, maxWidth: "94vw", maxHeight: "92vh", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 40px 80px -30px rgba(0,0,0,0.65)", transition: "width .3s cubic-bezier(.2,.8,.2,1)" }}>
        <div style={{ position: "relative", background: `linear-gradient(125deg, ${DEEP}, ${NAVY} 55%, ${NAVY2})`, color: "#fff", padding: "18px 24px 16px", flex: "none" }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.16em", color: "#F9C440", textTransform: "uppercase" }}>{L("LEAP 供应商 · 批量修改", "LEAP supplier · Bulk edit")}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 4, paddingInlineEnd: 40 }}>
            <b style={{ fontSize: 22, letterSpacing: "-0.02em" }}>{L("批量编辑", "Bulk edit")}</b>
            <span style={{ marginInlineStart: "auto", background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.18)", borderRadius: 999, padding: "5px 12px", fontSize: 12.5, fontWeight: 800 }}>{t.products.bulkPriceSelected(selectedCount)}</span>
          </div>
          <button type="button" aria-label={L("关闭", "Close")} onClick={onClose} disabled={isApplying} style={{ position: "absolute", top: 14, insetInlineEnd: 14, width: 32, height: 32, borderRadius: 10, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.06)", color: "#fff", fontSize: 15, cursor: "pointer" }}>✕</button>
          <span aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 3, background: "linear-gradient(90deg, #F5B316, #F9C440 60%, transparent)" }} />
        </div>

        <div style={{ padding: "18px 24px 6px", overflowY: "auto", flex: "1 1 auto" }}>
          {card("price", "¥", L("价格", "Price"), priceChange !== null, priceText,
            [["5", "+5%", "up"], ["10", "+10%", "up"], ["-5", "−5%", "down"], ["-10", "−10%", "down"], ["pct", L("其他 %…", "Other %…")], ["set", L("统一价格…", "Set a price…")], ["none", L("不修改", "No change")]],
            price, (v) => { setPrice(v); setPriceValue(""); },
            (price === "pct" || price === "set") && (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <input autoFocus type="number" step="0.01" data-testid="bulk-price-value" aria-label={price === "set" ? L("新价格 (¥)", "New price (¥)") : L("百分比 (%)", "Percentage (%)")} placeholder={price === "set" ? "¥" : L("例如 15 或 -8", "e.g. 15 or -8")} value={priceValue} onChange={(e) => setPriceValue(e.target.value)} style={box} />
                <span style={hint}>{price === "set" ? L("所有选中的商品都设为此价格", "every selected product gets this price") : L("正数 = 涨价，负数 = 降价", "more than 0 raises, less than 0 lowers")}</span>
              </div>
            ))}
          {card("stock", "▦", L("库存", "Stock"), stockNum !== null, stockText,
            [["100", L("设为 100", "Set to 100"), "up"], ["0", L("缺货", "Out of stock"), "down"], ["other", L("其他数量…", "Other number…")], ["none", L("不修改", "No change")]],
            stock, (v) => { setStock(v); setStockValue(""); },
            stock === "other" && (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <input autoFocus type="number" min="0" max="100" step="1" data-testid="bulk-stock-value" aria-label={L("新的库存数量", "New stock quantity")} placeholder="0–100" value={stockValue} onChange={(e) => setStockValue(e.target.value)} style={box} />
                <span style={hint}>{L("0 到 100", "0 to 100")}</span>
              </div>
            ))}
          {card("alert", "⚑", L("库存预警", "Low-stock alert"), alertNum !== null, alertText,
            [["5", "5"], ["10", "10"], ["other", L("其他…", "Other…")], ["none", L("不修改", "No change")]],
            alertAt, (v) => { setAlertAt(v); setAlertValue(""); },
            alertAt === "other" && <input autoFocus type="number" min="0" step="1" data-testid="bulk-alert-value" aria-label={L("新的库存预警阈值", "New low-stock threshold")} value={alertValue} onChange={(e) => setAlertValue(e.target.value)} style={box} />)}

          {shown.length > 0 && !nothing && (
            <div data-testid="bulk-preview" style={{ border: `1px solid ${LINE}`, borderRadius: 16, overflow: "hidden", marginBottom: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 14px", background: SOFT, fontSize: 11.5, fontWeight: 800, color: C.muted, letterSpacing: "0.06em", textTransform: "uppercase" }}>
                <span>{L("修改前 → 修改后", "Before → after")}</span>
                <span>{products.length > shown.length ? L(`前 ${shown.length} 个，共 ${products.length} 个`, `first ${shown.length} of ${products.length}`) : ""}</span>
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                <thead><tr>
                  <th style={th}>{L("商品", "Product")}</th>
                  {priceChange !== null && <th style={th}>{L("价格", "Price")}</th>}
                  {stockNum !== null && <th style={th}>{L("库存", "Stock")}</th>}
                  {alertNum !== null && <th style={th}>{L("库存预警", "Low-stock alert")}</th>}
                </tr></thead>
                <tbody>
                  {shown.map((p, i) => {
                    const img = p.images && p.images[0];
                    return (
                      <tr key={p.id} style={{ borderTop: i ? "1px solid #F0F2F4" : "none" }}>
                        <td style={{ padding: "10px 14px", fontWeight: 700, minWidth: 170 }}>
                          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <span style={{ width: 30, height: 30, flex: "none", borderRadius: 8, overflow: "hidden", background: SOFT, display: "grid", placeItems: "center" }}>
                              {img ? <img src={img.startsWith("http") ? img : `${API_BASE_URL}${img}`} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                            </span>
                            <span style={{ overflowWrap: "anywhere" }}>{lang === "zh" ? p.nameZh || p.name : p.name}</span>
                          </span>
                        </td>
                        {priceChange !== null && <td style={td}>{Number.isNaN(priceChange) ? fmt(p.price) : change(Number(p.price), newPrice(Number(p.price)), fmt)}</td>}
                        {stockNum !== null && <td style={td}>{Number.isNaN(stockNum) ? (p.stockQuantity ?? 0) : change(Number(p.stockQuantity ?? 0), stockNum)}</td>}
                        {alertNum !== null && <td style={td}>{Number.isNaN(alertNum) ? (p.lowStockThreshold ?? "—") : change(Number(p.lowStockThreshold ?? 0), alertNum)}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {products.length > shown.length && <div style={{ padding: "9px 14px", fontSize: 12.5, color: C.muted, borderTop: `1px solid ${LINE}` }}>{L(`还有 ${products.length - shown.length} 个商品，修改方式相同`, `and ${products.length - shown.length} more products, changed the same way`)}</div>}
            </div>
          )}
          {error && <div role="alert" style={{ fontSize: 12.5, color: C.red, margin: "8px 0" }}>{error}</div>}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 24px 18px", borderTop: `1px solid ${LINE}`, background: "linear-gradient(180deg, #fff, #FAFBFC)", flex: "none", flexWrap: "wrap" }}>
          <div data-testid="bulk-summary" style={{ flex: "1 1 200px", fontSize: 12.5, color: C.muted, lineHeight: 1.4 }}>
            {summary.length ? <>{L(`${selectedCount} 个商品：`, `${selectedCount} products: `)}<b style={{ color: C.ink }}>{summary.join(" · ")}</b></> : L("选择要修改的内容", "Pick what to change")}
          </div>
          <button type="button" onClick={onClose} disabled={isApplying} style={{ height: 46, borderRadius: 13, padding: "0 22px", border: `1px solid ${LINE}`, background: "#fff", fontSize: 14, fontWeight: 800, cursor: "pointer" }}>{t.products.bulkPriceCancel}</button>
          <button type="button" data-testid="bulk-apply" onClick={handleApply} disabled={off} style={{ height: 46, borderRadius: 13, padding: "0 22px", border: "none", fontSize: 14, fontWeight: 800, cursor: off ? "default" : "pointer", color: off ? "#9AA4AE" : C.ink, background: off ? "#ECEFF2" : "linear-gradient(135deg, #F9C440, #F5B316)", boxShadow: off ? "none" : "0 10px 20px -10px rgba(245,179,22,0.9)" }}>
            {isApplying ? t.products.bulkPriceApplying : L(`应用到 ${selectedCount} 个`, `Apply to ${selectedCount}`)}
          </button>
        </div>
      </div>
    </div>
  );
}

const ORDER_STAGES = ["pending", "preparing", "shipped"]; // the supplier's own leg, in order

function OrderDetailPanel({ order, onBack, onUpdated }) {
  const [tracking, setTracking] = useState(order.trackingNumber || "");
  // patch-gulf-courier: to a Gulf buyer, LEAP books its courier and the tracking number is LEAP's: shown here as soon as it is booked
  const gulfTracking = order.gulf && order.gulf.booked ? order.trackingNumber || order.gulf.trackingNumber || "" : null;
  useEffect(() => { if (gulfTracking) setTracking(gulfTracking); }, [gulfTracking]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);
  const { t, lang } = useLang();
  const { onSessionExpired } = useSupplier();
  const font = useBodyFont();
  const inputStyle = useInputStyle();
  const o = t.orders;
  const labelRef = useRef(null);
  const screen = useScreen();      // patch-supplier-phone-fixes

  const handleUpdate = async (updates) => {
    setIsSaving(true);
    setError(null);
    try {
      const updated = await updateSubOrder(getStoredToken(), order.subOrderId, updates);
      onUpdated(updated);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Real, standard pattern for printing one specific section without a
  // real PDF-generation dependency: the label's own real content
  // (including the already-rendered real QR code SVG markup) is
  // cloned via innerHTML into a real, separate blank window with its
  // own minimal real print-friendly styling, then window.print() is
  // called on that real window specifically -- the main app's own
  // real UI never enters the print dialog at all.
  const handlePrintLabel = () => {
    if (!labelRef.current) return;
    const printWindow = window.open('', '_blank', 'width=420,height=560');
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head>
          <title>${order.orderId}</title>
          <style>
            body { font-family: 'Inter', sans-serif; padding: 24px; }
            .label-row { margin-bottom: 14px; }
            .label-caps { font-size: 11px; font-weight: 700; color: #6B7280; letter-spacing: 0.03em; margin-bottom: 4px; }
            .label-value { font-size: 15px; font-weight: 700; }
            .qr-wrap { display: flex; justify-content: center; margin: 20px 0; }
          </style>
        </head>
        <body>${labelRef.current.innerHTML}</body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  // CONFIRMED (migration 027): a supplier's own real leg ends at
  // "shipped" -- to the assigned hub, never to the buyer directly.
  // "Delivered" was removed entirely from here -- that's now a real
  // hub-portal action, since only the hub's own final leg to the buyer
  // (or real carrier tracking covering that same leg) has any real
  // visibility into whether a buyer actually received anything.
  // The SERVER decides what is allowed (order.allowedStatuses / locked / canEditTracking, see services/api/src/modules/supplier/orderRules.js); the portal
  // only shows it. The fallback below is for a reply without those fields: forward only.
  const stagePosition = ORDER_STAGES.indexOf(order.status);
  // straight to the buyer: "shipped" only once Leap has approved the photos (patch-direct-inspection)
  const allowedStatuses = (Array.isArray(order.allowedStatuses) ? order.allowedStatuses : ORDER_STAGES.filter((_, i) => i > stagePosition)).filter((s) => !(order.directShip && s === "shipped" && !(order.inspection && order.inspection.status === "approved")))
    .filter((s) => !(order.gulf && !order.gulf.booked && s === "shipped"));      // patch-gulf-courier: "shipped" once LEAP has booked its courier
  const locked = Boolean(order.locked);
  const canEditTracking = (order.canEditTracking !== undefined ? Boolean(order.canEditTracking) : !locked) && !order.gulf;      // patch-gulf-courier: LEAP's tracking number
  // patch-direct-tracking-lock: straight to the buyer, the tracking number can be entered only once Leap has approved the 6 photos (the server
  // refuses it before too). Until then the field and "Update tracking number" are locked, with a note that says why.
  const inspectionStatus = order.inspection && order.inspection.status ? order.inspection.status : "draft";
  const awaitingLeap = Boolean(order.directShip) && inspectionStatus !== "approved" && order.status !== "shipped" && order.status !== "cancelled";
  const say = (zh, en, trS, arS) => (lang === "tr" ? trS : lang === "ar" ? arS : tx(lang, zh, en));
  const leapNote = inspectionStatus === "submitted"
    ? say("Leap 正在检查您的 6 张照片。照片通过后，您即可填写运单号并发货。", "Leap is checking your 6 photos. You can enter the tracking number and ship as soon as they are approved.", "Leap 6 fotoğrafınızı kontrol ediyor. Onaylanır onaylanmaz takip numarasını girip gönderebilirsiniz.", "تتحقق Leap من صورك الست. يمكنك إدخال رقم التتبع والشحن فور الموافقة عليها.")
    : inspectionStatus === "redo"
      ? say("Leap 需要您重新上传部分照片。请在上方补充并重新提交，照片通过后才能填写运单号。", "Leap needs some photos again. Add them above and send them again; you can enter the tracking number once they are approved.", "Leap bazı fotoğrafları yeniden istiyor. Yukarıdan ekleyip tekrar gönderin; onaylandıktan sonra takip numarasını girebilirsiniz.", "تحتاج Leap إلى بعض الصور مرة أخرى. أضفها في الأعلى وأرسلها من جديد؛ يمكنك إدخال رقم التتبع بعد الموافقة عليها.")
      : inspectionStatus === "rejected"
        ? say("Leap 未通过此配件的照片。请不要发货，Leap 会与您联系。", "Leap could not accept this part from the photos. Do not ship it; Leap will contact you.", "Leap bu parçayı fotoğraflardan kabul edemedi. Göndermeyin; Leap sizinle iletişime geçecek.", "لم تتمكن Leap من قبول هذه القطعة من الصور. لا تشحنها؛ ستتواصل معك Leap.")
        : say("请先在上方添加 6 张照片并发送给 Leap。照片通过后，您即可填写运单号并发货。", "First add the 6 photos above and send them to Leap. You can enter the tracking number and ship once Leap approves them.", "Önce yukarıdaki 6 fotoğrafı ekleyip Leap'e gönderin. Leap onayladıktan sonra takip numarasını girip gönderebilirsiniz.", "أضف أولاً الصور الست في الأعلى وأرسلها إلى Leap. يمكنك إدخال رقم التتبع والشحن بعد موافقة Leap عليها.");
  // patch-delivery-qr: once Leap has approved the photos, the Shipping box shows the courier's QR (the same one printed on the delivery label)
  // and the button to print the label. The server gives only the link, never the buyer's code.
  const [deliveryQr, setDeliveryQr] = useState(null);      // { url, orderId, parcel } | { error }
  const [labelBusy, setLabelBusy] = useState(false);
  const qrReady = Boolean(order.directShip) && !order.gulf && (inspectionStatus === "approved" || order.status === "shipped") && order.status !== "cancelled";      // patch-gulf-courier: the courier brings its own label
  useEffect(() => {
    if (!qrReady) return undefined;
    let live = true;
    fetch(`${API_BASE_URL}/direct-inspection/me/${encodeURIComponent(order.subOrderId)}/delivery-qr`, { headers: { Authorization: `Bearer ${getStoredToken()}` } })
      .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Could not load the delivery QR"); return d; })
      .then((d) => { if (live) setDeliveryQr(d); })
      .catch((err) => { if (live) setDeliveryQr({ error: err.message }); });
    return () => { live = false; };
  }, [qrReady, order.subOrderId]);
  const printDeliveryLabel = async () => {
    setLabelBusy(true);
    try {
      const response = await fetch(`${API_BASE_URL}/direct-inspection/me/${encodeURIComponent(order.subOrderId)}/label`, { headers: { Authorization: `Bearer ${getStoredToken()}` } });
      if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
      if (!response.ok) { const d = await response.json().catch(() => ({})); throw new Error(d.error || "Could not make the label"); }
      const url = URL.createObjectURL(await response.blob());
      const w = window.open(url, "_blank");
      if (!w) { const a2 = document.createElement("a"); a2.href = url; a2.download = `LEAP-address-${order.orderId}.pdf`; a2.click(); }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) { setError(err.message); }
    finally { setLabelBusy(false); }
  };
  const LockIcon = () => <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
  // "Shipped" needs the courier's tracking number (the server refuses it otherwise too)
  const trackingOk = String(tracking || "").replace(/\s/g, "").length >= 4;

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "18px 28px", borderBottom: `1px solid ${C.line}`, background: C.card }}>
        <button onClick={onBack} style={{ background: "none", border: "none", cursor: "pointer", display: "flex" }}><ChevronLeft size={20} color={C.ink} /></button>
        <div style={{ ...font, fontSize: 18, fontWeight: 900, color: C.ink }}>{o.detailTitle}</div>
        <PlateChip>{order.orderId}</PlateChip>
        <Badge label={t.statusOrder[order.status] || order.status} statusKey={order.status} />
        {screen === "phone" && order.canAccept && <span style={{ flexBasis: "100%" }}><AnswerCountdownChip order={order} /></span>}      {/* patch-supplier-phone-fixes: the time left at the top */}
      </div>
      <div data-order-cols="" style={{ padding: 24, display: "flex", gap: 16 }}>
        <div style={{ flex: 2, display: "flex", flexDirection: "column", gap: 16 }}>
          {/* patch-supplier-order-stack: straight to the buyer, the box for the step the supplier is on comes first: a new order shows its items,
              an accepted one the photo check, an approved one the shipping box (then the photo check, then the items). Hub orders as before. */}
          {(() => {
            const itemsCard = screen === "phone" ? <OrderItemsPhone order={order} title={o.itemsTitle} /> : (      // patch-supplier-phone-fixes
                  <Card title={o.itemsTitle}>
                    <div style={{ padding: 6 }}>
                      {order.items.map((it, i) => (
                        <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "12px 12px", borderBottom: i < order.items.length - 1 ? `1px solid ${C.line}` : "none" }}>
                          <div style={{ minWidth: 0 }}><span style={{ ...font, fontSize: 13, fontWeight: 600 }}>{orderItemName(it, lang)}</span><PartNoChip item={it} lang={lang} /><OrderVehicle vehicle={it.vehicle} /></div>
                          {/* patch-supplier-qty-box: design B: the quantity in a solid gold block on the start side of the gold price box, read before the price */}
                          <div data-testid="item-amount" style={{ flexShrink: 0, marginInlineStart: 12, display: "flex", alignItems: "stretch", minWidth: 200, border: "1.5px solid #F2A71B", borderRadius: 10, overflow: "hidden" }}>
                            <div data-testid="item-qty" aria-label={`${o.qty} ${it.quantity}`} style={{ background: "#F9B317", color: "#241A05", padding: "6px 12px", minWidth: 56, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 1 }}>
                              <span style={{ ...font, fontSize: 22, fontWeight: 900, whiteSpace: "nowrap" }}>×{it.quantity}</span>
                              <span style={{ ...font, fontSize: 10, fontWeight: 800, marginTop: 3 }}>{tx(lang, "件", "pcs")}</span>
                            </div>
                            <div style={{ background: "#FDF3DC", padding: "6px 12px", textAlign: "end", flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>
                              {it.unitPriceCny != null && <div style={{ ...font, fontSize: 11, fontWeight: 600, color: "#7A5300", whiteSpace: "nowrap" }}>{tx(lang, tt`每件 ${cny(it.unitPriceCny)}`, tt`${cny(it.unitPriceCny)} each`)}</div>}
                              <div style={{ ...font, fontSize: 14, fontWeight: 900, color: "#241A05", whiteSpace: "nowrap" }}>{it.unitPriceCny == null ? "—" : cny(Number(it.unitPriceCny) * Number(it.quantity || 0))}</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {/* patch-supplier-qty-box: the pieces of the whole order, to check the count when packing */}
                    <div data-testid="items-total-pieces" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "10px 18px", background: "#FAFBFC", borderTop: `1px solid ${C.line}` }}>
                      <span style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.ink }}>{o.itemsTitle}</span>
                      <span style={{ ...font, fontSize: 12.5, fontWeight: 900, background: "#0B3146", color: "#F9B317", borderRadius: 999, padding: "3px 11px", whiteSpace: "nowrap" }}>
                        {(() => { const n = order.items.reduce((s, x) => s + Number(x.quantity || 0), 0); return tx(lang, tt`共 ${n} 件`, tt`${n} pieces in total`); })()}
                      </span>
                    </div>
                  </Card>
            );
            const shippingCard = (
                  <Card title={o.shippingTitle}>
                    <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
                      <Field label={o.trackingLabel}>
                        <input style={awaitingLeap ? { ...inputStyle, background: "#F3F4F6", color: C.muted } : inputStyle} value={tracking} onChange={e => setTracking(e.target.value)}
                          placeholder={awaitingLeap ? say("Leap 通过照片后才能填写", "Available after Leap approves your photos", "Leap fotoğraflarınızı onayladıktan sonra", "متاح بعد موافقة Leap على صورك") : o.trackingPlaceholder}
                          disabled={!canEditTracking || Boolean(order.canAccept) || awaitingLeap} />
                      </Field>
                      {awaitingLeap && !order.canAccept && (
                        <div data-testid="tracking-locked" style={{ ...font, display: "flex", gap: 9, alignItems: "flex-start", background: inspectionStatus === "rejected" ? C.redBg : C.amberBg, border: `1px solid ${inspectionStatus === "rejected" ? "#EBC2BD" : "#F0D9A8"}`, borderRadius: 10, padding: "10px 12px", fontSize: 12.5, color: inspectionStatus === "rejected" ? C.redInk : C.amberInk, lineHeight: 1.45 }}>
                          <span style={{ marginTop: 2 }}><LockIcon /></span>
                          <span><b>{inspectionStatus === "rejected" ? say("请勿发货。", "Do not ship.", "Göndermeyin.", "لا تشحن.") : say("等待 Leap 审核。", "Waiting for Leap's approval.", "Leap'in onayı bekleniyor.", "بانتظار موافقة Leap.")}</b> {leapNote}</span>
                        </div>
                      )}
                      {qrReady && (
                <div data-testid="delivery-qr" style={{ display: "flex", gap: 16, alignItems: "stretch", flexWrap: "wrap", background: "#F7F9FB", border: `1px solid ${C.line}`, borderRadius: 12, padding: 14 }}>
                  <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: 10, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, minWidth: 152, minHeight: 152 }}>
                    {deliveryQr && deliveryQr.url ? <QRCodeSVG value={deliveryQr.url} size={132} level="M" fgColor="#0B3146" />
                      : <span style={{ ...font, fontSize: 12, color: deliveryQr && deliveryQr.error ? C.red : C.muted, textAlign: "center", maxWidth: 130 }}>{deliveryQr && deliveryQr.error ? deliveryQr.error : say("加载中…", "Loading…", "Yükleniyor…", "جارٍ التحميل…")}</span>}
                    {deliveryQr && deliveryQr.url && <span style={{ ...font, fontSize: 10.5, fontWeight: 800, color: C.navy, letterSpacing: "0.04em" }}>{deliveryQr.orderId}{deliveryQr.parcel && deliveryQr.parcel[1] ? ` · ${deliveryQr.parcel[0]}/${deliveryQr.parcel[1]}` : ""}</span>}
                  </div>
                  <div style={{ flex: "1 1 220px", minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                    <div style={{ ...font, fontSize: 14, fontWeight: 800, color: C.navy }}>{say("送达二维码", "Delivery QR code", "Teslimat QR kodu", "رمز QR للتسليم")}</div>
                    <div style={{ ...font, fontSize: 12.5, color: C.muted, lineHeight: 1.5 }}>{say(
                      "快递员在买家门口扫描此码，并输入买家提供的 4 位取件码，即可确认送达。此码也印在快递面单上：请把面单贴在箱子上，确保二维码可以被扫描。",
                      "The courier scans it at the buyer's door and enters the buyer's 4-digit code to confirm delivery. It is also printed on the delivery label: stick the label on the box so the QR can be scanned.",
                      "Kurye bunu alıcının kapısında tarar ve teslimatı onaylamak için alıcının 4 haneli kodunu girer. Teslimat etiketinde de basılıdır: QR taranabilsin diye etiketi kutuya yapıştırın.",
                      "يمسح المندوب هذا الرمز عند باب المشتري ويُدخل رمز المشتري المكوّن من 4 أرقام لتأكيد التسليم. وهو مطبوع أيضاً على ملصق التوصيل: ألصق الملصق على الصندوق ليمكن مسح الرمز.")}</div>
                    <div style={{ display: "flex", gap: 8, marginTop: "auto", flexWrap: "wrap", alignItems: "center" }}>
                      <button type="button" data-testid="delivery-label" disabled={labelBusy} onClick={printDeliveryLabel}
                        style={{ ...font, display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 14px", borderRadius: 8, border: "none", background: labelBusy ? "#D1D5DB" : C.navy, color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: labelBusy ? "default" : "pointer" }}>
                        {labelBusy ? say("生成中…", "Making the label…", "Etiket hazırlanıyor…", "جارٍ إعداد الملصق…") : say("打印快递面单", "Print the delivery label", "Teslimat etiketini yazdır", "اطبع ملصق التوصيل")}
                      </button>
                      <span style={{ ...font, fontSize: 11.5, color: C.muted }}>{say("买家地址 + 此二维码", "buyer's address + this QR", "alıcı adresi + bu QR", "عنوان المشتري + هذا الرمز")}</span>
                    </div>
                  </div>
                </div>
              )}
              {order.gulf && inspectionStatus === "approved" && order.status !== "shipped" && order.status !== "cancelled" && (      // patch-gulf-courier
                        <div data-testid="gulf-courier" style={{ ...font, background: order.gulf.booked ? "#E8F0FB" : C.amberBg, color: order.gulf.booked ? "#123C6B" : C.amberInk || "#6E4A0E", borderRadius: 10, padding: "10px 12px", fontSize: 12.5, fontWeight: 600, lineHeight: 1.55 }}>
                          {order.gulf.booked ? (() => {
                            const d = order.gulf.pickupOn ? new Date(`${order.gulf.pickupOn}T12:00:00Z`) : null;
                            const day = d ? d.toLocaleDateString(lang === "ar" ? "ar-SA-u-ca-gregory" : lang === "tr" ? "tr-TR" : lang === "en" ? "en-GB" : "zh-CN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) : "";
                            return <><b>{say(`${order.gulf.courier} 将于 ${day} 上门取件。`, `${order.gulf.courier} collects this parcel on ${day}.`, `${order.gulf.courier} bu paketi ${day} günü teslim alacak.`, `ستستلم ${order.gulf.courier} هذا الطرد يوم ${day}.`)}</b>{" "}
                              {say(`运单号 ${order.gulf.trackingNumber}。请在箱子上写上订单号 ${order.orderId}，交给快递员，然后点击"标记已发货"。运费由 Leap 支付。`, `Tracking number ${order.gulf.trackingNumber}. Write the order number ${order.orderId} on the box, hand it to the courier, then press "Mark as shipped". LEAP pays the courier.`, `Takip numarası ${order.gulf.trackingNumber}. Kutunun üzerine sipariş numarası ${order.orderId} yazın, kuryeye verin, sonra "Gönderildi olarak işaretle" düğmesine basın. Kargo ücretini LEAP öder.`, `رقم التتبع ${order.gulf.trackingNumber}. اكتب رقم الطلب ${order.orderId} على الصندوق وسلّمه للمندوب، ثم اضغط "تعليم كمشحون". LEAP تدفع أجرة الشحن.`)}</>;
                          })() : <><b>{say("请勿自行发货。", "Do not send this parcel yourself.", "Bu paketi kendiniz göndermeyin.", "لا ترسل هذا الطرد بنفسك.")}</b>{" "}
                            {say(`买家在${order.gulf.toCountry}。请打包好并准备就绪：Leap 会预约快递上门取件，取件日期会显示在这里。`, `The buyer is in ${order.gulf.toCountry}. Pack it and keep it ready: LEAP books its courier to collect it from you, and you will see the day here.`, `Alıcı ${order.gulf.toCountry} ülkesinde. Paketleyip hazır tutun: LEAP kuryesini sizden teslim alması için ayarlar, günü burada göreceksiniz.`, `المشتري في ${order.gulf.toCountry}. جهّز الطرد واحتفظ به: ستحجز LEAP شركة الشحن لاستلامه منك، وسيظهر الموعد هنا.`)}</>}
                        </div>
                      )}
              {order.directShip && !order.gulf && inspectionStatus === "approved" && allowedStatuses.includes("shipped") && (
                        <div data-testid="tracking-unlocked" style={{ ...font, background: C.gaugeBg, borderRadius: 10, padding: "9px 12px", fontSize: 12.5, color: C.gaugeInk, fontWeight: 600, lineHeight: 1.45 }}>
                          ✓ {say("Leap 已通过您的照片。请打印快递面单，将配件直接发给买家，然后填写运单号。", "Leap approved your photos. Print the delivery label, ship the part to the buyer, then enter the tracking number.", "Leap fotoğraflarınızı onayladı. Teslimat etiketini yazdırın, parçayı alıcıya gönderin ve takip numarasını girin.", "وافقت Leap على صورك. اطبع ملصق التوصيل واشحن القطعة إلى المشتري ثم أدخل رقم التتبع.")}
                        </div>
                      )}
                      {!order.canAccept && allowedStatuses.includes("shipped") && !trackingOk && (
                        <div data-testid="tracking-needed" style={{ ...font, fontSize: 12, fontWeight: 600, color: C.red }}>{tx(lang, "请先填写快递运单号，才能标记已发货。", "Enter the courier's tracking number first, then mark it shipped.")}</div>
                      )}
                      {error && <div style={{ ...font, fontSize: 12, color: C.red }}>{error}</div>}
                      {order.canAccept ? null : allowedStatuses.includes("shipped") ? (
                        <button
                        disabled={isSaving || !trackingOk}
                        onClick={() => handleUpdate({ status: "shipped", trackingNumber: tracking })}
                        style={{ ...font, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: 11, borderRadius: 8, border: "none", background: isSaving || !trackingOk ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 700, cursor: isSaving || !trackingOk ? "default" : "pointer" }}
                      >
                        <Truck size={14} /> {o.markShipped}
                      </button>
                      ) : awaitingLeap ? (
                        <button
                        disabled
                        data-testid="update-tracking-locked"
                        title={leapNote}
                        style={{ ...font, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: 11, borderRadius: 8, border: "none", background: "#E5E7EB", color: "#9CA3AF", fontSize: 13, fontWeight: 700, cursor: "not-allowed" }}
                      >
                        <LockIcon /> {o.updateTracking}
                      </button>
                      ) : canEditTracking ? (
                        <button
                        disabled={isSaving}
                        onClick={() => handleUpdate({ trackingNumber: tracking })}
                        style={{ ...font, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: 11, borderRadius: 8, border: "none", background: isSaving ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 700, cursor: isSaving ? "default" : "pointer" }}
                      >
                        <Truck size={14} /> {o.updateTracking}
                      </button>
                      ) : null}
                    </div>
                  </Card>
            );
            const photoCard = order.directShip ? <DirectInspectionCard order={order} onUpdated={onUpdated} /> : null;
            const approvedNow = order.directShip && (inspectionStatus === "approved" || order.status === "shipped");
            // patch-hub-checkout-fixes: through the hub: a new order shows the items first; once accepted, Shipping (the tracking number) comes first; once the
            // supplier shipped it, the hub's shipping label comes first; once the hub has shipped it on to the buyer, the label is not shown.
            const hubShipped = ["shipped_to_buyer", "delivered"].includes(order.hubShipmentStatus);
            const labelCard = order.hubShipmentId && !order.directShip && !hubShipped ? <Card title={o.labelTitle}><HubInboundLabel order={order} /></Card> : null;
            const seq = !order.directShip
              ? (order.canAccept || order.status === "pending"
                ? [["items", itemsCard], ["shipping", shippingCard], ["label", labelCard]]
                : ["shipped", "delivered"].includes(order.status)
                  ? [["label", labelCard], ["shipping", shippingCard], ["items", itemsCard]]
                  : [["shipping", shippingCard], ["items", itemsCard], ["label", labelCard]])
              : order.canAccept || order.status === "pending"
                ? [["items", itemsCard], ["photo", photoCard], ["shipping", shippingCard]]
                : approvedNow
                  ? [["shipping", shippingCard], ["photo", photoCard], ["items", itemsCard]]
                  : [["photo", photoCard], ["items", itemsCard], ["shipping", shippingCard]];
            // patch-supplier-sees-delivery: straight to the buyer: delivered / couldn't deliver comes first
            const deliveryCard = order.directShip && order.delivery ? <DeliveryResultCard order={order} /> : null;
            return [["delivery", deliveryCard], ...seq].filter(([, el]) => el).map(([k, el]) => <React.Fragment key={k}>{el}</React.Fragment>);
          })()}
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 16 }}>
          <Card title={o.actionsTitle}>
              <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                <ReplacementNote order={order} />      {/* patch-replacement-accepted */}
                <RequestDecisionNote order={order} />
                {order.canAccept && <AnswerBlock order={order} onUpdated={onUpdated} />}
                {locked && (
                  <div role="status" style={{ ...font, fontSize: 12.5, color: C.ink, background: "#FFF7E6", border: "1px solid #F5D9A8", borderRadius: 8, padding: 10, lineHeight: 1.5 }}>
                    {order.lockReason === "leap_deciding" ? <RequestWaiting order={order} /> : order.lockReason === "cancelled" ? (order.refusalReason ? refusedText(lang, order) : o.lockedCancelled) : order.lockReason === "sent_to_buyer" ? (tx(lang, "此订单已直接发给买家，无法再在这里修改。如有问题请联系平台。", "This order has been shipped to the buyer, so it can't be changed here any more. Contact the platform if something is wrong.")) : o.lockedAtHub}
                  </div>
                )}
                {!order.canAccept && ORDER_STAGES.map(s => {
                  const isCurrent = order.status === s;
                  const isAllowed = allowedStatuses.includes(s);
                  return (
                    <button
                      key={s}
                      disabled={isSaving || !isAllowed || (s === "shipped" && !trackingOk)}
                      title={s === "shipped" && !trackingOk ? (tx(lang, "请先填写运单号", "Enter the tracking number first")) : undefined}
                      onClick={() => handleUpdate(s === "shipped" ? { status: s, trackingNumber: tracking } : { status: s })}
                      style={{
                        ...font, padding: 10, borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: isAllowed && !isSaving ? "pointer" : "default", textAlign: "start",
                        border: isCurrent ? `2px solid ${C.signal}` : `1px solid ${C.line}`,
                        background: isCurrent ? "#FDF1EB" : "#fff",
                        opacity: (isAllowed && !(s === "shipped" && !trackingOk)) || isCurrent ? 1 : 0.45,
                      }}
                    >{t.statusOrder[s] || s}</button>
                  );
                })}
                {!locked && !order.canAccept && <div style={{ ...font, fontSize: 11.5, color: C.muted, lineHeight: 1.5 }}>{o.forwardOnlyHint}</div>}
              </div>
            </Card>
        </div>
      </div>
    </div>
  );
}

// patch-orders-zh-navy: an order item in the portal's language: the Chinese name the supplier entered in Chinese, the English one in English
// (an item without a Chinese name shows the English one).
// patch-opp-tidy: the item's part number (OE number), in the website's sand chip
function PartNoChip({ item, lang }) {
  if (!item || !item.oemNumber) return null;
  return (
    <span data-testid="item-part-no" style={{ display: "inline-block", whiteSpace: "nowrap", borderRadius: 6, padding: "1px 8px", background: "#F1ECE0", color: "#5B4A1D", fontSize: 12, fontWeight: 500, marginInlineStart: 8, verticalAlign: "middle" }}>
      <span style={{ color: "#8A7440", marginInlineEnd: 5 }}>{tx(lang, "配件号", "Part No.")}</span>
      <bdi dir="ltr" style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}>{item.oemNumber}</bdi>
    </span>
  );
}

function orderItemName(item, lang) {
  if (!item) return "";
  return lang === "zh" ? (item.nameZh || item.name || "") : (item.name || item.nameZh || "");
}

// patch-supplier-phone-fixes: the order's items on a phone: one row each (photo place, name, car, x pieces, price each, line total), then the order total
function OrderItemsPhone({ order, title }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const [open, setOpen] = useState(null);
  const s4 = (zh, en, tr, ar) => (lang === "zh" ? zh : lang === "tr" ? tr : lang === "ar" ? ar : en);
  const items = order.items || [];
  const pieces = items.reduce((s, x) => s + Number(x.quantity || 0), 0);
  const priced = items.length > 0 && items.every((it) => it.unitPriceCny != null);
  const total = items.reduce((s, it) => s + Number(it.unitPriceCny || 0) * Number(it.quantity || 0), 0);
  const imgSrc = (u) => (!u ? null : /^https?:/.test(u) ? u : `${API_BASE_URL}${u}`);
  const carLine = (v) => {
    const car = v && v.cars && v.cars[0];
    if (!car) return "";
    const info = versionInfo(car, lang);
    return carTitle(car, lang) + (info.kind === "some" ? ` (${info.names.join(", ")})` : "");
  };
  return (
    <Card title={title} action={<span data-testid="items-total-pieces" style={{ ...font, fontSize: 12, fontWeight: 800, background: "#0B3146", color: "#F9B317", borderRadius: 999, padding: "3px 10px", whiteSpace: "nowrap" }}>{s4(`${items.length} 种 · 共 ${pieces} 件`, `${items.length} item${items.length === 1 ? "" : "s"} · ${pieces} pcs`, `${items.length} ürün · ${pieces} adet`, `${items.length} منتجات · ${pieces} قطعة`)}</span>}>
      <div data-testid="order-items-phone">
        {items.map((it, i) => {
          const photo = imgSrc(it.vehicle && it.vehicle.partPhotoUrl);
          const car = carLine(it.vehicle);
          return (
          <div key={i} data-testid="order-item-row" style={{ padding: "12px 14px", borderBottom: i < items.length - 1 ? `1px solid ${C.line}` : "none" }}>
            <div style={{ display: "flex", flexWrap: "nowrap", gap: 12, alignItems: "flex-start" }}>
              <span aria-hidden="true" style={{ width: 56, height: 56, flex: "none", borderRadius: 10, background: C.canvas, border: `1px solid ${C.line}`, display: "grid", placeItems: "center", overflow: "hidden" }}>
                {photo ? <img src={photo} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <RaPackageIcon size={22} color={C.muted} />}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ ...font, fontSize: 14, fontWeight: 800, color: C.ink, lineHeight: 1.3, overflowWrap: "anywhere" }}>{orderItemName(it, lang)}<PartNoChip item={it} lang={lang} /></div>
                {car && <div style={{ ...font, fontSize: 12, color: C.muted, marginTop: 2, lineHeight: 1.4, overflowWrap: "anywhere" }}>{car}</div>}
                <div style={{ display: "flex", flexWrap: "nowrap", alignItems: "center", gap: 8, marginTop: 8 }}>
                  <span data-testid="item-qty" style={{ ...font, background: "#F9B317", color: "#241A05", borderRadius: 8, padding: "2px 10px", fontSize: 15, fontWeight: 900, whiteSpace: "nowrap" }}>×{it.quantity}</span>
                  {it.unitPriceCny != null && <span style={{ ...font, fontSize: 12, color: C.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{tx(lang, tt`每件 ${cny(it.unitPriceCny)}`, tt`${cny(it.unitPriceCny)} each`)}</span>}
                  <b style={{ ...font, marginInlineStart: "auto", fontSize: 15, fontWeight: 900, color: C.ink, whiteSpace: "nowrap" }}>{it.unitPriceCny == null ? "—" : cny(Number(it.unitPriceCny) * Number(it.quantity || 0))}</b>
                </div>
              </div>
            </div>
            {it.vehicle && (
              <>
                <button type="button" data-testid="order-item-car-toggle" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}
                  style={{ ...font, marginTop: 8, marginInlineStart: 68, border: "none", background: "none", padding: 0, color: C.torque, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>
                  {open === i ? s4("收起车辆详情 ▲", "Hide car details ▲", "Araç ayrıntılarını gizle ▲", "إخفاء تفاصيل السيارة ▲") : s4("车辆详情 ▼", "Car details ▼", "Araç ayrıntıları ▼", "تفاصيل السيارة ▼")}
                </button>
                {open === i && <OrderVehicle vehicle={it.vehicle} />}
              </>
            )}
          </div>
          );
        })}
      </div>
      {priced && (
        <div data-testid="order-items-total" style={{ display: "flex", flexWrap: "nowrap", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "11px 14px", background: "#FAFBFC", borderTop: `1px solid ${C.line}` }}>
          <span style={{ ...font, fontSize: 13, fontWeight: 700, color: C.ink }}>{s4("订单金额", "Order total", "Sipariş toplamı", "إجمالي الطلب")}</span>
          <b style={{ ...font, fontSize: 17, fontWeight: 900, color: C.navy, whiteSpace: "nowrap" }}>{cny(total)}</b>
        </div>
      )}
    </Card>
  );
}
const ORDERS_NAVY_CSS = "[data-orders-navy] thead th{background:#EEF3F7!important;color:#1F5574!important;font-size:11px!important;font-weight:800!important;letter-spacing:.06em;text-transform:uppercase;border-bottom:1px solid #D9E3EB!important}"
  + "[data-orders-navy] tbody tr:hover td{background:rgba(31,85,116,.05)}";

// patch-orders-export: Export opens this window: a dropdown of shipment statuses (tick boxes, with how many orders each), a preview of the sheet, and
// the download. The sheet has one row for each item: order number, item, part number, quantity, amount (price x quantity, RMB), status.
const EXPORT_STATUS_ORDER = ["pending", "accepted", "preparing", "at_hub", "in_transit", "shipped", "delivered", "completed", "returned", "dispute", "refused", "cancelled", "canceled"];
const EXPORT_DOT = { pending: "#F59E0B", accepted: "#0EA5E9", preparing: "#3B82F6", at_hub: "#8B5CF6", in_transit: "#06B6D4", shipped: "#0EA5E9", delivered: "#16A34A", completed: "#16A34A", returned: "#9A3412", dispute: "#DC2626", refused: "#6B7280", cancelled: "#6B7280", canceled: "#6B7280" };
export function OrdersExportDialog({ orders, startStatuses, onClose }) {
  const { t, lang } = useLang();
  const font = { fontFamily: tx(lang, "'Noto Sans SC', sans-serif", "'Inter', sans-serif") };
  const counts = {};
  for (const o of orders) counts[o.status] = (counts[o.status] || 0) + 1;
  const statuses = [...EXPORT_STATUS_ORDER.filter((k) => counts[k]), ...Object.keys(counts).filter((k) => !EXPORT_STATUS_ORDER.includes(k))];
  const [chosen, setChosen] = useState(() => new Set(startStatuses ? startStatuses.filter((k) => counts[k]) : statuses));
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef(null);
  useEffect(() => {
    const away = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") { if (open) setOpen(false); else onClose(); } };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open, onClose]);
  const name = (k) => t.statusOrder[k] || String(k).replace(/_/g, " ");
  const picked = orders.filter((o) => chosen.has(o.status));
  const rows = picked.flatMap((o) => (o.items || []).map((i) => ({
    orderId: o.orderId,
    item: orderItemName(i, lang),
    partNo: i.oemNumber || "",
    qty: Number(i.quantity || 0),
    amount: Number((Number(i.unitPriceCny || 0) * Number(i.quantity || 0)).toFixed(2)),
    status: name(o.status),
  })));
  const cols = [
    { header: tx(lang, "订单号", "Order number"), key: "orderId", width: 16 },
    { header: tx(lang, "商品", "Item"), key: "item", width: 44 },
    { header: tx(lang, "配件号", "Part number"), key: "partNo", width: 20 },
    { header: tx(lang, "数量", "Quantity"), key: "qty", width: 10 },
    { header: tx(lang, "金额 (¥)", "Amount (¥)"), key: "amount", width: 13 },
    { header: tx(lang, "状态", "Status"), key: "status", width: 16 },
  ];
  const label = chosen.size === statuses.length ? tx(lang, "全部状态", "All statuses")
    : chosen.size === 0 ? tx(lang, "请选择…", "Choose…")
    : chosen.size <= 2 ? statuses.filter((k) => chosen.has(k)).map(name).join(tx(lang, "、", ", "))
    : `${tx(lang, `${chosen.size} 个状态`, `${chosen.size} statuses`)} · ${statuses.filter((k) => chosen.has(k)).slice(0, 2).map(name).join(tx(lang, "、", ", "))}…`;
  const toggle = (k) => setChosen((prev) => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const run = async () => {
    setBusy(true);
    try {
      const tag = chosen.size === statuses.length ? "all" : statuses.filter((k) => chosen.has(k)).join("-");
      await exportToExcel({ filename: `orders-${new Date().toISOString().slice(0, 10)}-${tag}`, sheetName: tx(lang, "订单", "Orders"), columns: cols, rows });
      onClose();
    } finally {
      setBusy(false);
    }
  };
  const th = { textAlign: "start", padding: "7px 8px", background: "#E8F1EA", color: "#1D4D2B", border: "1px solid #CFDCD2", fontWeight: 800, whiteSpace: "nowrap" };
  const td = { padding: "6px 8px", border: "1px solid #E3E8EC", whiteSpace: "nowrap", color: "#0B3146", background: "#FFFFFF" };      // patch-readable-lists
  return createPortal(      // patch-readable-lists: above the page (outside the navy list, whose white text reached the preview)
    <div data-testid="orders-export-dialog" role="dialog" aria-modal="true" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{ ...font, position: "fixed", inset: 0, background: "rgba(6,25,42,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 60 }}>
      <div style={{ background: "#fff", borderRadius: 16, width: 760, maxWidth: "100%", maxHeight: "92vh", overflow: "auto", boxShadow: "0 20px 50px -10px rgba(0,0,0,0.45)" }}>
        <div style={{ background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff", padding: "16px 20px", display: "flex", alignItems: "center" }}>
          <b style={{ fontSize: 16, flex: 1 }}>{tx(lang, "导出订单（Excel）", "Export orders (Excel)")}</b>
          <button type="button" onClick={onClose} aria-label={tx(lang, "关闭", "Close")} style={{ background: "none", border: "none", color: "#fff", fontSize: 18, cursor: "pointer" }}>✕</button>
        </div>
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.line}` }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, marginBottom: 8 }}>{tx(lang, "发货状态", "Shipment status")}</div>
          <div ref={boxRef} style={{ position: "relative", width: 340, maxWidth: "100%" }}>
            <button type="button" data-testid="export-status-button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((x) => !x)}
              style={{ ...font, width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, height: 42, border: `1.5px solid ${open ? C.navy : "#CFD4DB"}`, borderRadius: 10, background: "#fff", padding: "0 12px", fontSize: 13.5, fontWeight: 700, color: C.ink, cursor: "pointer" }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span><span aria-hidden="true" style={{ color: "#B07D00" }}>▾</span>
            </button>
            {open && (
              <div role="listbox" aria-multiselectable="true" style={{ position: "absolute", top: 46, insetInlineStart: 0, width: "100%", background: "#fff", border: "1px solid #D5DCE2", borderRadius: 12, boxShadow: "0 12px 28px -10px rgba(0,0,0,0.3)", zIndex: 5, padding: 6 }}>
                <div style={{ display: "flex", justifyContent: "flex-end", padding: "4px 8px 6px", borderBottom: "1px solid #EEF1F4", marginBottom: 4 }}>
                  <button type="button" onClick={() => setChosen(chosen.size === statuses.length ? new Set() : new Set(statuses))} style={{ ...font, background: "none", border: "none", color: "#B07D00", fontWeight: 800, fontSize: 12.5, cursor: "pointer" }}>{chosen.size === statuses.length ? tx(lang, "清除", "Clear") : tx(lang, "全选", "Choose all")}</button>
                </div>
                {statuses.map((k) => (
                  <label key={k} role="option" aria-selected={chosen.has(k)} data-testid={`export-status-${k}`} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 8, cursor: "pointer", fontSize: 13.5 }}>
                    <input type="checkbox" checked={chosen.has(k)} onChange={() => toggle(k)} style={{ width: 16, height: 16, accentColor: C.navy }} />
                    <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: EXPORT_DOT[k] || C.muted }} />
                    {name(k)}
                    <span style={{ marginInlineStart: "auto", color: C.muted, fontSize: 12.5 }}>{counts[k]}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.line}` }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, marginBottom: 8 }}>{tx(lang, "表格预览（前几行）", "The sheet (first rows)")}</div>
          <div style={{ border: "1px solid #CFD4DB", borderRadius: 8, overflow: "auto" }}>
            <table data-testid="export-preview" style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
              <thead><tr>{cols.map((c) => <th key={c.key} style={th}>{c.header}</th>)}</tr></thead>
              <tbody>
                {rows.slice(0, 8).map((r, i) => (
                  <tr key={i}>
                    <td style={td}>{r.orderId}</td><td style={td}>{r.item}</td><td style={{ ...td, fontFamily: "'JetBrains Mono', monospace" }}><bdi dir="ltr">{r.partNo}</bdi></td>
                    <td style={{ ...td, textAlign: "end" }}>{r.qty}</td><td style={{ ...td, textAlign: "end" }}>{r.amount.toFixed(2)}</td><td style={td}>{r.status}</td>
                  </tr>
                ))}
                {rows.length > 8 && <tr><td colSpan={6} style={{ ...td, color: C.muted }}>{tx(lang, `… 还有 ${rows.length - 8} 行`, `… ${rows.length - 8} more`)}</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 20px", flexWrap: "wrap" }}>
          <span data-testid="export-summary" style={{ flex: 1, fontSize: 13, color: C.ink }}>{picked.length ? tx(lang, `${picked.length} 个订单 · ${rows.length} 行`, `${picked.length} orders · ${rows.length} rows`) : tx(lang, "请至少选择一个状态", "Choose at least one status")}</span>
          <button type="button" data-testid="export-run" disabled={!picked.length || busy} onClick={run}
            style={{ ...font, background: C.signal, color: C.onSignal, border: "none", borderRadius: 10, padding: "11px 18px", fontWeight: 800, fontSize: 13.5, cursor: picked.length && !busy ? "pointer" : "default", opacity: picked.length && !busy ? 1 : 0.45 }}>
            ⬇ {busy ? tx(lang, "导出中…", "Exporting…") : tx(lang, `导出 ${picked.length} 个订单`, `Export ${picked.length} orders`)}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function OrdersPage({ onOpen }) {
  const screen = useScreen();      // patch-supplier-responsive: on a phone the orders are cards
  const [showExport, setShowExport] = useState(false);      // patch-orders-export
  const [orders, setOrders] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [filterIdx, setFilterIdx] = useState(0);
  const { t, lang } = useLang();
  const { onSessionExpired } = useSupplier();
  const keys = ["all", "pending", "preparing", "shipped", "dispute"];

  useEffect(() => {
    fetchMyOrders(getStoredToken())
      .then((data) => { setOrders(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  }, [onSessionExpired]);
  useAutoRefresh(() => fetchMyOrders(getStoredToken()).then(setIfChanged(setOrders)), { enabled: loadState === "ready" });

  // Pending: the order with the least time left to answer comes first
  const filtered = filterIdx === 0 ? orders : keys[filterIdx] === "pending"
    ? orders.filter(o => o.status === "pending").sort((x, y) => (x.respondBy ? new Date(x.respondBy).getTime() : Infinity) - (y.respondBy ? new Date(y.respondBy).getTime() : Infinity))
    : orders.filter(o => o.status === keys[filterIdx]);

  return (
    <div>
      {/* the order states are the page's tabs, each with its number */}
      <TopBar title={t.orders.title} subtitle={t.orders.subtitle}
        tabs={{ label: t.orders.title, activeId: filterIdx, onSelect: setFilterIdx,
          tabs: t.orders.filters.map((f, i) => ({ id: i, label: f, count: loadState === "ready" ? (i === 0 ? orders.length : orders.filter((o) => o.status === keys[i]).length) : undefined, tone: ORDER_FILTER_TONES[keys[i]] || "ink", countTestId: `orders-tab-count-${keys[i]}` })) }} />
      {/* patch-orders-zh-navy: Export is in the navy bar of the list below */}
      <div style={{ padding: 24 }}>
        <PartOffers onSessionExpired={onSessionExpired} />{/* patch-part-offers: Leap's offers of a part you don't list yet */}
        {loadState === "loading" && <Card><div style={{ padding: 32, textAlign: "center", fontSize: 13, color: C.muted }}>{tx(lang, "加载中…", "Loading…")}</div></Card>}
        {loadState === "error" && <Card><div style={{ padding: 32, textAlign: "center", fontSize: 13, color: C.red }}>{errorMessage}</div></Card>}
        {loadState === "ready" && (
          <div data-orders-navy="" style={{ background: "#fff", borderRadius: 14, overflow: "hidden", boxShadow: "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.08)" }}>
            <style>{ORDERS_NAVY_CSS}</style>
            {/* patch-orders-zh-navy: the navy bar: which tab, how many, Export (every tab: All, Pending, Preparing, Shipped, Dispute) */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 18px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff", flexWrap: "wrap" }}>
              <span aria-hidden="true" style={{ width: 4, height: 18, borderRadius: 2, background: C.signal }} />
              <b style={{ fontFamily: tx(lang, "'Noto Sans SC', sans-serif", "'Inter', sans-serif"), fontSize: 15 }}>{filterIdx === 0 ? tx(lang, tt`${t.orders.filters[filterIdx]}订单`, "All orders") : tx(lang, tt`${t.orders.filters[filterIdx]}订单`, tt`${t.orders.filters[filterIdx]} orders`)}</b>
              <span data-testid="orders-bar-count" style={{ fontSize: 12, fontWeight: 800, background: C.signal, color: C.onSignal, borderRadius: 999, padding: "2px 9px" }}>{filtered.length}</span>
        <button
          disabled={orders.length === 0}
          data-testid="orders-export-open"
          onClick={() => setShowExport(true)}      /* patch-orders-export: opens the export window (statuses, preview, download) */
          style={{ fontFamily: tx(lang, "'Noto Sans SC', sans-serif", "'Inter', sans-serif"), marginInlineStart: "auto", display: "inline-flex", alignItems: "center", gap: 6, border: "none", borderRadius: 8, padding: "8px 14px", fontSize: 12.5, fontWeight: 800, cursor: filtered.length === 0 ? "default" : "pointer", background: filtered.length === 0 ? "rgba(255,255,255,0.12)" : C.signal, color: filtered.length === 0 ? C.onNavyMuted : C.onSignal }}
        >
          <Download size={13} /> {t.orders.export}
        </button>
        {showExport && <OrdersExportDialog orders={orders} startStatuses={filterIdx === 0 ? null : [keys[filterIdx]]} onClose={() => setShowExport(false)} />}      {/* patch-orders-export */}
            </div>
            {screen === "phone" ? <OrderCards orders={filtered} onOpen={onOpen} /> : (
            <table data-leap-orders-table="" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><Th>{t.orders.thId}</Th><Th>{t.orders.thItems}</Th><Th>{carHeader(lang)}</Th><Th align="right">{t.orders.thAmount}</Th><Th>{t.orders.thStatus}</Th><Th>{COUNTDOWN_TEXT[lang].head}</Th><Th></Th></tr></thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr><td colSpan={7} style={{ textAlign: "center", color: C.muted, fontSize: 13, padding: 32 }}>{tx(lang, "暂无订单", "No orders yet.")}</td></tr>
                )}
                {filtered.map(o => {
                  const amount = o.items.reduce((sum, i) => sum + Number(i.unitPriceCny || 0) * i.quantity, 0);
                  return (
                    <tr key={o.subOrderId} onClick={() => onOpen(o)} style={{ cursor: "pointer", background: o.status === "pending" ? "#FFFBF0" : undefined }}>
                      <Td style={o.status === "pending" ? { boxShadow: `inset calc(4px * var(--leap-edge, 1)) 0 0 ${C.signal}` } : undefined}><span data-testid="order-id-chip" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, fontWeight: 700, background: C.navy, color: "#fff", borderRadius: 6, padding: "4px 8px", borderInlineStart: `3px solid ${C.signal}`, whiteSpace: "nowrap" }}>{o.orderId}</span>{o.status === "pending" && o.timesSent > 1 && <span style={{ fontSize: 10.5, fontWeight: 800, background: C.ink, color: "#f9b317", borderRadius: 5, padding: "1px 6px", marginInlineStart: 6 }}>{COUNTDOWN_TEXT[lang].times(o.timesSent)}</span>}</Td>
                      <Td style={{ maxWidth: 280, fontWeight: 600 }}>{o.items.map((i) => `${orderItemName(i, lang)} ×${i.quantity}`).join(tx(lang, "，", ", "))}</Td>
                      <Td style={{ minWidth: 300 }}><OrderVehicleCell items={o.items} /></Td>
                      <Td align="right" style={{ fontWeight: 800, color: C.navy }}>{cny(amount)}</Td>
                      <Td><OrderRowStatus o={o} label={t.statusOrder[o.status] || o.status} /></Td>
                      <Td><AnswerCountdownChip order={o} /></Td>
                      <Td align="right"><ChevronRight size={15} color={C.muted} /></Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// patch-supplier-responsive: the orders on a phone, one card each: the order number, the time left to answer, the parts, the amount and the status.
// A tap opens the order (accept, refuse, ship: the same order page as on a computer).
function OrderCards({ orders, onOpen }) {
  const { t, lang } = useLang();
  const font = useBodyFont();
  if (orders.length === 0) return <div style={{ ...font, padding: 32, textAlign: "center", color: C.muted, fontSize: 13 }}>{tx(lang, "暂无订单", "No orders yet.")}</div>;
  return (
    <div data-testid="order-cards" style={{ display: "flex", flexDirection: "column", gap: 10, padding: 10, background: C.canvas }}>
      {orders.map((o) => {
        const amount = o.items.reduce((sum, i) => sum + Number(i.unitPriceCny || 0) * i.quantity, 0);
        const pending = o.status === "pending";
        return (
          <button key={o.subOrderId} type="button" data-testid="order-card" onClick={() => onOpen(o)}
            style={{ ...font, display: "flex", flexDirection: "column", gap: 6, width: "100%", textAlign: "start", padding: "12px 14px", borderRadius: 12, border: "none", cursor: "pointer", color: C.ink,
              background: pending ? "#FFFBF0" : "#fff", boxShadow: `${pending ? `inset 4px 0 0 ${C.signal}, ` : ""}0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.06)` }}>
            {/* patch-supplier-phone-compact: the order number and its status on top; then each product with its price on one line; the total when there are several */}
            <span style={{ display: "flex", flexWrap: "nowrap", alignItems: "center", gap: 8, width: "100%" }}>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, fontWeight: 700, background: C.navy, color: "#fff", borderRadius: 6, padding: "2px 7px", whiteSpace: "nowrap" }}>{o.orderId}</span>
              <span style={{ marginInlineStart: "auto" }}><OrderRowStatus o={o} label={t.statusOrder[o.status] || o.status} /></span>
            </span>
            <span data-testid="order-card-items" style={{ display: "flex", flexDirection: "column", gap: 4, width: "100%" }}>
              {o.items.map((i, k) => (
                <span key={k} data-testid="order-card-item" style={{ display: "flex", flexWrap: "nowrap", alignItems: "baseline", gap: 10, width: "100%" }}>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, lineHeight: 1.35, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{orderItemName(i, lang)} <span style={{ color: C.muted, fontWeight: 800 }}>×{i.quantity}</span></span>
                  <span style={{ fontSize: 14, fontWeight: 800, color: C.navy, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{i.unitPriceCny == null ? "—" : cny(Number(i.unitPriceCny) * Number(i.quantity || 0))}</span>
                </span>
              ))}
              {o.items.length > 1 && (
                <span data-testid="order-card-total" style={{ display: "flex", flexWrap: "nowrap", alignItems: "baseline", gap: 10, width: "100%", borderTop: `1px dashed ${C.line}`, paddingTop: 5, marginTop: 1 }}>
                  <span style={{ flex: 1, fontSize: 12.5, fontWeight: 700, color: C.muted }}>{tx(lang, "合计", "Total")}</span>
                  <span style={{ fontSize: 15, fontWeight: 900, color: C.navy, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{cny(amount)}</span>
                </span>
              )}
            </span>
            {pending && (
              <span style={{ display: "flex", flexWrap: "nowrap", alignItems: "center", gap: 10, width: "100%" }}>
                <AnswerCountdownChip order={o} />
                <span style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", height: 40, borderRadius: 10, background: C.signal, color: C.onSignal, fontSize: 14, fontWeight: 800 }}>{tx(lang, "接单或拒绝", "Accept or refuse")}</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
// One fault case, as the SUPPLIER sees it (migration 091): an unanswered "can you replace this?" question with its
// form, or - once answered - their answer and how the case is progressing. They never see the platform's private
// notes, who bears the cost, or any refund amount (the server doesn't send them).
// A click-to-enlarge evidence photo: a thumbnail that opens full size. Escape, the close button, or a click outside the picture
// closes it; "Open original" opens the file in a new tab.
function EvidencePhoto({ url }) {
  const { t, lang } = useLang();
  const font = useBodyFont();
  const [open, setOpen] = useState(false);
  const src = `${API_BASE_URL}${url}`;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <img
        src={src}
        alt=""
        role="button"
        tabIndex={0}
        title={t.replacement.photoOpen}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); } }}
        style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 8, border: `1px solid ${C.line}`, cursor: "zoom-in" }}
      />
      {open && (
        <div role="dialog" aria-label={tx(lang, "照片", "Photo")} onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <img src={src} alt={tx(lang, "质检照片", "Evidence photo")} onClick={(e) => e.stopPropagation()} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", borderRadius: 8, background: "#111" }} />
          <button aria-label={t.replacement.photoClose} onClick={(e) => { e.stopPropagation(); setOpen(false); }} style={{ ...font, position: "absolute", top: 16, insetInlineEnd: 16, width: 36, height: 36, borderRadius: 18, border: "none", background: "#fff", color: C.ink, fontSize: 20, lineHeight: "36px", cursor: "pointer" }}>×</button>
          <a href={src} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} style={{ ...font, position: "absolute", bottom: 16, left: "50%", transform: "translateX(-50%)", padding: "8px 16px", borderRadius: 8, background: "#fff", color: C.ink, fontSize: 12.5, fontWeight: 700, textDecoration: "none" }}>{t.replacement.photoOriginal}</a>
        </div>
      )}
    </>
  );
}

function ReplacementCard({ faultCase, onAnswered }) {
  const { t, lang } = useLang();
  const { onSessionExpired } = useSupplier();
  const font = useBodyFont();
  const inputStyle = useInputStyle();
  const r = t.replacement;
  const [canReplace, setCanReplace] = useState(null); // null = not chosen yet
  const [eta, setEta] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const unanswered = faultCase.status === "awaiting_supplier";
  const today = new Date().toISOString().slice(0, 10);

  const submit = async () => {
    if (canReplace === null) { setError(r.errChoose); return; }
    if (canReplace && !eta) { setError(r.errEta); return; }
    setSaving(true);
    setError(null);
    try {
      await answerFaultCase(getStoredToken(), faultCase.id, { canReplace, eta: canReplace ? eta : undefined, note: note.trim() || undefined });
      onAnswered();
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const choice = (value, label) => (
    <button
      type="button"
      onClick={() => { setCanReplace(value); setError(null); }}
      style={{ ...font, flex: 1, padding: "9px 12px", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: "pointer", border: `1px solid ${canReplace === value ? C.navy : C.line}`, background: canReplace === value ? C.navy : "#fff", color: canReplace === value ? "#fff" : C.ink }}
    >
      {label}
    </button>
  );

  return (
    <Card>
      <div style={{ padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <span style={{ ...font, fontSize: 14, fontWeight: 700, color: C.ink }}>{r.orderLabel(faultCase.orderId)}</span>
          <Badge label={r.statusLabels[faultCase.status] || faultCase.status} statusKey={faultCase.status === "completed" ? "active" : "pending"} />
        </div>
        <div style={{ ...font, fontSize: 12.5, color: C.ink }}>
          <strong>{r.itemsLabel}:</strong> {faultCase.items.map((i) => `${i.name || i.productId} × ${i.quantity}`).join(", ")}
        </div>

        {/* patch-fault-overrule-reason: Leap confirmed the fault although the supplier did not accept the return -- say so, with the reason */}
        {faultCase.overruleReason && (
          <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: "#F9B317", color: "#0B3146" }}>
            <div style={{ ...font, fontSize: 12.5, fontWeight: 800 }}>{tx(lang, "平台在您不同意退货后确认了质量问题", "Leap confirmed the fault after you did not accept the return")}</div>
            <div style={{ ...font, fontSize: 12.5, marginTop: 4, whiteSpace: "pre-line" }}>{tx(lang, "理由：", "Reason: ")}{faultCase.overruleReason}</div>
          </div>
        )}

        {/* The replacement the supplier now has to ship (migration 095). */}
        {faultCase.replacementOrderId && (
          <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: C.canvas, border: `1px solid ${C.gauge}` }}>
            <div style={{ ...font, fontSize: 12.5, color: C.ink }}>
              <strong>{r.replacementShipA} {faultCase.replacementOrderId}</strong> {r.replacementShipB}
            </div>
          </div>
        )}

        {/* WHY it was flagged: what the inspector found. Without this a supplier is asked to replace something with no way to see the fault. */}
        {faultCase.evidence && (
          <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: C.canvas, border: `1px solid ${C.line}` }}>
            <div style={{ ...font, fontSize: 11.5, fontWeight: 700, color: C.muted, marginBottom: 6 }}>{r.evidenceTitle}</div>
            {faultCase.evidence.damageType && (
              <div style={{ ...font, fontSize: 12.5, color: C.ink }}><strong>{r.evidenceKind}:</strong> {r.damageTypes[faultCase.evidence.damageType] || faultCase.evidence.damageType}</div>
            )}
            {faultCase.evidence.note && (
              <div style={{ ...font, fontSize: 12.5, color: C.ink, marginTop: 2 }}><strong>{r.evidenceNote}:</strong> {faultCase.evidence.note}</div>
            )}
            {faultCase.evidence.photos.length > 0 ? (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                {faultCase.evidence.photos.map((url) => <EvidencePhoto key={url} url={url} />)}
              </div>
            ) : (
              <div style={{ ...font, fontSize: 12, color: C.muted, marginTop: 6 }}>{r.evidenceNoPhotos}</div>
            )}
          </div>
        )}

        {unanswered ? (
          <div style={{ marginTop: 12 }}>
            <div style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.muted, marginBottom: 8 }}>{r.question}</div>
            <div style={{ display: "flex", gap: 8 }}>{choice(true, r.yes)}{choice(false, r.no)}</div>
            {canReplace === true && (
              <div style={{ marginTop: 12 }}>
                <label style={{ ...font, display: "block", fontSize: 11.5, fontWeight: 700, color: C.muted, marginBottom: 6 }} htmlFor={`eta-${faultCase.id}`}>{r.etaLabel}</label>
                <input id={`eta-${faultCase.id}`} type="date" min={today} value={eta} onChange={(e) => setEta(e.target.value)} style={inputStyle} />
              </div>
            )}
            {canReplace !== null && (
              <div style={{ marginTop: 12 }}>
                <label style={{ ...font, display: "block", fontSize: 11.5, fontWeight: 700, color: C.muted, marginBottom: 6 }} htmlFor={`note-${faultCase.id}`}>{r.noteLabel}</label>
                <input id={`note-${faultCase.id}`} value={note} placeholder={r.notePlaceholder} onChange={(e) => setNote(e.target.value)} style={inputStyle} />
              </div>
            )}
            {error && <div style={{ ...font, fontSize: 12, color: C.red, marginTop: 10 }}>{error}</div>}
            <button
              onClick={submit}
              disabled={saving}
              style={{ ...font, marginTop: 14, padding: "9px 16px", borderRadius: 8, border: "none", background: saving ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 700, cursor: saving ? "default" : "pointer" }}
            >
              {saving ? r.submitting : r.submit}
            </button>
          </div>
        ) : (
          <div style={{ marginTop: 10, ...font, fontSize: 12.5, color: C.ink }}>
            <div>{faultCase.canReplace ? r.answeredYes(faultCase.eta) : r.answeredNo}{faultCase.note ? ` — “${faultCase.note}”` : ""}</div>
            <div style={{ color: C.muted, marginTop: 4 }}>
              {faultCase.hubReturn === "returned" ? r.hubReturned : faultCase.hubReturn === "discarded" ? r.hubDiscarded : r.hubNone}
              {faultCase.returnTrackingNumber ? ` — ${r.returnTracking}: ${faultCase.returnTrackingNumber}` : ""}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

// "Replacement requests": the questions Leap has sent this supplier about faulty items. Renders nothing at all for a
// supplier with none, so most suppliers see no change to the Returns page.
function ReplacementRequests({ hidden = false, onCount = null } = {}) {      // patch-supplier-info-tips: a list; a request opens on its own screen
  const { t, lang } = useLang();
  const [openId, setOpenId] = useState(null);
  const { onSessionExpired } = useSupplier();
  const font = useBodyFont();
  const [cases, setCases] = useState(null);
  const [error, setError] = useState(null);

  const load = () => {
    fetchMyFaultCases(getStoredToken())
      .then(setCases)
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setError(err.message);
      });
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (onCount) onCount(cases ? cases.length : 0); }, [cases]); // eslint-disable-line react-hooks/exhaustive-deps
  if (hidden) return null;

  if (error) {
    return <div style={{ padding: "16px 24px 0" }}><div style={{ ...font, fontSize: 12.5, color: C.red }}>{t.replacement.loadError}{error}</div></div>;
  }
  if (!cases) return <div style={{ ...font, padding: 32, textAlign: "center", fontSize: 13, color: C.muted }}>{tx(lang, "加载中…", "Loading…")}</div>;
  const r = t.replacement;
  const open = openId != null ? cases.find((c) => c.id === openId) : null;
  if (open) {
    return (
      <div data-testid="replacement-detail" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button type="button" data-testid="replacement-back" onClick={() => setOpenId(null)} style={{ ...font, display: "inline-flex", alignItems: "center", gap: 4, border: "none", background: "none", cursor: "pointer", color: C.ink, fontSize: 13.5, fontWeight: 800, padding: 0 }}><ChevronLeft size={18} />{tx(lang, "返回换货列表", "Back to replacements")}</button>
        </div>
        <ReplacementCard faultCase={open} onAnswered={load} />
      </div>
    );
  }
  return (
    <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ ...font, display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, color: C.muted }}>{tx(lang, tt`${cases.length} 个换货请求`, tt`${cases.length} replacement requests`)}<InfoTip text={r.subtitle} /></div>
      {cases.length === 0 ? (
        <Card><div style={{ ...font, padding: 32, textAlign: "center", fontSize: 13, color: C.muted }}>{tx(lang, "暂无换货请求", "No replacement requests.")}</div></Card>
      ) : (
        <div data-testid="replacements-list" style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden" }}>
          {cases.map((c, i) => {
            const waiting = c.status === "awaiting_supplier";
            return (
              <button key={c.id} type="button" data-testid={`replacement-row-${c.id}`} onClick={() => { setOpenId(c.id); try { window.scrollTo(0, 0); } catch { /* nothing */ } }}
                style={{ ...font, width: "100%", display: "flex", flexWrap: "nowrap", alignItems: "center", gap: 12, padding: "12px 14px", border: "none", borderBottom: i < cases.length - 1 ? `1px solid ${C.line}` : "none", textAlign: "start", cursor: "pointer", color: C.ink,
                  background: waiting ? "#FFFBEF" : "#fff", boxShadow: waiting ? `inset 3px 0 0 ${C.signal}` : "none" }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: "block", fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{(c.items || []).map((x) => `${x.name || x.productId} ×${x.quantity}`).join(tx(lang, "，", ", ")) || "—"}</b>
                  <span style={{ display: "block", fontSize: 11.5, color: C.muted, marginTop: 2 }}>{r.orderLabel(c.orderId)}{c.createdAt ? ` · ${new Date(c.createdAt).toLocaleDateString(uiLocale())}` : ""}</span>
                </span>
                <Badge label={r.statusLabels[c.status] || c.status} statusKey={c.status === "completed" ? "active" : "pending"} />
                <span aria-hidden="true" style={{ color: C.muted, fontSize: 15 }}>›</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Returns (patch-returns-supplier-answer, migration 147): each return shows the part, the reason and the buyer's photos, so the supplier can check
// before answering "I accept the return" or "I don't accept" (with why). Leap still decides; the answer is shown to Leap beside the case.
// The buyer's name and messages are never shown here: the supplier and the buyer only talk through Leap.
const SUPPLIER_RETURN_TEXT = withLangs({
  zh: {
    reasons: { wrong_part: "发错商品", damaged: "商品损坏", doesnt_fit: "不适配车辆", not_as_described: "与描述不符", other: "其他" },
    filed: (d) => `申请于 ${d}`, part: "退货商品", reason: "买家原因", photos: "买家上传的照片", noPhotos: "买家没有上传照片。", photoHint: "点击照片可放大查看",
    question: "请查看照片后回复：您是否同意此退货？", accept: "同意退货", decline: "不同意", declineWhy: "请说明不同意的原因（平台会参考）",
    declinePh: "例如：照片显示是安装造成的损坏 / 商品与订单一致…", acceptNote: "备注（可选）", send: "提交答复", cancel: "取消",
    yourAnswer: "您的答复", accepted: "同意退货", declined: "不同意退货", change: "修改答复", decidedNote: "平台会参考您的答复作出决定。",
    outcomeBack: "已批准：买家将商品寄回 Leap 质检中心。此商品的货款不予结算。", outcomeKeep: "已批准：买家无需寄回商品。此商品的货款不予结算。",
    receivedGood: "退回的商品已到达质检中心，状态完好。", receivedDamaged: "退回的商品已到达质检中心，状态损坏。", rejectedNote: "平台已驳回此退货，货款照常结算。",
    thread: "与平台的对话", noMessages: "暂无消息", openThread: "查看对话 / 回复平台", closeThread: "收起对话", leap: "平台", you: "您",
    empty: "暂无售后案例", loading: "加载中…", needAnswer: (n) => `${n} 个退货等待您的答复`,
    hubTitle: "质检中心发现的问题", hubReason: "质检中心检验时发现质量问题", hubNote: "质检备注", hubNoPhotos: "质检中心没有上传照片。",
    damage: { physical_damage: "外观损坏", water_damage: "进水/受潮", missing_parts: "缺少零件", wrong_item: "发错商品", other: "其他问题" },
  },
  en: {
    reasons: { wrong_part: "Wrong part", damaged: "Arrived damaged", doesnt_fit: "Doesn't fit the car", not_as_described: "Not as described", other: "Other" },
    filed: (d) => `filed ${d}`, part: "Returned part", reason: "Buyer's reason", photos: "Buyer's photos", noPhotos: "The buyer did not attach photos.", photoHint: "Click a photo to see it larger",
    question: "Check the photos, then answer: do you accept this return?", accept: "Accept the return", decline: "Don't accept", declineWhy: "Say why you don't accept it (Leap takes it into account)",
    declinePh: "e.g. the photos show damage from fitting / the part matches the order…", acceptNote: "Note (optional)", send: "Send answer", cancel: "Cancel",
    yourAnswer: "Your answer", accepted: "Accepts the return", declined: "Does not accept", change: "Change answer", decidedNote: "Leap takes your answer into account when deciding.",
    outcomeBack: "Approved: the buyer sends the part back to a Leap hub. This part will not be paid out.", outcomeKeep: "Approved: the buyer does not send the part back. This part will not be paid out.",
    receivedGood: "The returned part arrived at the hub in good condition.", receivedDamaged: "The returned part arrived at the hub damaged.", rejectedNote: "Leap rejected this return; the part is paid out as usual.",
    thread: "Conversation with Leap", noMessages: "No messages yet.", openThread: "Conversation / reply to Leap", closeThread: "Hide conversation", leap: "Leap", you: "You",
    empty: "No return cases.", loading: "Loading…", needAnswer: (n) => `${n} ${n === 1 ? "return waits" : "returns wait"} for your answer`,
    hubTitle: "What the hub found", hubReason: "Quality issue found at hub inspection", hubNote: "Inspector's note", hubNoPhotos: "The hub did not attach photos.",
    damage: { physical_damage: "Physical damage", water_damage: "Water damage", missing_parts: "Missing parts", wrong_item: "Wrong item", other: "Other problem" },
  },
});

// Who wrote a message, by colour, everywhere (patch-message-colors): Leap golden yellow, supplier navy blue, hub red, buyer green.
const MSG_COLORS = {
  admin: { bg: "#F9B317", fg: "#0B3146", sub: "rgba(11,49,70,0.72)" },
  supplier: { bg: "#0B3146", fg: "#FFFFFF", sub: "rgba(255,255,255,0.78)" },
  hub: { bg: "#C0362C", fg: "#FFFFFF", sub: "rgba(255,255,255,0.8)" },
  buyer: { bg: "#1E9D6B", fg: "#FFFFFF", sub: "rgba(255,255,255,0.8)" },
  other: { bg: "#F5F6F8", fg: "#14171C", sub: "#636B78" },
};
const msgColor = (role) => MSG_COLORS[role] || MSG_COLORS.other;
// Who wrote a message in the supplier's conversation (patch-returns-conversations): the hub's report and the buyer's first request open it.
// patch-returns-translate: text the server translated into the supplier's language: "Translated from Arabic · Show original"
const TR_WORDS = {
  zh: { from: (l) => `译自${l}`, show: "查看原文", hide: "查看译文", langs: { ar: "阿拉伯语", en: "英语", tr: "土耳其语", zh: "中文" } },
  en: { from: (l) => `Translated from ${l}`, show: "Show original", hide: "Show translation", langs: { ar: "Arabic", en: "English", tr: "Turkish", zh: "Chinese" } },
  tr: { from: (l) => `${l} dilinden çevrildi`, show: "Orijinali göster", hide: "Çeviriyi göster", langs: { ar: "Arapça", en: "İngilizce", tr: "Türkçe", zh: "Çince" } },
  ar: { from: (l) => `مترجم من ${l}`, show: "عرض الأصل", hide: "عرض الترجمة", langs: { ar: "العربية", en: "الإنجليزية", tr: "التركية", zh: "الصينية" } },
};
function TranslatedText({ text, original, from, lang }) {
  const [showOriginal, setShowOriginal] = useState(false);
  if (!original || !from) return <>{text}</>;
  const W = TR_WORDS[lang] || TR_WORDS.en;
  return (
    <>
      <span dir="auto" style={{ display: "block" }}>{showOriginal ? original : text}</span>
      <span style={{ display: "block", marginTop: 4, fontSize: 10.5, fontWeight: 700, opacity: 0.75 }}>
        {W.from(W.langs[from] || from)} ·{" "}
        <button type="button" onClick={() => setShowOriginal((v) => !v)} style={{ background: "none", border: "none", padding: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", fontSize: 10.5, fontWeight: 800 }}>{showOriginal ? W.hide : W.show}</button>
      </span>
    </>
  );
}

const SUPPLIER_THREAD_WHO = withLangs({
  zh: { hub: "质检中心", buyer: "买家（退货申请）", supplier: "您", admin: "平台", sentToHub: "已通知质检中心把商品寄回您的退货地址。", buyerSays: "买家说明",
    askedAgain: (n) => `平台第 ${n} 次请您答复：请查看对话中平台的说明后重新选择。`, leapPays: "此次退货的费用由 Leap 承担：此商品的货款照常结算。" },
  en: { hub: "Hub", buyer: "Buyer (return request)", supplier: "You", admin: "Leap", sentToHub: "The hub has been told to send the part back to your return address.", buyerSays: "The buyer says",
    askedAgain: (n) => `Leap asks you again (request ${n}): read Leap's note in the conversation, then answer again.`, leapPays: "Leap bears the cost of this return: you are paid for this part as usual." },
});

// patch-flags-simple: the Returns list as compact rows (about 14 on a screen), newest first; a row opens to the full case below it.
const RETURN_ROW_GRID = "minmax(0, 0.8fr) minmax(0, 0.9fr) minmax(0, 0.9fr) minmax(0, 2.4fr) minmax(0, 0.9fr) minmax(0, 1.3fr) minmax(0, 1.1fr) 18px";
const RETURN_ROW_CSS = "@media (max-width: 900px) { [data-rr-hide] { display: none !important; } [data-rr-grid] { grid-template-columns: minmax(0, 0.9fr) minmax(0, 2.4fr) minmax(0, 1.2fr) 18px !important; } }";
const OPEN_RETURN = ["awaiting", "in_progress", "approved"];
function returnsShown(cases, filter, search) {
  const s = search.trim().toLowerCase();
  return [...cases]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || String(b.id).localeCompare(String(a.id)))
    .filter((c) => filter === "all" ? true : filter === "needs" ? c.canAnswer && !c.supplierAnswer : filter === "open" ? OPEN_RETURN.includes(c.status) : !OPEN_RETURN.includes(c.status))
    .filter((c) => !s || [c.id, c.orderId, ...(c.items || []).map((i) => i.name)].some((v) => String(v || "").toLowerCase().includes(s)));
}
function ReturnsToolbar({ cases, filter, setFilter, search, setSearch }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const count = (f) => returnsShown(cases, f, "").length;
  const tabs = [["all", tx(lang, "全部", "All")], ["needs", tx(lang, "需要回答", "Needs your answer")], ["open", tx(lang, "处理中", "Open")], ["closed", tx(lang, "已结束", "Closed")]];
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      {tabs.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
          style={{ ...font, minHeight: 36, padding: "0 14px", borderRadius: 999, fontSize: 13, fontWeight: 800, cursor: "pointer", border: `1px solid ${filter === id ? C.ink : C.lineStrong}`, background: filter === id ? C.ink : "#fff", color: filter === id ? "#fff" : C.ink }}>
          {label} <span style={{ opacity: 0.75, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>{count(id)}</span>
        </button>
      ))}
      <input value={search} onChange={(e) => setSearch(e.target.value)} aria-label={tx(lang, "搜索退货", "Search returns")} placeholder={tx(lang, "搜索退货号、订单号、配件…", "Search return, order, part…")}
        style={{ ...font, marginLeft: "auto", minHeight: 40, width: "min(320px, 100%)", boxSizing: "border-box", border: `1px solid ${C.lineStrong}`, borderRadius: 10, padding: "0 12px", fontSize: 14 }} />
    </div>
  );
}
function ReturnsHeader() {
  const { lang } = useLang();
  const font = useBodyFont();
  const h = { ...font, fontSize: 11, fontWeight: 800, color: C.muted, textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
  return (
    <div data-rr-grid="" style={{ display: "grid", gridTemplateColumns: RETURN_ROW_GRID, gap: 10, padding: "9px 14px", borderBottom: `1px solid ${C.line}`, background: C.canvas }}>
      <style>{RETURN_ROW_CSS}</style>
      <span style={h}>{tx(lang, "日期 ↓", "Date ↓")}</span><span data-rr-hide="" style={h}>{tx(lang, "退货号", "Return")}</span><span data-rr-hide="" style={h}>{tx(lang, "订单", "Order")}</span>
      <span style={h}>{tx(lang, "配件", "Part")}</span><span data-rr-hide="" style={h}>{tx(lang, "来自", "From")}</span><span data-rr-hide="" style={h}>{tx(lang, "原因", "Reason")}</span><span style={h}>{tx(lang, "状态", "Status")}</span><span />
    </div>
  );
}
function ReturnRow({ c, open, onToggle }) {
  const { t, lang } = useLang();
  const font = useBodyFont();
  const x = SUPPLIER_RETURN_TEXT[lang] || SUPPLIER_RETURN_TEXT.en;
  const needs = c.canAnswer && !c.supplierAnswer;
  const thumb = (c.hubEvidence && c.hubEvidence.photos && c.hubEvidence.photos[0]) || (c.photos || [])[0];
  const src = thumb ? (/^(https?:|data:|blob:)/.test(thumb) ? thumb : `${API_BASE_URL}${thumb}`) : null;
  const reason = c.reasonCode ? x.reasons[c.reasonCode] : c.hubEvidence ? (c.hubEvidence.damageType ? x.damage[c.hubEvidence.damageType] || x.hubReason : x.hubReason) : c.reason;
  const statusKey = { awaiting: "awaiting", in_progress: "inProgress", approved: "approved", rejected: "rejected", completed: "completed" }[c.status] || c.status;
  const cell = { ...font, fontSize: 13, color: C.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} data-testid={`return-row-${c.id}`} data-rr-grid=""
      style={{ ...font, width: "100%", display: "grid", gridTemplateColumns: RETURN_ROW_GRID, gap: 10, alignItems: "center", padding: "8px 14px", border: "none", borderBottom: `1px solid ${C.line}`, cursor: "pointer", textAlign: "left",
        background: open ? C.surfaceHigh : needs ? "#FFFBEF" : "#fff", boxShadow: needs ? `inset 3px 0 0 ${C.signal}` : "none" }}>
      <span style={{ ...cell, color: C.muted }}>{new Date(c.createdAt).toLocaleDateString(localeOf(lang), { month: "short", day: "numeric" })}</span>
      <span data-rr-hide="" style={{ ...cell, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>{c.id}</span>
      <span data-rr-hide="" style={{ ...cell, fontFamily: "'JetBrains Mono', monospace", color: C.muted }}>{c.orderId}</span>
      <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        {src ? <img src={src} alt="" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} style={{ width: 34, height: 34, borderRadius: 7, objectFit: "cover", flexShrink: 0, background: C.canvas }} />
          : <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 7, background: C.canvas, flexShrink: 0 }} />}
        <span style={{ ...cell, fontWeight: 700 }}>{(c.items || []).map((i) => `${i.name} ×${i.quantity}`).join("，") || "—"}</span>
      </span>
      <span data-rr-hide="" style={cell}>
        <span style={{ display: "inline-flex", borderRadius: 999, padding: "2px 9px", fontSize: 11.5, fontWeight: 800, background: c.source === "hub" ? C.redBg : "#EEF0F3", color: c.source === "hub" ? C.redInk : "#3D4450" }}>{c.source === "hub" ? tx(lang, "质检中心", "Hub") : tx(lang, "买家", "Buyer")}</span>
      </span>
      <span data-rr-hide="" style={{ ...cell, color: C.muted }}>{reason}</span>
      <span style={{ minWidth: 0 }}>
        {needs ? <span style={{ display: "inline-flex", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 800, background: C.amberBg, color: C.amberInk, whiteSpace: "nowrap" }}>{tx(lang, "需要回答", "Answer")}</span>
          : <Badge label={t.statusReturn[statusKey] || c.status} statusKey={c.status} />}
      </span>
      <span aria-hidden="true" style={{ color: C.muted, fontSize: 13, transform: open ? "rotate(90deg)" : "none", transition: "transform .15s" }}>›</span>
    </button>
  );
}
// patch-flags-simple: the hub person (photo and name; suppliers do not see their email)
function HubPerson({ by }) {
  const [broken, setBroken] = useState(false);
  if (!by || !by.name) return null;
  const src = by.avatarUrl && !broken ? (/^(https?:|data:|blob:)/.test(by.avatarUrl) ? by.avatarUrl : `${API_BASE_URL}${by.avatarUrl}`) : null;
  const initials = String(by.name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  return (
    <span data-testid="hub-person" style={{ display: "inline-flex", alignItems: "center", gap: 8, margin: "2px 0 8px" }}>
      {src ? <img src={src} alt="" onError={() => setBroken(true)} style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover", boxShadow: "0 0 0 2px #fff" }} />
        : <span aria-hidden="true" style={{ width: 28, height: 28, borderRadius: "50%", background: "linear-gradient(135deg, #1F5574, #0B3146)", color: "#fff", fontSize: 11, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{initials}</span>}
      <b style={{ fontSize: 13, color: C.ink }}>{by.name}</b>
    </span>
  );
}
// patch-flags-simple: a hub flag is answered once: a fault or not; if a fault, the part and what the buyer gets
function HubFlagAnswer({ c, onAnswered }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const inputStyle = useInputStyle();
  const { onSessionExpired } = useSupplier();
  const answered = Boolean(c.supplierAnswer);
  const [editing, setEditing] = useState(!answered);
  const [fault, setFault] = useState(c.supplierAnswer === "decline" ? "no" : "yes");
  const [part, setPart] = useState(c.supplierChoice ? c.supplierChoice.part : "back");
  const [buyer, setBuyer] = useState(c.supplierChoice ? c.supplierChoice.buyer : "replace");
  const [eta, setEta] = useState(c.supplierChoice && c.supplierChoice.eta ? c.supplierChoice.eta : "");
  const [why, setWhy] = useState(c.supplierAnswer === "decline" ? c.supplierAnswerNote || "" : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const pill = (on, tone) => ({ ...font, minHeight: 40, padding: "0 14px", borderRadius: 999, fontSize: 13, fontWeight: 800, cursor: "pointer", border: `1px solid ${on ? (tone === "red" ? C.red : tone === "green" ? C.gauge : C.ink) : C.lineStrong}`, background: on ? (tone === "red" ? C.red : tone === "green" ? C.gauge : C.ink) : "#fff", color: on ? "#fff" : C.ink });
  const lab = { ...font, fontSize: 12.5, fontWeight: 800, color: C.ink, width: "100%" };
  const summary = c.supplierAnswer === "decline"
    ? tx(lang, `不是质量问题：${c.supplierAnswerNote || ""}`, `Not a fault: ${c.supplierAnswerNote || ""}`)
    : c.supplierChoice ? `${tx(lang, "是质量问题", "A fault")} · ${c.supplierChoice.part === "back" ? tx(lang, "退回给我", "send it back to me") : tx(lang, "质检中心销毁", "discard at the hub")} · ${c.supplierChoice.buyer === "replace" ? tx(lang, `补发新件（${c.supplierChoice.eta} 前）`, `a replacement by ${c.supplierChoice.eta}`) : tx(lang, "退款给买家", "refund the buyer")}`
    : tx(lang, "同意退货", "Accepts the return");
  const blocked = saving || (fault === "no" && why.trim().length < 3) || (fault === "yes" && buyer === "replace" && !/^\d{4}-\d{2}-\d{2}$/.test(eta));
  const submit = async () => {
    setSaving(true); setError(null);
    try {
      const updated = await answerMyReturnCase(getStoredToken(), c.id, fault === "yes" ? "accept" : "decline", fault === "yes" ? "" : why.trim(), fault === "yes" ? { part, buyer, eta: buyer === "replace" ? eta : undefined } : {});
      onAnswered(updated);
      setEditing(false);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };
  if (answered && !editing) {
    return (
      <div data-testid="hub-flag-answer" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", background: c.supplierAnswer === "accept" ? C.gaugeBg : C.redBg, borderRadius: 12, padding: "11px 14px" }}>
        <div style={{ ...font, fontSize: 13, color: c.supplierAnswer === "accept" ? C.gaugeInk : C.redInk, flex: 1, minWidth: 200 }}>
          <b>{tx(lang, "您的答复", "Your answer")}：</b>{summary}
          <div style={{ fontSize: 11.5, opacity: 0.85, marginTop: 2 }}>{tx(lang, "平台确认前您可以修改。", "You can change it until Leap decides.")}</div>
        </div>
        <button type="button" onClick={() => setEditing(true)} style={{ ...pill(false), minHeight: 38 }}>{tx(lang, "修改答复", "Change answer")}</button>
      </div>
    );
  }
  return (
    <div data-testid="hub-flag-answer" style={{ background: C.surfaceHigh, border: `1px solid ${C.line}`, borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <span style={lab}>{tx(lang, "质检中心发现的问题是否属实？", "Is the hub right?")}</span>
        <button type="button" aria-pressed={fault === "yes"} onClick={() => setFault("yes")} style={pill(fault === "yes", "green")}>{tx(lang, "是，属实", "Yes, it's a fault")}</button>
        <button type="button" aria-pressed={fault === "no"} onClick={() => setFault("no")} style={pill(fault === "no", "red")}>{tx(lang, "不是问题", "No, it's fine")}</button>
      </div>
      {fault === "yes" ? (
        <>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span style={lab}>{tx(lang, "配件怎么处理？", "The part")}</span>
            <button type="button" aria-pressed={part === "back"} onClick={() => setPart("back")} style={pill(part === "back")}>{tx(lang, "退回给我", "Send it back to me")}</button>
            <button type="button" aria-pressed={part === "discard"} onClick={() => setPart("discard")} style={pill(part === "discard")}>{tx(lang, "质检中心销毁", "Discard at the hub")}</button>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span style={lab}>{tx(lang, "买家得到什么？", "The buyer gets")}</span>
            <button type="button" aria-pressed={buyer === "replace"} onClick={() => setBuyer("replace")} style={pill(buyer === "replace")}>{tx(lang, "我补发新件", "A replacement from me")}</button>
            <button type="button" aria-pressed={buyer === "refund"} onClick={() => setBuyer("refund")} style={pill(buyer === "refund")}>{tx(lang, "退款", "A refund")}</button>
            {buyer === "replace" && (
              <label style={{ ...font, display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700 }}>{tx(lang, "发货日期", "Ship by")}
                <input type="date" value={eta} min={new Date().toLocaleDateString("en-CA")} onChange={(e) => setEta(e.target.value)} style={{ ...inputStyle, width: "auto", height: 40, marginBottom: 0 }} />
              </label>
            )}
          </div>
        </>
      ) : (
        <label style={{ ...font, display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, fontWeight: 800 }}>{tx(lang, "为什么？（会发给平台）", "Why? (sent to Leap)")}
          <textarea value={why} onChange={(e) => setWhy(e.target.value)} maxLength={1000} placeholder={tx(lang, "例如：照片里是包装划痕，配件完好", "e.g. the photos show a scratched box; the part is fine")} style={{ ...inputStyle, height: 64, resize: "none", marginBottom: 0 }} />
        </label>
      )}
      {error && <div role="alert" style={{ ...font, fontSize: 12.5, color: C.redInk, background: C.redBg, borderRadius: 8, padding: "8px 10px" }}>{error}</div>}
      <div style={{ display: "flex", gap: 8 }}>
        {answered && <button type="button" onClick={() => setEditing(false)} style={pill(false)}>{tx(lang, "取消", "Cancel")}</button>}
        <button type="button" disabled={blocked} onClick={submit} style={{ ...font, minHeight: 42, padding: "0 18px", borderRadius: 10, border: "none", fontSize: 13.5, fontWeight: 800, cursor: blocked ? "default" : "pointer", background: blocked ? "#D1D5DB" : C.signal, color: C.onSignal }}>{saving ? tx(lang, "提交中…", "Sending…") : tx(lang, "提交答复", "Send answer")}</button>
      </div>
    </div>
  );
}

function ReturnsPage({ startCaseId = null } = {}) {
  const [cases, setCases] = useState([]);
  const [detailCache, setDetailCache] = useState({});
  const [openId, setOpenId] = useState(null);
  const [reply, setReply] = useState("");
  const [loadState, setLoadState] = useState("loading");
  const [errorMessage, setErrorMessage] = useState(null);
  const [isSending, setIsSending] = useState(false);
  const [answering, setAnswering] = useState(null);      // { id, answer, note }
  const [bigPhoto, setBigPhoto] = useState(null);
  const [expanded, setExpanded] = useState(null);      // patch-flags-simple: the row opened below
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("returns");      // patch-supplier-info-tips: Returns | Replacements
  const [replCount, setReplCount] = useState(null);
  const { t, lang } = useLang();
  const x = SUPPLIER_RETURN_TEXT[lang] || SUPPLIER_RETURN_TEXT.en;
  const { onSessionExpired } = useSupplier();
  const font = useBodyFont();
  const inputStyle = useInputStyle();

  const loadCases = () => fetchMyReturnCases(getStoredToken());
  useEffect(() => {
    loadCases()
      .then((data) => { setCases(data); setLoadState("ready"); })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
        setLoadState("error");
      });
  }, [onSessionExpired]); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => loadCases().then(setIfChanged(setCases)), { enabled: loadState === "ready" && !answering });

  const loadDetail = async (id) => {
    try {
      const detail = await fetchMyReturnCaseById(getStoredToken(), id);
      setDetailCache((prev) => ({ ...prev, [id]: detail }));
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    }
  };
  const toggleThread = (id) => {
    if (openId === id) { setOpenId(null); return; }
    setOpenId(id); setReply("");
    loadDetail(id);
  };
  useEffect(() => { if (startCaseId) { setExpanded(startCaseId); toggleThread(startCaseId); } }, []); // eslint-disable-line react-hooks/exhaustive-deps      // patch-supplier-search-logo: opened from the search

  const submitReply = async (id) => {
    if (!reply.trim()) return;
    setIsSending(true);
    try {
      await replyToReturnCase(getStoredToken(), id, reply.trim());
      await loadDetail(id);
      setReply("");
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSending(false);
    }
  };

  const submitAnswer = async () => {
    const a = answering;
    if (!a || (a.answer === "decline" && a.note.trim().length < 3)) return;
    setIsSending(true); setErrorMessage(null);
    try {
      const updated = await answerMyReturnCase(getStoredToken(), a.id, a.answer, a.note.trim());
      setCases((cur) => cur.map((c) => (c.id === a.id ? { ...c, ...updated } : c)));
      setAnswering(null);
      if (openId === a.id) loadDetail(a.id);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSending(false);
    }
  };

  const statusKeyMap = { awaiting: "awaiting", in_progress: "inProgress", approved: "approved", rejected: "rejected", completed: "completed" };
  const day = (d) => new Date(d).toLocaleDateString(localeOf(lang));
  const photoSrc = (url) => (/^(https?:|data:|blob:)/.test(url) ? url : `${API_BASE_URL}${url}`);
  const waiting = cases.filter((c) => c.canAnswer && !c.supplierAnswer).length;
  const shown = returnsShown(cases, filter, search);      // patch-flags-simple
  const btn = (tone, disabled) => ({
    ...font, height: 38, padding: "0 16px", borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.55 : 1,
    display: "inline-flex", alignItems: "center", gap: 6,
    ...(tone === "green" ? { border: `1px solid ${C.gauge}`, background: C.gauge, color: "#fff" }
      : tone === "red" ? { border: `1px solid ${C.red}`, background: C.redBg, color: C.redInk }
      : tone === "gold" ? { border: `1px solid ${C.signalDark}`, background: C.signal, color: C.onSignal, boxShadow: SHADOW.goldRaised }
      : { border: `1px solid ${C.lineStrong}`, background: "#fff", color: C.ink }),
  });
  const label = { ...font, fontSize: 11, fontWeight: 800, color: C.muted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 };

  return (
    <div>
      <TopBar title={t.returns.title} subtitle={t.returns.subtitle} tabs={{ label: t.returns.title, activeId: tab, onSelect: (id) => { setTab(id); setExpanded(null); },
        tabs: [{ id: "returns", label: tx(lang, "退货", "Returns"), count: loadState === "ready" ? cases.length : undefined }, { id: "replacements", label: tx(lang, "换货", "Replacements"), count: replCount == null ? undefined : replCount }] }} />      {/* patch-supplier-info-tips: two tabs */}
      <ReplacementRequests hidden={tab !== "replacements"} onCount={setReplCount} />
      {tab === "returns" && <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
        {waiting > 0 && !expanded && (
          <div role="status" style={{ ...font, fontSize: 13, fontWeight: 700, color: C.amberInk, background: C.amberBg, border: `1px solid ${C.signalDark}`, borderRadius: 12, padding: "11px 16px" }}>{x.needAnswer(waiting)}</div>
        )}
        {errorMessage && loadState === "ready" && <div role="alert" style={{ ...font, fontSize: 13, color: C.redInk, background: C.redBg, borderRadius: 10, padding: "10px 14px" }}>{errorMessage}</div>}
        {loadState === "loading" && <Card><div style={{ padding: 32, textAlign: "center", fontSize: 13, color: C.muted }}>{x.loading}</div></Card>}
        {loadState === "error" && <Card><div style={{ padding: 32, textAlign: "center", fontSize: 13, color: C.red }}>{errorMessage}</div></Card>}
        {loadState === "ready" && cases.length === 0 && (
          <Card><div style={{ padding: 32, textAlign: "center", fontSize: 13, color: C.muted }}>{x.empty}</div></Card>
        )}
        {loadState === "ready" && cases.length > 0 && !expanded && <ReturnsToolbar cases={cases} filter={filter} setFilter={setFilter} search={search} setSearch={setSearch} />}
        {loadState === "ready" && cases.length > 0 && (
        <div data-testid="returns-table" style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden" }}>
        {!expanded && <ReturnsHeader />}      {/* patch-supplier-more-fixes: a return opens on its own page (the list is hidden, Back returns to it) */}
        {shown.length === 0 && !expanded && <div style={{ ...font, padding: 24, textAlign: "center", fontSize: 13, color: C.muted }}>{tx(lang, "没有符合条件的退货。", "No returns match.")}</div>}
        {shown.map((c) => {
          const open = openId === c.id;
          const detail = detailCache[c.id];
          const statusKey = statusKeyMap[c.status] || c.status;
          const photos = c.photos || [];
          const form = answering && answering.id === c.id ? answering : null;
          const isOpen = expanded === c.id;
          if (expanded && !isOpen) return null;      // patch-supplier-more-fixes
          return (
            <React.Fragment key={c.id}>
            {isOpen ? (
              <div data-testid="return-back" style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", borderBottom: `1px solid ${C.line}`, background: "#fff" }}>
                <button type="button" onClick={() => setExpanded(null)} style={{ ...font, display: "inline-flex", alignItems: "center", gap: 4, border: "none", background: "none", cursor: "pointer", color: C.ink, fontSize: 13.5, fontWeight: 800, padding: 0 }}><ChevronLeft size={18} />{tx(lang, "返回退货列表", "Back to returns")}</button>
                <span style={{ marginInlineStart: "auto" }}><PlateChip small>{c.id}</PlateChip></span>
              </div>
            ) : <ReturnRow c={c} open={false} onToggle={() => { setExpanded(c.id); try { window.scrollTo(0, 0); const pg = document.querySelector("[data-leap-page]"); if (pg && pg.parentElement) pg.parentElement.scrollTop = 0; } catch { /* nothing */ } }} />}
            {isOpen && <div style={{ padding: "8px 12px 14px", background: C.canvas, borderBottom: `1px solid ${C.line}` }}>
            <Card>
              <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <PlateChip small>{c.id}</PlateChip>
                    <span style={{ ...font, fontSize: 12, color: C.muted }}>{t.returns.relatedOrder(c.orderId)} · {x.filed(day(c.createdAt))}</span>
                  </div>
                  <Badge label={t.statusReturn[statusKey] || c.status} statusKey={c.status} />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.4fr)", gap: 18 }}>
                  <div>
                    <div style={label}>{x.part}</div>
                    <div style={{ ...font, fontSize: 14, fontWeight: 800, color: C.ink, lineHeight: 1.45 }}>{(c.items || []).map((i) => `${i.name} × ${i.quantity}`).join("，") || "—"}</div>
                    <div style={{ ...label, marginTop: 14 }}>{c.hubEvidence && !c.reasonCode ? (tx(lang, "原因", "Reason")) : x.reason}</div>
                    <div style={{ ...font, fontSize: 13.5, color: C.ink }}>{c.reasonCode ? x.reasons[c.reasonCode] : c.hubEvidence ? x.hubReason : <TranslatedText text={c.reason} original={c.reasonOriginal} from={c.reasonFrom} lang={lang} />}</div>
                    {c.buyerRequest && <><div style={{ ...label, marginTop: 14 }}>{(SUPPLIER_THREAD_WHO[lang] || SUPPLIER_THREAD_WHO.en).buyerSays}</div><div dir="auto" style={{ ...font, fontSize: 13, color: C.ink, whiteSpace: "pre-line", background: C.amberBg, borderRadius: 10, padding: "8px 10px" }}><TranslatedText text={c.buyerRequest} original={c.buyerRequestOriginal} from={c.buyerRequestFrom} lang={lang} /></div></>}
                  </div>
                  <div>
                    {c.hubEvidence && (
                      <div style={{ background: C.redBg, border: `1px solid ${C.red}`, borderRadius: 12, padding: 12, marginBottom: photos.length > 0 ? 14 : 0 }}>
                        <div style={{ ...label, color: C.redInk }}>{x.hubTitle}{c.hubEvidence.damageType ? ` · ${x.damage[c.hubEvidence.damageType] || c.hubEvidence.damageType}` : ""}</div>
                        {c.hubEvidence.by && <div><HubPerson by={c.hubEvidence.by} /></div>}
                        {c.hubEvidence.photos.length === 0 ? <div style={{ ...font, fontSize: 12.5, color: C.muted }}>{x.hubNoPhotos}</div> : (
                          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                            {c.hubEvidence.photos.map((url, i) => (
                              <button key={i} type="button" onClick={() => setBigPhoto(photoSrc(url))} aria-label={`${x.hubTitle} ${i + 1}`} style={{ padding: 0, border: `1px solid ${C.line}`, borderRadius: 10, overflow: "hidden", width: 104, height: 104, cursor: "zoom-in", background: "#fff" }}>
                                <img src={photoSrc(url)} alt="" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                              </button>
                            ))}
                          </div>
                        )}
                        {c.hubEvidence.notes && <div style={{ ...font, fontSize: 12.5, color: C.ink, marginTop: 10, whiteSpace: "pre-line" }}><b>{x.hubNote}{tx(lang, "：", ": ")}</b>{c.hubEvidence.notes}</div>}
                        {c.hubEvidence.photos.length > 0 && <div style={{ ...font, fontSize: 11.5, color: C.muted, marginTop: 6 }}>{x.photoHint}</div>}
                      </div>
                    )}
                    {(photos.length > 0 || !c.hubEvidence) && <div style={label}>{x.photos}</div>}
                    {photos.length === 0 ? (c.hubEvidence ? null : <div style={{ ...font, fontSize: 12.5, color: C.muted }}>{x.noPhotos}</div>) : (
                      <>
                        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                          {photos.map((url, i) => (
                            <button key={i} type="button" onClick={() => setBigPhoto(photoSrc(url))} aria-label={`${x.photos} ${i + 1}`} style={{ padding: 0, border: `1px solid ${C.line}`, borderRadius: 10, overflow: "hidden", width: 104, height: 104, cursor: "zoom-in", background: C.canvas }}>
                              <img src={photoSrc(url)} alt="" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                            </button>
                          ))}
                        </div>
                        <div style={{ ...font, fontSize: 11.5, color: C.muted, marginTop: 6 }}>{x.photoHint}</div>
                      </>
                    )}
                  </div>
                </div>

                {/* the supplier's answer */}
                {c.hasFault && c.source === "hub" && c.supplierAnswer === "accept" && (
                  <div style={{ ...font, fontSize: 13, fontWeight: 700, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 12, padding: "11px 14px" }}>✓ {(SUPPLIER_THREAD_WHO[lang] || SUPPLIER_THREAD_WHO.en).sentToHub}</div>
                )}
                {c.canAnswer && !c.supplierAnswer && c.askCount > 1 && (
                  <div style={{ ...font, fontSize: 13, fontWeight: 700, color: C.amberInk, background: C.amberBg, borderRadius: 12, padding: "10px 14px" }}>{(SUPPLIER_THREAD_WHO[lang] || SUPPLIER_THREAD_WHO.en).askedAgain(c.askCount)}</div>
                )}
                {c.canAnswer && c.flagSimple ? <HubFlagAnswer c={c} onAnswered={(u) => setCases((cur) => cur.map((y) => (y.id === u.id ? { ...y, ...u } : y)))} /> : c.canAnswer && (form ? (
                  <div style={{ background: C.surfaceHigh, border: `1px solid ${C.line}`, borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ ...font, fontSize: 13, fontWeight: 800, color: form.answer === "accept" ? C.gaugeInk : C.redInk }}>{form.answer === "accept" ? x.accept : x.decline}</div>
                    <div style={{ ...font, fontSize: 12.5, color: C.muted }}>{form.answer === "accept" ? x.acceptNote : x.declineWhy}</div>
                    <textarea value={form.note} onChange={(e) => setAnswering({ ...form, note: e.target.value })} placeholder={form.answer === "decline" ? x.declinePh : ""} maxLength={1000} style={{ ...inputStyle, height: 70, resize: "vertical" }} />
                    <div style={{ display: "flex", gap: 8 }}>
                      <button type="button" disabled={isSending} onClick={() => setAnswering(null)} style={btn()}>{x.cancel}</button>
                      <button type="button" disabled={isSending || (form.answer === "decline" && form.note.trim().length < 3)} onClick={submitAnswer} style={btn("gold", isSending || (form.answer === "decline" && form.note.trim().length < 3))}>{x.send}</button>
                    </div>
                  </div>
                ) : c.supplierAnswer ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", background: c.supplierAnswer === "accept" ? C.gaugeBg : C.redBg, borderRadius: 12, padding: "11px 14px" }}>
                    <div style={{ ...font, fontSize: 13, color: c.supplierAnswer === "accept" ? C.gaugeInk : C.redInk, flex: 1, minWidth: 200 }}>
                      <b>{x.yourAnswer}: {c.supplierAnswer === "accept" ? x.accepted : x.declined}</b>{c.supplierAnswerNote ? ` · ${c.supplierAnswerNote}` : ""}
                      <div style={{ fontSize: 11.5, opacity: 0.85, marginTop: 2 }}>{x.decidedNote}</div>
                    </div>
                    <button type="button" onClick={() => setAnswering({ id: c.id, answer: c.supplierAnswer, note: c.supplierAnswerNote || "" })} style={btn()}>{x.change}</button>
                  </div>
                ) : (
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", borderTop: `1px solid ${C.line}`, paddingTop: 14 }}>
                    <div style={{ ...font, fontSize: 13, fontWeight: 700, color: C.ink, flex: 1, minWidth: 220 }}>{x.question}</div>
                    <button type="button" onClick={() => setAnswering({ id: c.id, answer: "accept", note: "" })} style={btn("green")}>✓ {x.accept}</button>
                    <button type="button" onClick={() => setAnswering({ id: c.id, answer: "decline", note: "" })} style={btn("red")}>✕ {x.decline}</button>
                  </div>
                ))}

                {/* what Leap decided */}
                {(c.status === "approved" || c.status === "completed") && c.sendBack !== null && (
                  <div style={{ ...font, fontSize: 12.5, color: C.ink, background: C.canvas, borderRadius: 10, padding: "10px 12px", lineHeight: 1.5 }}>
                    {c.costBearer === "leap" ? <>{c.sendBack ? x.outcomeBack.split(/。|\. /)[0] : x.outcomeKeep.split(/。|\. /)[0]}{tx(lang, "。", ". ")}{(SUPPLIER_THREAD_WHO[lang] || SUPPLIER_THREAD_WHO.en).leapPays}</> : (c.sendBack ? x.outcomeBack : x.outcomeKeep)}
                    {c.receivedAt && <div style={{ marginTop: 4, fontWeight: 700 }}>{c.receivedCondition === "good" ? x.receivedGood : x.receivedDamaged}</div>}
                  </div>
                )}
                {c.status === "rejected" && <div style={{ ...font, fontSize: 12.5, color: C.ink, background: C.canvas, borderRadius: 10, padding: "10px 12px" }}>{x.rejectedNote}</div>}
                {c.flagSimple && c.hasFault && <div style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 10, padding: "10px 12px" }}>✓ {tx(lang, "平台已决定：详情见下方与平台的对话。", "Leap has decided: see the conversation below.")}</div>}

                {/* the conversation with Leap */}
                <div>
                  <button type="button" onClick={() => toggleThread(c.id)} style={{ ...font, background: "none", border: "none", padding: 0, color: C.navy, fontSize: 12.5, fontWeight: 800, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 }}>{open ? x.closeThread : x.openThread}</button>
                  {open && (
                    <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 10 }}>
                      <div style={{ background: C.canvas, borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                        <div style={label}>{x.thread}</div>
                        {!detail && <div style={{ ...font, fontSize: 12, color: C.muted }}>{x.loading}</div>}
                        {detail && detail.messages.length === 0 && <div style={{ ...font, fontSize: 12, color: C.muted }}>{x.noMessages}</div>}
                        {detail && detail.messages.map((m, i) => (
                          <div key={i} style={{ ...font, fontSize: 12.5, color: C.ink, whiteSpace: "pre-line", background: msgColor(m.senderRole).bg, color: msgColor(m.senderRole).fg, border: "none", borderRadius: 8, padding: "8px 10px" }}>
                            <div style={{ fontSize: 10.5, fontWeight: 800, color: msgColor(m.senderRole).sub, marginBottom: 2 }}>{(SUPPLIER_THREAD_WHO[lang] || SUPPLIER_THREAD_WHO.en)[m.senderRole] || x.leap} · {new Date(m.createdAt).toLocaleString(localeOf(lang))}</div>
                            <TranslatedText text={m.message} original={m.originalMessage} from={m.translatedFrom} lang={lang} />
                          </div>
                        ))}
                      </div>
                      {c.status !== "completed" && (
                        <>
                          <textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t.returns.replyPlaceholder} style={{ ...inputStyle, height: 70, resize: "none" }} />
                          <div><button type="button" disabled={isSending || !reply.trim()} onClick={() => submitReply(c.id)} style={btn("gold", isSending || !reply.trim())}>{t.returns.submitReply}</button></div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </Card>
            </div>}
            </React.Fragment>
          );
        })}
        </div>
        )}
      </div>}
      {bigPhoto && (
        <div onClick={() => setBigPhoto(null)} role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(7,32,47,0.8)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, padding: 24, cursor: "zoom-out" }}>
          <img src={bigPhoto} alt="" style={{ maxWidth: "92vw", maxHeight: "88vh", borderRadius: 12, boxShadow: "0 20px 50px rgba(0,0,0,0.4)", background: "#fff" }} />
        </div>
      )}
    </div>
  );
}

// Real notifications -- triggered by real order changes and message/
// ticket replies (see services/api/src/modules/notifications/ for the
// 4 real trigger points). Was previously a genuinely dead Bell icon in
// TopBar (no data, no click handler) plus unused leftover mock
// "notifications" translation strings from the original prototype,
// never actually rendered anywhere real.
// patch-notification-links: onOpenLink(n) opens the place the notification is about (its order, return, product, settings tab...).
function SupplierNotificationsPage({ onRefreshBadge, onOpenLink }) {
  const { t } = useLang();
  const font = useBodyFont();
  const [notifications, setNotifications] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  const load = () => {
    fetchMyNotifications(getStoredToken())
      .then(setNotifications)
      .catch((err) => setErrorMessage(err.message));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => fetchMyNotifications(getStoredToken()).then(setIfChanged(setNotifications)));

  const markAllRead = async () => {
    try {
      await markAllNotificationsRead(getStoredToken());
      load();
      onRefreshBadge();
    } catch (err) {
      setErrorMessage(err.message);
    }
  };

  const openNotification = async (n) => {
    if (!n.isRead) {
      try {
        await markNotificationRead(getStoredToken(), n.id);
        onRefreshBadge();
      } catch (err) {
        setErrorMessage(err.message);
      }
    }
    // patch-notification-links: then go to what it is about (a notification with no place stays here)
    if (onOpenLink && onOpenLink(n)) return;
    load();
  };

  const hasUnread = (notifications || []).some((n) => !n.isRead);

  return (
    <div>
      <TopBar title={t.notifications.title} />
      <div style={{ padding: 24 }}>
        {errorMessage && <div style={{ ...font, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10, marginBottom: 16 }}>{t.notifications.couldNotLoad}{errorMessage}</div>}
        {hasUnread && (
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
            <button onClick={markAllRead} style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.torque, background: "none", border: "none", cursor: "pointer" }}>
              {t.notifications.markAllRead}
            </button>
          </div>
        )}
        <Card>
          <div style={{ padding: 6 }}>
            {notifications === null && !errorMessage && <div style={{ ...font, fontSize: 13, color: C.muted, padding: 20 }}>...</div>}
            {notifications !== null && notifications.length === 0 && (
              <div style={{ ...font, fontSize: 13, color: C.muted, padding: 20, textAlign: "center" }}>{t.notifications.noNotificationsYet}</div>
            )}
            {notifications !== null && notifications.map((n, i) => (
              <div
                key={n.id}
                data-testid="supplier-notification"
                role="button" tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openNotification(n); } }}      // patch-notification-links
                onClick={() => openNotification(n)}
                style={{
                  display: "flex", alignItems: "flex-start", gap: 10, padding: "14px 12px",
                  borderBottom: i < notifications.length - 1 ? `1px solid ${C.line}` : "none", cursor: "pointer",
                }}
              >
                <Bell size={16} color={n.isRead ? C.muted : C.signalText} style={{ marginTop: 2, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ ...font, fontSize: 13, fontWeight: n.isRead ? 500 : 700, color: C.ink }}>{n.title}</div>
                  <div style={{ ...font, fontSize: 12, color: C.muted, marginTop: 2 }}>{n.body}</div>
                </div>
                <span style={{ ...font, fontSize: 10.5, color: C.muted, whiteSpace: "nowrap" }}>{new Date(n.createdAt).toLocaleDateString(uiLocale())}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

// patch-supplier-messages-chat: texts, avatar and time labels for the phone-style Messages page
const MSG_CHAT_TEXT = {
  zh: { conversations: "对话", team: "Leap 平台团队", teamSub: "Leap 团队会用中文回复您", you: "我", noneYet: "还没有对话", returnsNote: "退货的消息在每个退货案例中。", today: "今天", yesterday: "昨天", sent: "已发送", send: "发送" },
  en: { conversations: "Conversations", team: "Leap platform team", teamSub: "The Leap team replies here in your language", you: "You", noneYet: "Start a conversation", returnsNote: "Messages about a return are inside each return case.", today: "Today", yesterday: "Yesterday", sent: "Sent", send: "Send" },
  tr: { conversations: "Sohbetler", team: "Leap platform ekibi", teamSub: "Leap ekibi size burada kendi dilinizde yanıt verir", you: "Siz", noneYet: "Bir sohbet başlatın", returnsNote: "İadelerle ilgili mesajlar her iade dosyasının içindedir.", today: "Bugün", yesterday: "Dün", sent: "Gönderildi", send: "Gönder" },
  ar: { conversations: "المحادثات", team: "فريق منصة Leap", teamSub: "يرد عليك فريق Leap هنا بلغتك", you: "أنت", noneYet: "ابدأ محادثة", returnsNote: "رسائل المرتجعات موجودة داخل كل حالة إرجاع.", today: "اليوم", yesterday: "أمس", sent: "تم الإرسال", send: "إرسال" },
};
function MsgAvatar() {
  return (
    <span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: "50%", flexShrink: 0, background: C.signal, color: C.onSignal, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 16, border: "2px solid #fff" }}>L</span>
  );
}
const msgDate = (v) => { const d = v ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
function msgTime(v, lang) {
  const d = msgDate(v);
  return d ? d.toLocaleTimeString(localeOf(lang), { hour: "2-digit", minute: "2-digit" }) : "";
}
function msgDay(v, lang, mc) {
  const d = msgDate(v);
  if (!d) return null;
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(new Date()) - start(d)) / 86400000);
  if (diff === 0) return mc.today;
  if (diff === 1) return mc.yesterday;
  return d.toLocaleDateString(localeOf(lang), { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}

function MessagesPage() {
  const { t, lang } = useLang();
  const font = useBodyFont();
  const { onSessionExpired } = useSupplier();
  const [messages, setMessages] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  // Per-message "show original instead of the translation" toggle --
  // auto-translation isn't perfect, either side should be able to see
  // the real original text on demand, not just trust a translation
  // blindly (same principle as Moderation showing a supplier's real
  // Chinese original alongside the reviewed English translation).
  const [showOriginalFor, setShowOriginalFor] = useState({});
  // patch-supplier-messages-chat: keep the newest message in view (only when a message is added)
  const msgBodyRef = useRef(null);
  const msgCount = messages ? messages.length : 0;
  useEffect(() => { const el = msgBodyRef.current; if (el) el.scrollTop = el.scrollHeight; }, [msgCount]);

  // Real, silent load -- used by both the very first load and every
  // background poll below. showErrors is false for a background poll:
  // a real transient failure there shouldn't blank out an already-
  // loaded thread with an error message, only a real, user-initiated
  // load (the very first one) should ever show one.
  const load = (showErrors = true) => {
    fetchMyMessages(getStoredToken())
      .then(setMessages)
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        if (showErrors) setErrorMessage(err.message);
      });
  };

  // Real auto-refresh (new) -- mirrors the exact same proven pattern
  // just built for mobile's own ticket/return message threads (the
  // identical real gap: a supplier previously had to manually
  // navigate away and back to see whether an admin had replied yet).
  // Polls every 20s while this page is mounted.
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
      await sendMyMessage(getStoredToken(), input.trim());
      setInput("");
      load(); // real refetch -- shows the real stored message, including its real translation status
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSending(false);
    }
  };

  // patch-supplier-messages-chat: a phone-style chat (460px) with the conversations list beside it
  const mc = MSG_CHAT_TEXT[lang] || MSG_CHAT_TEXT.en;
  const list = messages || [];
  const last = list.length ? list[list.length - 1] : null;
  const lastText = last ? (last.senderRole === "supplier" ? last.originalText : (last.translatedText || last.originalText)) : mc.noneYet;
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <TopBar title={t.messages.title} subtitle={t.messages.subtitle} />
      <div data-msg-chat style={{ flex: 1, minHeight: 0, padding: 24, display: "flex", gap: 18, alignItems: "stretch", flexWrap: "wrap", alignContent: "flex-start" }}>
        <div data-msg-list style={{ ...font, width: 300, flexShrink: 0, background: C.card, border: `1px solid ${C.line}`, borderRadius: 18, overflow: "hidden", alignSelf: "flex-start" }}>
          <div style={{ padding: "14px 16px", fontSize: 14, fontWeight: 800, color: C.navy, borderBottom: `1px solid ${C.line}` }}>{mc.conversations}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: "#EEF3F7", borderInlineStart: `4px solid ${C.signal}` }}>
            <MsgAvatar />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: C.navy }}>{mc.team}</span>
                {last && <span style={{ fontSize: 11, color: C.muted, flexShrink: 0 }}>{msgTime(last.createdAt, lang)}</span>}
              </div>
              <div dir="auto" style={{ fontSize: 12, color: C.muted, textAlign: "start", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{last ? `${last.senderRole === "supplier" ? mc.you : "Leap"}: ${lastText}` : lastText}</div>
            </div>
          </div>
          <div style={{ padding: "12px 16px", fontSize: 11.5, color: C.muted, lineHeight: 1.5, borderTop: `1px dashed ${C.line}` }}>{mc.returnsNote}</div>
        </div>

        <div data-msg-phone style={{ ...font, width: 460, maxWidth: "100%", height: "calc(100vh - 170px)", minHeight: 420, display: "flex", flexDirection: "column", borderRadius: 22, overflow: "hidden", border: `1px solid ${C.line}`, boxShadow: "0 10px 30px rgba(11,49,70,0.12)", background: "#EEF2F5" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff" }}>
            <MsgAvatar />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 800 }}>{mc.team}</div>
              <div style={{ fontSize: 11.5, color: C.onNavyMuted }}>{mc.teamSub}</div>
            </div>
          </div>

          <div ref={msgBodyRef} style={{ flex: 1, overflowY: "auto", padding: "14px 14px 8px", display: "flex", flexDirection: "column", gap: 6 }}>
            {errorMessage && <div style={{ fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10 }}>{t.messages.couldNotLoad}{errorMessage}</div>}
            {messages === null && !errorMessage && <div style={{ fontSize: 13, color: C.muted, textAlign: "center", marginTop: 20 }}>{t.messages.loading}</div>}
            {messages !== null && messages.length === 0 && <div style={{ fontSize: 13, color: C.muted, textAlign: "center", marginTop: 20 }}>{t.messages.noMessagesYet}</div>}
            {list.map((m, i) => {
              const isMe = m.senderRole === "supplier";
              // The supplier's own messages show their own original text; the team's show the translation (original on demand).
              const defaultText = isMe ? m.originalText : (m.translatedText || m.originalText);
              const showingOriginal = showOriginalFor[m.id] || false;
              const displayText = (!isMe && showingOriginal) ? m.originalText : defaultText;
              const canToggle = !isMe && m.translationStatus === "success";
              const day = msgDay(m.createdAt, lang, mc);
              const prevDay = i > 0 ? msgDay(list[i - 1].createdAt, lang, mc) : null;
              return (
                <React.Fragment key={m.id}>
                  {day && day !== prevDay && (
                    <div style={{ alignSelf: "center", fontSize: 11, fontWeight: 700, color: C.muted, background: "rgba(255,255,255,0.8)", borderRadius: 10, padding: "3px 10px", margin: "6px 0" }}>{day}</div>
                  )}
                  <div style={{ alignSelf: isMe ? "flex-end" : "flex-start", maxWidth: "78%" }}>
                    <div style={{ fontSize: 13, padding: "8px 12px 6px", lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word",
                      background: isMe ? C.navy : "#fff", color: isMe ? "#fff" : C.ink,
                      borderRadius: 16, [isMe ? "borderEndEndRadius" : "borderEndStartRadius"]: 4,
                      boxShadow: isMe ? "none" : "0 1px 2px rgba(11,49,70,0.08)" }}>
                      <span dir="auto" style={{ display: "block" }}>{displayText}</span>
                      <div style={{ fontSize: 10, marginTop: 2, textAlign: "end", color: isMe ? C.onNavyMuted : C.muted, display: "flex", gap: 4, justifyContent: "flex-end", alignItems: "center" }}>
                        <span>{msgTime(m.createdAt, lang)}</span>
                        {isMe && <span aria-label={mc.sent} title={mc.sent} style={{ color: C.signal, fontWeight: 800 }}>✓</span>}
                      </div>
                    </div>
                    {!isMe && m.translationStatus === "unavailable" && (
                      <div style={{ fontSize: 10.5, color: C.muted, marginTop: 3 }}>{t.messages.translationUnavailable}</div>
                    )}
                    {canToggle && (
                      <button
                        onClick={() => setShowOriginalFor((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                        style={{ ...font, fontSize: 10.5, color: C.torque, background: "none", border: "none", cursor: "pointer", padding: 0, marginTop: 3 }}
                      >
                        {showingOriginal ? t.messages.showTranslation : t.messages.showOriginal}
                      </button>
                    )}
                  </div>
                </React.Fragment>
              );
            })}
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "flex-end", padding: "10px 12px", background: "#fff", borderTop: `1px solid ${C.line}` }}>
            <textarea value={input} rows={1} onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
              placeholder={t.messages.inputPlaceholder}
              style={{ ...font, flex: 1, resize: "none", maxHeight: 110, border: `1px solid ${C.line}`, borderRadius: 20, padding: "10px 16px", fontSize: 13, outline: "none", background: "#F6F8FA", lineHeight: 1.4 }} />
            <button onClick={send} disabled={isSending || !input.trim()} aria-label={mc.send} title={mc.send}
              style={{ width: 40, height: 40, flexShrink: 0, borderRadius: "50%", background: (isSending || !input.trim()) ? "#D1D5DB" : C.signal, border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: (isSending || !input.trim()) ? "default" : "pointer" }}>
              <span style={{ display: "inline-flex", transform: isRtl(lang) ? "scaleX(-1)" : "none" }}><Send size={15} color={C.onSignal} /></span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
// patch-finance-navy: the Finance page's boxes and title bars in the portal's navy
const FIN_NAVY_CSS = "[data-finance-navy] thead th{background:#EEF3F7!important;color:#1F5574!important;border-bottom:1px solid #D9E3EB!important}";
// patch-supplier-more-fixes: editing a saved payout account: a window on a computer or tablet, a full page on a phone. The first account (none saved yet)
// is still filled in inside the card.
function PayoutEditShell({ windowed, onClose, children }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const screen = useScreen();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!windowed) return undefined;
    const key = (e) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [windowed]);
  if (!windowed) return children;
  const title = tx(lang, "编辑收款账户", "Edit payout account");
  const phone = screen === "phone";
  return createPortal(
    <div data-testid="payout-edit-window" data-payout-edit={phone ? "phone" : "window"} role="dialog" aria-modal="true" aria-label={title}
      onMouseDown={(e) => { if (!phone && e.target === e.currentTarget) onClose(); }}
      style={phone ? { ...font, position: "fixed", inset: 0, zIndex: 1200, background: C.canvas, display: "flex", flexDirection: "column", color: C.ink }
        : { ...font, position: "fixed", inset: 0, zIndex: 1200, background: "rgba(7,32,47,0.45)", display: "grid", placeItems: "center", padding: 16, color: C.ink }}>
      <style>{"[data-payout-edit] input, [data-payout-edit] select { min-height: 40px; box-sizing: border-box; } [data-payout-edit=phone] input, [data-payout-edit=phone] select { font-size: 16px !important; min-height: 44px; }"}</style>
      <div style={phone ? { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 } : { width: 560, maxWidth: "100%", maxHeight: "calc(100vh - 32px)", display: "flex", flexDirection: "column", background: "#fff", borderRadius: 16, overflow: "hidden", boxShadow: "0 24px 60px rgba(0,0,0,0.35)" }}>
        {phone ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 12px", background: "#fff", borderBottom: `1px solid ${C.line}` }}>
            <button type="button" aria-label={tx(lang, "返回", "Back")} onClick={onClose} style={{ width: 36, height: 36, border: "none", background: "none", display: "grid", placeItems: "center", cursor: "pointer", padding: 0 }}><ChevronLeft size={22} color={C.ink} /></button>
            <b style={{ fontSize: 18, fontWeight: 900 }}>{title}</b>
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 18px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff" }}>
            <b style={{ fontSize: 16 }}>{title}</b>
            <button type="button" aria-label={tx(lang, "关闭", "Close")} onClick={onClose} style={{ border: "none", background: "none", cursor: "pointer", display: "grid", placeItems: "center", padding: 0 }}><X size={18} color="#fff" /></button>
          </div>
        )}
        <div style={phone ? { flex: 1, overflowY: "auto", margin: 12, padding: 16, background: "#fff", borderRadius: 14, alignSelf: "stretch" } : { padding: 18, overflowY: "auto" }}>{children}</div>
      </div>
    </div>,
    document.body
  );
}

function FinanceKpi({ navy = false, label, value, sub, icon: Icon, tone = null }) {
  const font = useBodyFont();
  return (
    <div data-testid="finance-kpi" style={{ ...font, minWidth: 0, borderRadius: 14, padding: "14px 16px", borderTop: `4px solid ${navy ? C.signal : C.navy}`, background: navy ? `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})` : "#fff", color: navy ? "#fff" : C.ink, boxShadow: navy ? "0 3px 6px rgba(11,49,70,0.2), 0 10px 24px rgba(11,49,70,0.18)" : "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.06)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: navy ? C.onNavyMuted : C.muted }}>{label}</span>
        {Icon && <span aria-hidden="true" style={{ width: 28, height: 28, borderRadius: 8, background: navy ? "rgba(249,179,23,0.16)" : C.navy, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon size={15} color={C.signal} /></span>}
      </div>
      <div style={{ fontSize: 24, fontWeight: 900, margin: "6px 0 2px", color: navy ? "#fff" : tone || C.navy, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{value}</div>
      <div style={{ fontSize: 12, color: navy ? C.onNavyMuted : C.muted }}>{sub}</div>
    </div>
  );
}
function FinanceCardHead({ title }) {
  const font = useBodyFont();
  return (
    <div style={{ ...font, display: "flex", alignItems: "center", gap: 10, padding: "13px 18px", borderRadius: "14px 14px 0 0", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff", fontSize: 14.5, fontWeight: 800 }}>
      <span aria-hidden="true" style={{ width: 4, height: 18, borderRadius: 2, background: C.signal }} />{title}
    </div>
  );
}

function FinancePage({ focusPayout = false } = {}) {
  const { t, lang } = useLang();
  const { onSessionExpired } = useSupplier();
  const fi = t.finance;

  // Real supplier payout method (migration 034) -- replaces what was
  // previously entirely fake, hardcoded placeholder text here ("China
  // Construction Bank •••• 8842", a made-up account holder name never
  // connected to anything real).
  const [payoutMethod, setPayoutMethod] = useState(undefined); // undefined = loading, null = none on file yet
  const [isEditing, setIsEditing] = useState(false);
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [cn, setCn] = useState(pickCn(null));      // patch-china-payouts: the Chinese bank details and the Alipay
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  // The supplier's real money figures (ready to be paid, in return window, paid so far,
  // commission rates, payout history). undefined = loading.
  const [finance, setFinance] = useState(undefined);
  const [financeError, setFinanceError] = useState(null);
  useEffect(() => {
    fetchMyFinance(getStoredToken())
      .then(setFinance)
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setFinanceError(err.message);
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => fetchMyFinance(getStoredToken()).then(setIfChanged(setFinance)));
  // patch-banner-links: opened from the banner's "Payout account" step: the payout account card is brought into view once the page has loaded
  useEffect(() => {
    if (!focusPayout || finance === undefined || payoutMethod === undefined) return;
    const row = document.querySelector('[data-testid="finance-payouts-row"]');
    if (row) row.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusPayout, finance, payoutMethod]);

  useEffect(() => {
    fetchMyPayoutMethod(getStoredToken())
      .then((result) => {
        setPayoutMethod(result);
        if (result) {
          setBankName(result.bankName);
          setAccountNumber(result.accountNumber);
          setAccountHolderName(result.accountHolderName);
          setCn(pickCn(result));      // patch-china-payouts
        } else {
          setIsEditing(true); // no real payout method yet -- go straight to the real form
        }
      })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setErrorMessage(err.message);
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async () => {
    if (!bankName.trim() || !accountNumber.trim() || !accountHolderName.trim()) {
      setErrorMessage(tx(lang, "请填写所有字段", "Please fill in every field."));
      return;
    }
    if (isChinaSupplier()) { const miss = cnMissing(cn, lang); if (miss) { setErrorMessage(miss); return; } }      // patch-china-payouts
    setIsSaving(true);
    setErrorMessage(null);
    try {
      const result = await updateMyPayoutMethod(getStoredToken(), {
        bankName: bankName.trim(), accountNumber: accountNumber.trim(), accountHolderName: accountHolderName.trim(),
        ...(isChinaSupplier() || cn.alipayAccount ? cn : {}),      // patch-china-payouts
      });
      setPayoutMethod(result);
      setIsEditing(false);
      // patch-supplier-lock: a change waits for Leap: the account in use stays (the form goes back to it)
      if (result) { setBankName(result.bankName); setAccountNumber(result.accountNumber); setAccountHolderName(result.accountHolderName); setCn(pickCn(result)); }
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setErrorMessage(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // patch-supplier-lock (migration 174): a change of payout account waits for Leap; payouts go to the account in use until then
  const bsay = (zh, en, trS, arS) => (lang === "tr" ? trS : lang === "ar" ? arS : tx(lang, zh, en));
  const [cancellingBank, setCancellingBank] = useState(false);
  const cancelBankChange = async () => {
    setCancellingBank(true); setErrorMessage(null);
    try {
      const r = await fetch(`${API_BASE_URL}/supplier-changes/me/bank`, { method: "DELETE", headers: { Authorization: `Bearer ${getStoredToken()}` } });
      const body = await r.json().catch(() => ({}));
      if (r.status === 401) return onSessionExpired();
      if (!r.ok) throw new Error(body.error || `Error ${r.status}`);
      setPayoutMethod(body);
    } catch (err) { setErrorMessage(err.message); } finally { setCancellingBank(false); }
  };
  const bankDay = (at) => (at ? new Date(at).toLocaleDateString(uiLocale(), { day: "numeric", month: "short", year: "numeric" }) : "");

  // Amounts are RMB (¥): the supplier's own price x quantity (Leap's fees are inside the buyer's price, so nothing is taken from it).
  const cny = (n) => `${moneySymbol()}${Number(n).toLocaleString(uiLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;      // patch-supplier-currency: the supplier's currency
  const font = useBodyFont();
  const legacyText = tx(lang, tt`此前以美元 (USD) 记录的结算（不计入上方合计）：$${Number(finance && finance.legacyUsdPaid || 0).toFixed(2)}`, tt`Earlier payouts recorded in US dollars (not included in the total above): $${Number(finance && finance.legacyUsdPaid || 0).toFixed(2)}`);

  // patch-finance-rows: the payout account as the 4th box of the first row (Edit in its corner; the form opens inside the box)
  const accountBox = (
    <div data-testid="finance-payout-account" style={{ background: "#fff", borderRadius: 14, borderTop: `4px solid ${C.navy}`, padding: "14px 16px", boxShadow: "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.06)", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.muted }}>{fi.bankTitle}</span>
        {payoutMethod && !isEditing && (
          <button onClick={() => setIsEditing(true)} style={{ ...font, padding: "4px 10px", borderRadius: 8, border: `1px solid ${C.navy}`, background: C.navy, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>{tx(lang, "编辑", "Edit")}</button>
        )}
      </div>
    <div>
      {payoutMethod === undefined && <div style={{ fontSize: 12.5, color: C.muted }}>{tx(lang, "加载中…", "Loading…")}</div>}
      {payoutMethod !== undefined && !isEditing && payoutMethod && (
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 800, color: C.navy }}><CreditCard size={17} color={C.navySoft} />{payoutMethod.bankName} — {payoutMethod.accountNumber}</div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>{tx(lang, "户名：", "Account holder: ")}{payoutMethod.accountHolderName}</div>
          <ChinaSummary m={payoutMethod} />      {/* patch-china-payouts */}
          {payoutMethod.pending && (      /* patch-supplier-lock */
            <div data-testid="bank-pending" style={{ marginTop: 10, padding: "9px 11px", borderRadius: 9, background: C.amberBg, color: C.amberInk, fontSize: 12, lineHeight: 1.55 }}>
              <b>⏳ {bsay("等待 Leap 审核的新账户", "New account waiting for Leap's approval", "Leap onayı bekleyen yeni hesap", "حساب جديد بانتظار موافقة Leap")}</b>
              <div>{payoutMethod.pending.bankName} — •••• {payoutMethod.pending.accountLast4} · {payoutMethod.pending.accountHolderName}{payoutMethod.pending.alipay ? ` · 支付宝 ${payoutMethod.pending.alipay}` : ""} · {bankDay(payoutMethod.pending.requestedAt)}</div>
              <div>{bsay("审核通过前，结算款仍打入上面的账户。", "Payouts keep going to the account above until it is approved.", "Onaylanana kadar ödemeler yukarıdaki hesaba gönderilir.", "تستمر المدفوعات إلى الحساب أعلاه حتى تتم الموافقة.")}</div>
              <button type="button" onClick={cancelBankChange} disabled={cancellingBank} style={{ marginTop: 6, padding: "4px 10px", borderRadius: 7, border: `1px solid ${C.amberInk}`, background: "#fff", color: C.amberInk, fontSize: 11.5, fontWeight: 800, cursor: "pointer" }}>
                {cancellingBank ? "…" : bsay("撤回申请", "Cancel the request", "Talebi iptal et", "إلغاء الطلب")}
              </button>
            </div>
          )}
          {!payoutMethod.pending && payoutMethod.lastDecision && payoutMethod.lastDecision.status === "rejected" && (
            <div data-testid="bank-rejected" style={{ marginTop: 10, padding: "9px 11px", borderRadius: 9, background: C.redBg, color: C.redInk, fontSize: 12, lineHeight: 1.55 }}>
              <b>✕ {bsay("新账户未通过审核", "The new account was not accepted", "Yeni hesap kabul edilmedi", "لم يتم قبول الحساب الجديد")}</b> ({payoutMethod.lastDecision.bankName} •••• {payoutMethod.lastDecision.accountLast4})
              {payoutMethod.lastDecision.reason && <div>{bsay("原因：", "Reason: ", "Neden: ", "السبب: ")}{payoutMethod.lastDecision.reason}</div>}
            </div>
          )}
        </div>
      )}
      {payoutMethod !== undefined && isEditing && (
        <PayoutEditShell windowed={Boolean(payoutMethod)} onClose={() => { setIsEditing(false); setBankName(payoutMethod.bankName); setAccountNumber(payoutMethod.accountNumber); setAccountHolderName(payoutMethod.accountHolderName); setCn(pickCn(payoutMethod)); setErrorMessage(null); }}>      {/* patch-supplier-more-fixes: editing a saved account opens its own window */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: "100%" }}>
          <div style={{ fontSize: 11.5, color: C.muted }}>
            {tx(lang, "请输入用于接收付款的银行账户信息。", "Enter the bank account details payouts should be sent to.")}
            {payoutMethod && <span style={{ display: "block", marginTop: 4, color: C.amberInk, fontWeight: 700 }}>🔒 {bsay("更改账户需要 Leap 审核；在此之前结算款仍打入当前账户，我们也会发邮件通知您。", "A new account is checked by Leap first: until then payouts go to the current account, and we email you about it.", "Yeni hesap önce Leap tarafından kontrol edilir: o zamana kadar ödemeler mevcut hesaba gider ve size e-posta göndeririz.", "يُراجع الحساب الجديد من Leap أولاً: حتى ذلك الحين تُحوَّل المدفوعات إلى الحساب الحالي، وسنرسل لك بريداً بذلك.")}</span>}      {/* patch-supplier-lock */}
          </div>
          <input placeholder={tx(lang, "银行名称", "Bank name")} value={bankName} onChange={(e) => setBankName(e.target.value)}
            style={{ padding: "8px 11px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 13 }} />
          <input placeholder={tx(lang, "账号", "Account number")} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)}
            style={{ padding: "8px 11px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 13 }} />
          <input placeholder={tx(lang, "账户持有人姓名", "Account holder name")} value={accountHolderName} onChange={(e) => setAccountHolderName(e.target.value)}
            style={{ padding: "8px 11px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 13 }} />
          {isChinaSupplier() && <ChinaFields value={cn} onChange={setCn} />}      {/* patch-china-payouts */}
          {errorMessage && <div style={{ fontSize: 12, color: C.red }}>{errorMessage}</div>}
          <div style={{ display: "flex", gap: 8 }}>
            <button
              disabled={isSaving}
              onClick={handleSave}
              style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: isSaving ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 700, cursor: isSaving ? "default" : "pointer" }}
            >{isSaving ? "…" : (tx(lang, "保存", "Save"))}</button>
            {payoutMethod && (
              <button
                onClick={() => { setIsEditing(false); setBankName(payoutMethod.bankName); setAccountNumber(payoutMethod.accountNumber); setAccountHolderName(payoutMethod.accountHolderName); setCn(pickCn(payoutMethod)); setErrorMessage(null); }}
                style={{ padding: "8px 16px", borderRadius: 8, border: `1px solid ${C.line}`, background: "none", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}
              >{tx(lang, "取消", "Cancel")}</button>
            )}
          </div>
        </div>
        </PayoutEditShell>
      )}
    </div>
    </div>
  );

  return (
    <div data-finance-navy="">
      <style>{FIN_NAVY_CSS}</style>
      <TopBar title={fi.title} subtitle={finance ? fi.subtitle(finance.returnWindowDays) : ""} />
      <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
        <PayoutReceipts />      {/* patch-china-payouts: paid by bank transfer or Alipay, with the reference and the receipt */}
        {financeError && (
          <div style={{ ...font, fontSize: 12.5, color: C.red, background: C.redBg, borderRadius: 8, padding: 12 }}>{fi.loadError}{financeError}</div>
        )}
        {finance === undefined && !financeError && <div style={{ ...font, fontSize: 13, color: C.muted }}>{tx(lang, "加载中…", "Loading…")}</div>}
        {finance && (
          <>
            {/* migration 122: the supplier's own payment terms decide when an order is paid */}
            {finance.paymentTerm && fi.terms[finance.paymentTerm] && (
              <div data-testid="payment-terms-banner" style={{ ...font, display: "flex", alignItems: "center", gap: 10, background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff", borderRadius: 10, padding: "9px 14px", fontSize: 13, fontWeight: 700 }}><span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: 8, background: "rgba(249,179,23,0.18)", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Wallet size={14} color={C.signal} /></span>{fi.termBanner(fi.terms[finance.paymentTerm](finance.paymentTermDays))}</div>
            )}
            <div data-testid="finance-kpi-row" style={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: "minmax(0, 1fr)", gap: 16, alignItems: "stretch" }}>      {/* patch-finance-rows: one row, the same height */}
              <FinanceKpi navy label={fi.kpiReady} value={cny(finance.readyToPay.amount)} sub={fi.kpiReadySub(finance.readyToPay.orderCount)} icon={Wallet} accent={C.torque} />
              {finance.toRecover && finance.toRecover.amount > 0 && <FinanceKpi label={fi.kpiRecover} value={`− ${cny(finance.toRecover.amount)}`} sub={fi.kpiRecoverSub(finance.toRecover.count)} icon={RotateCcw} accent={C.red} tone={C.red} />}
              <FinanceKpi label={fi.kpiWaiting} value={cny(finance.inReturnWindow.amount)} sub={fi.kpiWaitingSub(finance.inReturnWindow.orderCount, finance.returnWindowDays, finance.inReturnWindow.nextDueAt ? new Date(finance.inReturnWindow.nextDueAt).toLocaleDateString(uiLocale()) : null)} icon={RotateCcw} accent={C.amber} />
              <FinanceKpi label={fi.kpiPaid} value={cny(finance.totalPaid)} sub={fi.kpiPaidSub(finance.lastPayout ? new Date(finance.lastPayout.paidAt).toLocaleDateString(uiLocale()) : null)} icon={Check} accent={C.gauge} />
              {accountBox}
            </div>
            {finance.legacyUsdPaid > 0 && <div data-testid="legacy-usd-note" style={{ ...font, fontSize: 12, color: C.muted }}>{legacyText}</div>}
            {/* Payments Leap released for a fault that happened in ITS care (migration 097): why "ready to pay" can include more than delivered orders. */}
            {finance.readyToPay.adjustments && finance.readyToPay.adjustments.length > 0 && (
              <Card title={fi.adjTitle}>
                <div style={{ ...font, padding: "12px 16px", fontSize: 12.5, color: C.muted }}>{fi.adjIntro}</div>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <tbody>
                    {finance.readyToPay.adjustments.map((a, i) => (
                      <tr key={`${a.orderId}-${a.kind}-${i}`}>
                        <Td style={{ fontWeight: 600 }}>{a.orderId}</Td>
                        <Td>{a.kind === "original_order" ? fi.adjOriginal : fi.adjShipping}</Td>
                        <Td align="right">{cny(a.amount)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </>
        )}
        {/* patch-finance-rows: the second row: the orders and the payout history side by side, the same height (they stack on a narrow window) */}
        <div data-testid="finance-payouts-row" style={{ display: "flex", gap: 16, alignItems: "stretch", flexWrap: "wrap" }}>
        {finance && (
          <>
                {Array.isArray(finance.orders) && finance.orders.length > 0 && (
                  <div style={{ flex: "3 1 480px", minWidth: 0, display: "flex", flexDirection: "column" }}>
                  <Card style={{ flex: 1 }}>
                    <FinanceCardHead title={fi.ordersTitle} />
                    <table data-testid="finance-orders" data-fin-list="orders" style={{ width: "100%", borderCollapse: "collapse" }}>
                      <thead><tr><Th>{fi.thOrder}</Th><Th>{fi.thState}</Th><Th>{fi.thDue}</Th><Th align="right">{fi.thAmount}</Th></tr></thead>
                      <tbody>
                        {finance.orders.map((o) => (
                          <tr key={o.subOrderId}>
                            <Td><span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, fontWeight: 700, background: C.navy, color: "#fff", borderRadius: 6, padding: "3px 8px", borderInlineStart: `3px solid ${C.signal}`, whiteSpace: "nowrap" }}>{o.orderId}</span></Td>
                            <Td><span style={{ fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: "3px 10px", whiteSpace: "nowrap", ...(o.state === "recover" ? { background: "#FBE7E5", color: "#B42318" } : o.state === "owed" ? { background: "#E6F4EA", color: "#1E7A34" } : o.state === "on_hold" ? { background: "#EEF0F3", color: "#4B5563" } : { background: "#FDF3DC", color: "#8A5A12" }) }}>{fi.states[o.state] || o.state}</span></Td>
                            <Td style={{ color: C.muted }}>{o.dueAt ? new Date(o.dueAt).toLocaleDateString(uiLocale()) : "—"}</Td>
                            <Td align="right" style={{ color: o.state === "recover" ? C.red : C.navy, fontWeight: 800 }}>{o.state === "recover" ? `− ${cny(o.amount)}` : cny(o.amount)}</Td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Card>
                  </div>
                )}
          </>
        )}
        {finance && (
          <div style={{ flex: "2 1 360px", minWidth: 0, display: "flex", flexDirection: "column" }}>
            <Card style={{ flex: 1 }}>
              <FinanceCardHead title={fi.recordsTitle} />
              {finance.payouts.length === 0 ? (
                <div style={{ ...font, padding: 22, fontSize: 13, color: C.muted, textAlign: "center" }}>{fi.emptyRecords}</div>
              ) : (
                <table data-fin-list="payouts" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr><Th>{fi.thDate}</Th><Th align="right">{fi.thOrders}</Th><Th align="right">{fi.thPayout}</Th><Th>{fi.thNotes}</Th></tr></thead>
                  <tbody>
                    {finance.payouts.map((p) => (
                      <tr key={p.id}>
                        <Td style={{ fontWeight: 600 }}>{new Date(p.paidAt).toLocaleDateString(uiLocale())}</Td>
                        <Td align="right"><span data-fin-cap="" style={{ display: "none" }}>{fi.thOrders}: </span>{p.orderCount}</Td>
                        <Td align="right" style={{ fontWeight: 700 }}>{p.currencyCode !== "USD" ? cny(p.amount) : `$${Number(p.amount).toFixed(2)} USD`}</Td>
                        <Td style={{ color: C.muted }}>{p.notes || ""}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div style={{ ...font, padding: "10px 16px", fontSize: 11.5, color: C.muted, borderTop: `1px solid ${C.line}` }}>{fi.returnCaseNote}</div>
            </Card>
          </div>
        )}
        </div>
        {!finance && accountBox}
      </div>
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }) {
  const font = useBodyFont();
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <Icon size={15} color={C.muted} />
      <span style={{ ...font, fontSize: 12, color: C.muted, width: 150, flexShrink: 0 }}>{label}</span>
      <span style={{ ...font, fontSize: 13, fontWeight: 600, color: C.ink }}><bdi>{value}</bdi></span>
    </div>
  );
}

// Verification state (suppliers.verification_status) -> the badge color the portal already has.
const VERIFICATION_BADGE = { verified: "active", pending: "pending", more_info: "pending", rejected: "rejected" };

// The supplier's return address (migration 092): where the inspection hub sends a faulty unit back to. One address per
// supplier; saving replaces it. Admin can also correct it from the supplier's page.
function ReturnAddressCard({ showTitle = true, embedded = false }) {      // patch-settings-layout: embedded = at the foot of Company information // showTitle=false: inside its own Settings tab, which already names it
  const { t } = useLang();
  const { onSessionExpired } = useSupplier();
  const font = useBodyFont();
  const inputStyle = useInputStyle();
  const r = t.settings.returnAddress;
  const [saved, setSaved] = useState(undefined); // undefined = loading, null = nothing entered yet
  const [form, setForm] = useState({ contactName: "", phone: "", address: "" });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    fetchMyReturnAddress(getStoredToken())
      .then((data) => {
        const entered = data && data.address ? data : null; // the server sends null when nothing has been entered
        setSaved(entered);
        if (entered) setForm({ contactName: entered.contactName, phone: entered.phone, address: entered.address });
      })
      .catch((err) => {
        if (err instanceof SessionExpiredError) return onSessionExpired();
        setError(`${r.loadError}${err.message}`);
        setSaved(null);
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setJustSaved(false); };
  const save = async () => {
    if (!form.contactName.trim() || !form.phone.trim() || !form.address.trim()) { setError(r.errRequired); return; }
    setSaving(true);
    setError(null);
    try {
      const result = await saveMyReturnAddress(getStoredToken(), form);
      setSaved(result);
      setForm({ contactName: result.contactName, phone: result.phone, address: result.address });
      setJustSaved(true);
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };
  const label = { ...font, display: "block", fontSize: 11.5, fontWeight: 700, color: C.muted, margin: "12px 0 6px" };

  const body = (
      <div style={{ padding: 18 }}>
        <p style={{ ...font, fontSize: 12.5, color: C.muted, margin: "0 0 4px" }}>{r.help}</p>
        {saved === null && !error && <p style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.amber, margin: "6px 0 0" }}>{r.notSet}</p>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", columnGap: 16 }}>
          <div style={{ minWidth: 0 }}>
            <label style={label} htmlFor="ra-name">{r.contactName}</label>
            <input id="ra-name" value={form.contactName} onChange={change("contactName")} style={inputStyle} />
          </div>
          <div style={{ minWidth: 0 }}>
            <label style={label} htmlFor="ra-phone">{r.phone}</label>
            <input id="ra-phone" value={form.phone} onChange={change("phone")} style={inputStyle} />
          </div>
        </div>
        <label style={label} htmlFor="ra-address">{r.address}</label>
        <textarea id="ra-address" value={form.address} onChange={change("address")} style={{ ...inputStyle, height: 78, resize: "vertical" }} />
        {error && <div style={{ ...font, fontSize: 12, color: C.red, marginTop: 10 }}>{error}</div>}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 14 }}>
          <button onClick={save} disabled={saving} style={{ ...font, padding: "9px 18px", borderRadius: 8, border: "none", background: saving ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 700, cursor: saving ? "default" : "pointer" }}>
            {saving ? r.saving : r.save}
          </button>
          {justSaved && <span style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.gauge }}>{r.saved}</span>}
        </div>
      </div>
  );
  if (embedded) {
    return (
      <div data-testid="return-address-footer" style={{ borderTop: `1px solid ${C.line}` }}>
        <div style={{ ...font, display: "flex", alignItems: "center", gap: 10, padding: "12px 18px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff", fontSize: 15, fontWeight: 700 }}>
          <span aria-hidden="true" style={{ width: 4, height: 18, borderRadius: 2, background: C.signal }} />{r.title}
          {/* patch-return-address-sign: a faulty item (package) goes back to the supplier's warehouse; turns around in Arabic; the arrow is still when motion is off */}
          <style>{"@keyframes leapRaDash{to{background-position:20px 0}}.leap-ra-arrow{animation:leapRaDash 1s linear infinite}@media (prefers-reduced-motion:reduce){.leap-ra-arrow{animation:none}}[dir=rtl] .leap-ra-sign{transform:scaleX(-1)}[dir=rtl] .leap-ra-sign svg{transform:scaleX(-1)}"}</style>
          <span aria-hidden="true" className="leap-ra-sign" data-testid="return-address-sign" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginInlineStart: 6 }}>
            <span style={{ width: 32, height: 32, borderRadius: 9, display: "grid", placeItems: "center", background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)" }}><RaPackageIcon size={18} color="#fff" /></span>
            <span className="leap-ra-arrow" style={{ position: "relative", width: 46, height: 2, background: `repeating-linear-gradient(90deg, ${C.signal} 0 6px, transparent 6px 10px)`, backgroundSize: "20px 2px" }}>
              <span style={{ position: "absolute", right: -2, top: -4, width: 0, height: 0, borderTop: "5px solid transparent", borderBottom: "5px solid transparent", borderLeft: `7px solid ${C.signal}` }} />
            </span>
            <span style={{ width: 32, height: 32, borderRadius: 9, display: "grid", placeItems: "center", background: C.signal, border: `1px solid ${C.signal}` }}><RaWarehouseIcon size={18} color={C.onSignal} /></span>
          </span>
        </div>
        {body}
      </div>
    );
  }
  return (
    <Card title={showTitle ? r.title : undefined} style={{ flex: 1 }}>
      {body}
    </Card>
  );
}

// Settings: each part is a tab under the header (Company information, Return address, Notification settings); the tab names the part, so the
// boxes carry no title of their own.
function SettingsPage({ startTab = null } = {}) {
  const { t, lang } = useLang();
  const { profile } = useSupplier();
  const s = t.settings;
  const [toggles, setToggles] = useState([true, true, true, false]);
  const [tab, setTab] = useState(startTab && startTab !== "returnAddress" ? startTab : "company");      // patch-settings-layout: the return address is now on Company information      // patch-banner-links: opened on the documents tab from the banner
  const font = useBodyFont();
  const settingsTabs = [{ id: "company", label: s.companyTitle }, { id: "verification", label: tx(lang, "认证资料", "Verification documents") }, { id: "holidays", label: tx(lang, "休假", "Holidays") }, { id: "notifications", label: s.notifTitle }, { id: "security", label: tx(lang, "账户与登录", "Account & sign-in") }];      // patch-supplier-no-two-step: was "Sign-in security"      // patch-two-step-help: + security      // patch-supplier-verification: + verification
  return (
    <div>
      <TopBar title={s.title} subtitle={s.subtitle} tabs={{ label: s.title, tabs: settingsTabs, activeId: tab, onSelect: setTab }} />
      <div style={{ padding: 24, display: "flex", gap: 16, maxWidth: tab === "verification" ? 1290 : 820 }}>
        {tab === "verification" && <div style={{ flex: 1, minWidth: 0 }}><VerificationPage /></div>}
        {tab === "company" && <Card style={{ flex: 1 }}>
          <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
            {/* Real profile data only. A business license number and a "main categories" list used to
                be typed in here (a placeholder number, and a fixed category list); neither exists in
                the database, so they are gone rather than shown as if they were real. */}
            <InfoRow icon={Building2} label={s.companyName} value={profile ? profile.name : ""} />
            <InfoRow
              icon={BadgeCheck}
              label={s.verification}
              value={profile ? <Badge label={s.verificationStates[profile.verificationStatus] || profile.verificationStatus} statusKey={VERIFICATION_BADGE[profile.verificationStatus] || "inactive"} /> : ""}
            />
            <InfoRow icon={Store} label={s.country} value={profile ? profile.country : ""} />
            <InfoRow icon={Send} label={s.contactEmail} value={profile ? profile.contactEmail : ""} />
          </div>
          <ReturnAddressCard embedded />
        </Card>}
        {tab === "holidays" && <Card style={{ flex: 1 }}><SupplierHolidays /></Card>}      {/* patch-supplier-holidays */}
        {tab === "security" && <Card style={{ flex: 1 }}><AccountSignIn /></Card>}      {/* patch-supplier-no-two-step: email and password; no two-step sign-in for suppliers */}
        {tab === "notifications" && <Card style={{ flex: 1 }}>
          <div style={{ padding: 6 }}>
            <SupplierSoundRow />      {/* patch-notify-sound: Sound on / off */}
            <div style={{ height: 1, background: C.line, margin: "0 12px" }} />
            {s.toggles.map((label, i) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 12px", borderBottom: i < 3 ? `1px solid ${C.line}` : "none" }}>
                <span style={{ ...font, fontSize: 13, fontWeight: 600 }}>{label}</span>
                <div onClick={() => setToggles(ts => ts.map((v, j) => j === i ? !v : v))} style={{ width: 38, height: 22, borderRadius: 999, background: toggles[i] ? C.gauge : "#D1D5DB", position: "relative", cursor: "pointer" }}>
                  <div style={{ width: 18, height: 18, borderRadius: "50%", background: "#fff", position: "absolute", top: 2, left: toggles[i] ? 18 : 2, transition: "left 0.15s" }} />
                </div>
              </div>
            ))}
          </div>
        </Card>}
      </div>
    </div>
  );
}

// patch-notify-sound: Settings > Notifications: the chime on or off (saved on the account: every device, and phone pushes)
function SupplierSoundRow() {
  const { lang } = useLang();
  const font = useBodyFont();
  const [on, setOn] = useSoundSetting(API_BASE_URL, getStoredToken());
  return <SoundSwitchRow on={on} onChange={setOn} font={font} title={tx(lang, "通知提示音", "Notification sound")} />;
}

/* ---------------- Shell ---------------- */

const NAV_ICONS = { investors: InvestorsIcon, overview: LayoutGrid, opportunities: Target, products: PackageSearch, partRequests: FileQuestion, orders: ShoppingBag, returns: RotateCcw, messages: MessageSquare, finance: Wallet, settings: Settings };
const NAV_ORDER = ["overview", "products", "opportunities", "orders", "returns", "messages", "finance", "settings"];      // patch-supplier-gaps: + Opportunities

// The colors of the Orders buttons' numbers, by order status
const ORDER_FILTER_TONES = { pending: "amber", preparing: "amber", shipped: "blue", in_transit: "blue", delivered: "green", completed: "green", dispute: "red", cancelled: "red", refused: "red", returned: "ink" };

// The side menu (the admin portal's design, in the logo's navy, with the logo's gold for the chosen item and the buttons): the chosen item is a tab in
// the page's color whose curved corners make it flow into the page; collapsible to icons only (the name shows on hover); it stays in view while a long
// page scrolls.
const MENU = {
  bg: C.navy, text: C.onNavyMuted, strong: "#FFFFFF", soft: C.onNavyMuted, line: "rgba(255,255,255,0.12)", badge: C.signal,
  activeBg: C.navyDeep, activeText: "#FFFFFF", activeIcon: C.signal, expanded: 240, collapsed: 76,
};
// The page: a light panel beside the menu (the chosen item flows into it), and everything in the page, the title too, in one rounded container inside it.
const PANEL = { bg: C.canvas, inset: 0, boxRadius: 0 };
// Every page (patch-portals-redesign): the same fields, tables, tabs and focus rings as the admin portal.
const PAGE_CSS = `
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
const MENU_CSS = `
.leap-menu-item:hover:not([aria-current="page"]) { background: rgba(255, 255, 255, 0.09) !important; color: #FFFFFF !important; }
.leap-menu-item:focus-visible { outline: 2px solid ${C.signal}; outline-offset: -2px; }
.leap-menu-curve { display: none; position: absolute; right: 0; width: 20px; height: 20px; pointer-events: none; clip-path: inset(0); }
.leap-menu-curve.top { bottom: 100%; border-bottom-right-radius: 20px; box-shadow: 10px 10px 0 10px ${MENU.activeBg}; }
.leap-menu-curve.bottom { top: 100%; border-top-right-radius: 20px; box-shadow: 10px -10px 0 10px ${MENU.activeBg}; }
.leap-menu-tip { display: none; position: absolute; left: calc(100% + 6px); top: 50%; transform: translateY(-50%); height: 30px; padding: 0 10px; border-radius: 8px;
  background: ${C.ink}; color: #fff; font-size: 12px; font-weight: 700; align-items: center; white-space: nowrap; box-shadow: 0 4px 12px rgba(0,0,0,0.18); z-index: 50; }
.leap-menu-item:hover .leap-menu-tip, .leap-menu-item:focus-visible .leap-menu-tip { display: flex; }
`;

function PortalShell() {
  const [page, setPage] = useState("overview");
  const [openOrder, setOpenOrder] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [menuCounts, setMenuCounts] = useState(null);      // what is waiting: orders to accept or ship (and how many are late), open returns, new messages
  // patch-notify-sound: a strong chime for a new order to accept, a soft one for anything else new (notification, message, return, payout)
  const [soundOn] = useSoundSetting(API_BASE_URL, getStoredToken());
  useNotifySound(menuCounts ? unreadCount + (menuCounts.messages || 0) + (menuCounts.returns || 0) + (menuCounts.payouts || 0) : null,
    menuCounts && menuCounts.orders ? menuCounts.orders.toAccept || 0 : null, soundOn);
  const { t, lang } = useLang();
  const outerSupplierContext = useSupplier();
  const { profile, currentUser, onLogout } = outerSupplierContext;
  const font = useBodyFont();
  // The side menu can be collapsed to icons only; the choice is remembered in this browser.
  const [menuCollapsedSaved, setMenuCollapsed] = useState(() => { try { return localStorage.getItem("leap_supplier_menu_collapsed") === "1"; } catch { return false; } });
  // patch-supplier-responsive: a tablet always shows the menu as icons; a phone has no side menu (the bottom bar, PhoneNav)
  const screen = useScreen();
  const menuCollapsed = screen === "computer" ? menuCollapsedSaved : true;
  const toggleMenu = () => setMenuCollapsed((v) => { const next = !v; try { localStorage.setItem("leap_supplier_menu_collapsed", next ? "1" : "0"); } catch { /* not kept: fine */ } return next; });

  const isLeapSupplier = currentUser?.supplierId === "supplier_leap";
  // patch-investors: "Investors" only while LEAP has turned investors on for this supplier
  const [hasInvestors, setHasInvestors] = useState(false);
  useEffect(() => { let on = true; investorsOn().then((v) => { if (on) setHasInvestors(v); }); return () => { on = false; }; }, []);
  const navBase = isLeapSupplier
    ? ["overview", "products", "opportunities", "partRequests", "orders", "returns", "messages", "finance", "settings"]
    : NAV_ORDER;
  const navOrder = hasInvestors ? [...navBase.slice(0, -1), "investors", navBase[navBase.length - 1]] : navBase;

  const refreshUnreadCount = () => {
    fetchUnreadNotificationCount(getStoredToken()).then(setUnreadCount).catch(() => {}); // non-critical -- badge just stays as-is
  };
  useEffect(refreshUnreadCount, []);
  useAutoRefresh(refreshUnreadCount);      // the sidebar's unread badge
  // the side menu's numbers: reloaded with the page and every few seconds; while Messages is open, Leap's messages count as read
  const refreshMenuCounts = () => {
    const token = getStoredToken();
    return (page === "messages" ? markMenuMessagesRead(token) : page === "finance" ? markMenuPayoutsSeen(token) : fetchMenuCounts(token)).then((c) => setMenuCounts((cur) => (sameData(cur, c) ? cur : c))).catch(() => {});      // non-critical: the numbers stay as they are
  };
  useEffect(() => { refreshMenuCounts(); }, [page, Boolean(openOrder)]);
  useAutoRefresh(refreshMenuCounts);
  // The order that is open (a copy of its row) follows the supplier's orders: a change made elsewhere (the buyer cancelled it, the hub received it) appears in the open order by itself.
  useAutoRefresh(async () => {
    if (!openOrder) return;
    const list = await fetchMyOrders(getStoredToken());
    const fresh = Array.isArray(list) ? list.find((o) => o.subOrderId === openOrder.subOrderId) : null;
    if (fresh) setOpenOrder((current) => (current && current.subOrderId === fresh.subOrderId && !sameData(current, fresh) ? fresh : current));
  }, { enabled: !!openOrder });

  // patch-banner-links: the application banner's buttons open the right place ("settings:verification" = the documents tab, "finance:payout" =
  // the payout account card on Finance), also when that page is already open
  const [bannerGo, setBannerGo] = useState({ n: 0, sub: null });
  // patch-license-expiry: the license as just saved on the Verification documents page (the banner changes without a reload)
  const [licenseNow, setLicenseNow] = useState(null);
  useEffect(() => { const on = (e) => setLicenseNow(e.detail || null); window.addEventListener("leap:license-saved", on); return () => window.removeEventListener("leap:license-saved", on); }, []);
  const goFromBanner = (target) => {
    const [to, sub] = String(target).split(":");
    setOpenOrder(null);
    setBannerGo((g) => ({ n: g.n + 1, sub: sub || null }));
    setPage(to);
  };
  // patch-supplier-search-logo: a search result opens its place (an order opens straight away; a product opens its edit window; a return opens its thread)
  const [searchGo, setSearchGo] = useState({ n: 0, productId: null, caseId: null });
  // patch-supplier-gaps: Opportunities > "Add parts for this model" opens Products > Add with the brand and model chosen; the dashboard box opens Opportunities
  const [addGo, setAddGo] = useState({ n: 0, brandId: null, modelId: null });
  const addPartsFor = ({ brandId, modelId, categoryId = null, how = "one", carText = "", years = "" }) => { setAddGo((g) => ({ n: g.n + 1, brandId, modelId, categoryId, how, carText, years })); setOpenOrder(null); setPage("products"); };      // patch-opp-add-choice: + how (one / file), the car's name and years      // patch-main-categories: + the category missing
  useEffect(() => { const on = (e) => { if (e.detail) goFromBanner(e.detail); }; window.addEventListener("leap:go", on); return () => window.removeEventListener("leap:go", on); });
  // patch-looking-for-navy: the dashboard box's "+ Add parts" opens Products > Add with the car chosen
  useEffect(() => { const on = (e) => { if (e.detail && e.detail.modelId) addPartsFor(e.detail); }; window.addEventListener("leap:add-parts", on); return () => window.removeEventListener("leap:add-parts", on); });
  useDevicePing();      // patch-supplier-devices: once per browser session, which kind of device this is
  const navLabel = (id) => (id === "investors" ? ({ zh: "投资人", en: "Investors", tr: "Yatırımcılar", ar: "المستثمرون" }[lang] || "Investors") : id === "opportunities" ? ({ zh: "商机", en: "Opportunities", tr: "Fırsatlar", ar: "الفرص" }[lang] || "Opportunities") : t.nav[String(id)]);
  const goFromSearch = async (hit) => {
    if (hit.kind === "order") {
      try {
        const list = await fetchMyOrders(getStoredToken());
        const found = Array.isArray(list) ? list.find((x) => (hit.subOrderId != null && String(x.subOrderId) === String(hit.subOrderId)) || (hit.orderId != null && String(x.orderId) === String(hit.orderId))) : null;      // patch-notification-links: or by the order's number
        if (found) { setOpenOrder(found); return; }
      } catch (err) { /* the orders list opens instead */ }
      setOpenOrder(null); setPage("orders"); return;
    }
    setOpenOrder(null);
    setSearchGo((g) => ({ n: g.n + 1, productId: hit.kind === "product" ? hit.id : null, caseId: hit.kind === "return" ? hit.id : null }));
    setPage(hit.kind === "product" ? "products" : "returns");
  };

  // patch-notification-links: a notification opens the place it is about (linkType / linkId from the server); true when it went somewhere
  const openFromNotification = (n) => {
    const id = n.linkId == null ? null : String(n.linkId);
    switch (n.linkType) {
      case "order": if (!id) return false; goFromSearch({ kind: "order", orderId: id }); return true;
      case "return_case": goFromSearch({ kind: "return", id }); return true;
      case "product": if (!id) return false; goFromSearch({ kind: "product", id }); return true;
      case "supplier_message": setOpenOrder(null); setPage("messages"); return true;
      case "opportunities": setOpenOrder(null); setPage("opportunities"); return true;
      case "settings": goFromBanner(id === "finance" ? "finance:payout" : `settings:${id || "company"}`); return true;
      case "supplier": goFromBanner("settings:verification"); return true;
      case "page": if (["overview", "products", "opportunities", "partRequests", "orders", "returns", "messages", "finance", "settings"].includes(id)) { setOpenOrder(null); setPage(id); return true; } return false;
      default: return false;
    }
  };

  let content;
  if (openOrder) content = <OrderDetailPanel order={openOrder} onBack={() => setOpenOrder(null)} onUpdated={(updated) => setOpenOrder({ ...openOrder, ...updated })} />;
  else if (page === "overview") content = <OverviewPage onSessionExpired={onLogout} />;
  else if (page === "products") content = <ProductsPage key={`products-${searchGo.n}-${addGo.n}`} openProductId={searchGo.productId} addFor={addGo.modelId ? addGo : null} />;
  else if (page === "opportunities") content = <OpportunitiesPage TopBar={TopBar} onAddParts={addPartsFor} onPickBrands={() => goFromBanner("settings:verification")} />;      // patch-opp-brand-tabs: + TopBar (the same title bar and tabs as the other pages)      // patch-supplier-gaps
  else if (page === "investors") content = <InvestorsPage onSessionExpired={onLogout} TopBar={TopBar} />;      // patch-investors; patch-investors-frame: the page header like the other pages
  else if (page === "partRequests") content = <PartRequestsPage onSessionExpired={onLogout} />;
  else if (page === "orders") content = <OrdersPage onOpen={setOpenOrder} />;
  else if (page === "returns") content = <ReturnsPage key={`returns-${searchGo.n}`} startCaseId={searchGo.caseId} />;
  else if (page === "messages") content = <MessagesPage />;
  else if (page === "finance") content = <FinancePage key={`finance-${bannerGo.n}`} focusPayout={bannerGo.sub === "payout"} />;
  else if (page === "settings") content = <SettingsPage key={`settings-${bannerGo.n}`} startTab={["verification", "holidays", "notifications", "security"].includes(bannerGo.sub) ? bannerGo.sub : null} />;      // patch-notification-links: + holidays, notifications, security
  else if (page === "notifications") content = <SupplierNotificationsPage onRefreshBadge={refreshUnreadCount} onOpenLink={openFromNotification} />;      // patch-notification-links
  const tabId = openOrder ? "orders" : page;
  const tabLabel = tabId === "notifications" ? t.notifications.title : navLabel(tabId);
  const pageTab = tabLabel ? { label: tabLabel, tabs: [{ id: tabId, label: tabLabel }], activeId: tabId, onSelect: () => {} } : null;

  // the side menu's highlight slides to the item clicked, and the new page fades in
  const menuBoxRef = useRef(null);
  const pageBoxRef = useRef(null);
  const menuMark = useSlidingMark(menuBoxRef, '.leap-menu-item[aria-current="page"]', [page, Boolean(openOrder), menuCollapsed]);
  const menuSlides = Boolean(menuMark && menuMark.h);
  const shownPage = useRef(null);
  const pageKey = `${page}|${Boolean(openOrder)}`;
  useLayoutEffect(() => {
    const was = shownPage.current;
    shownPage.current = pageKey;
    if (was === null || was === pageKey || lessMotion() || !pageBoxRef.current || typeof pageBoxRef.current.animate !== "function") return;
    pageBoxRef.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: "ease-out" });
  }, [pageKey]);

  return (
    <div data-leap-screen={screen} style={{ display: "flex", height: "100%", minHeight: screen === "phone" ? 0 : 700, background: MENU.bg, ...font }}>
      <style>{FONT_IMPORT}</style>
      <style>{`tbody tr:hover { background: ${C.surfaceHigh}; }`}</style>
      <style>{MENU_CSS}</style>
      <style>{PAGE_CSS}</style>
      <style>{RESPONSIVE_CSS}</style>
      {/* the menu stays in view while a long page scrolls, so the name and Log out at its bottom are always there */}
      <nav data-leap-side="" aria-label={tx(lang, "主菜单", "Main menu")} style={{ width: menuCollapsed ? MENU.collapsed : MENU.expanded, transition: "width 160ms ease", background: MENU.bg, display: "flex", flexDirection: "column", flexShrink: 0, position: "sticky", top: 0, height: "100vh", minHeight: 600, alignSelf: "flex-start", zIndex: 5 }}>
        <div style={menuCollapsed ? { display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: "16px 0 10px" } : { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "16px 12px 10px 18px" }}>
          {/* the company: logo, name, and which portal this is (follows the language switch) */}
          {menuCollapsed
            ? <BrandLogo size={36} label={"Leap Auto Parts"} />
            : <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                <BrandLogo size={36} />
                <div style={{ minWidth: 0, lineHeight: 1.15 }}>
                  <div style={{ ...font, fontSize: 14.5, fontWeight: 800, color: MENU.strong, whiteSpace: "nowrap" }}>Leap Auto Parts</div>
                  <div style={{ ...font, fontSize: 10.5, fontWeight: 800, color: C.signal, marginTop: 3, letterSpacing: "0.08em", textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.portalName}</div>
                </div>
              </div>}
          <button type="button" data-leap-menu-toggle="" onClick={toggleMenu} aria-expanded={!menuCollapsed}
            aria-label={menuCollapsed ? (tx(lang, "展开菜单", "Expand the menu")) : (tx(lang, "收起菜单", "Collapse the menu"))}
            title={menuCollapsed ? (tx(lang, "展开菜单", "Expand the menu")) : (tx(lang, "收起菜单", "Collapse the menu"))}
            style={{ width: 36, height: 36, borderRadius: 10, border: `1px solid ${MENU.line}`, background: "transparent", color: MENU.text, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}>
            {menuCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
        <div style={menuCollapsed ? { display: "flex", justifyContent: "center", padding: "0 0 8px" } : { padding: "0 16px 10px 24px" }}>
          <LangToggle compact={menuCollapsed} />
        </div>
        <div ref={menuBoxRef} style={{ flex: 1, padding: "6px 12px", position: "relative", overflowY: "auto", overflowX: "hidden" }}>
          {/* the chosen item's background (with its curved corners): one shape that slides to the item clicked (drawn first, so the items sit on it) */}
          {menuMark && (
            <span aria-hidden="true" data-testid="menu-highlight" style={{
              position: "absolute", left: menuMark.x, right: 12, top: 0, height: menuMark.h, transform: `translateY(${menuMark.y}px)`, pointerEvents: "none",
              background: MENU.activeBg, borderRadius: 8, boxShadow: `inset calc(4px * var(--leap-edge, 1)) 0 0 ${C.signal}`, transition: menuMark.anim ? `transform ${SLIDE_MS}ms ${SLIDE_EASE}` : "none",
            }}>
              <span className="leap-menu-curve top" />
              <span className="leap-menu-curve bottom" />
            </span>
          )}
          {navOrder.map(id => {
            const Icon = NAV_ICONS[id];
            const active = (page === id && !openOrder) || (id === "orders" && !!openOrder);
            const badge = menuBadge(menuCounts, id, lang);      // gold: waiting; red: an order is late
            return (
              <button key={id} onClick={() => { setPage(id); setOpenOrder(null); setAddGo((g) => ({ ...g, brandId: null, modelId: null })); }} className="leap-menu-item" aria-current={active ? "page" : undefined} aria-label={menuCollapsed ? (badge ? `${navLabel(id)} · ${badge.tip}` : navLabel(id)) : undefined} style={{
                position: "relative", width: "100%", display: "flex", alignItems: "center", justifyContent: menuCollapsed ? "center" : "flex-start", gap: 12, height: 40,
                padding: menuCollapsed ? 0 : "0 10px", margin: "1px 0", borderRadius: 8, border: "none", cursor: "pointer", textAlign: "start",
                background: active && !menuSlides ? MENU.activeBg : "transparent", boxShadow: active && !menuSlides ? `inset calc(4px * var(--leap-edge, 1)) 0 0 ${C.signal}` : "none", color: active ? MENU.activeText : MENU.text, transition: "color 200ms ease",
              }}>
                {/* the curved corners above and below the chosen item: it flows into the page (drawn by the sliding shape once it is in place) */}
                {active && !menuSlides && <span aria-hidden="true" className="leap-menu-curve top" />}
                {active && !menuSlides && <span aria-hidden="true" className="leap-menu-curve bottom" />}
                <span style={{ display: "inline-flex", color: active ? MENU.activeIcon : "inherit" }}><Icon size={18} /></span>
                {!menuCollapsed && <span style={{ ...font, fontSize: 13, fontWeight: active ? 700 : 500, whiteSpace: "nowrap" }}>{navLabel(id)}</span>}
                {badge && <span data-testid={`menu-count-${id}`} title={badge.tip} aria-label={menuCollapsed ? undefined : badge.tip} style={{
                  ...font, ...(menuCollapsed ? { position: "absolute", top: 3, insetInlineStart: "calc(50% + 3px)", minWidth: 16, height: 16, padding: "0 4px", fontSize: 10, boxShadow: `0 0 0 2px ${active ? MENU.activeBg : MENU.bg}` } : { marginInlineStart: "auto", minWidth: 20, height: 20, padding: "0 6px", fontSize: 11 }),
                  boxSizing: "border-box", borderRadius: 10, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 800, lineHeight: 1,
                  background: badge.late ? "#C0362C" : C.signal, color: badge.late ? "#FFFFFF" : C.onSignal,      // gold, or red when an order is late
                }}>{badge.text}</span>}
                {menuCollapsed && <span role="tooltip" className="leap-menu-tip">{badge ? `${navLabel(id)} · ${badge.tip}` : navLabel(id)}</span>}
              </button>
            );
          })}
        </div>
        {menuCollapsed ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: "14px 0", borderTop: `1px solid ${MENU.line}` }}>
            <span title={profile ? profile.name : ""} style={{ width: 36, height: 36, borderRadius: "50%", background: MENU.activeBg, color: C.signal, display: "flex", alignItems: "center", justifyContent: "center", ...font, fontSize: 12, fontWeight: 800 }}>{profile && profile.name ? profile.name.slice(0, 1).toUpperCase() : "S"}</span>
            <button type="button" onClick={onLogout} aria-label={tx(lang, "退出登录", "Log out")} title={tx(lang, "退出登录", "Log out")} style={{ width: 36, height: 36, borderRadius: 10, border: `1px solid ${MENU.line}`, background: "transparent", color: MENU.text, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <div style={{ padding: "12px 16px 14px 24px", borderTop: `1px solid ${MENU.line}` }}>
            <div style={{ ...font, fontSize: 12.5, color: MENU.strong, fontWeight: 700, marginBottom: 3 }}><bdi>{profile ? profile.name : ""}</bdi></div>
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 10 }}>
              <BadgeCheck size={13} color={MENU.strong} />
              <span style={{ ...font, fontSize: 11, color: MENU.soft }}>
                {profile ? (profile.verificationStatus === "verified" ? t.verifiedSince(new Date(profile.createdAt).toLocaleDateString(uiLocale())) : (t.settings.verificationStates[profile.verificationStatus] || profile.verificationStatus)) : ""}
              </span>
            </div>
            <button onClick={onLogout} style={{
              ...font, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, height: 36,
              borderRadius: 10, border: `1px solid ${MENU.line}`, background: "transparent", color: MENU.text, fontSize: 12, fontWeight: 700, cursor: "pointer",
            }}>
              <LogOut size={13} /> {tx(lang, "退出登录", "Log out")}
            </button>
          </div>
        )}
      </nav>
      <main style={{ flex: 1, minWidth: 0, display: "flex", background: PANEL.bg }}>
        <div style={{ flex: 1, minWidth: 0, overflowY: "auto", padding: PANEL.inset }}>
          <div ref={pageBoxRef} data-leap-page="" style={{ minHeight: "100%", boxSizing: "border-box", background: C.canvas, borderRadius: PANEL.boxRadius, overflow: "hidden" }}>
            <SupplierContext.Provider value={{ ...outerSupplierContext, unreadNotificationCount: unreadCount, onOpenNotifications: () => setPage("notifications"), onSearchGo: goFromSearch, onGoPage: (p) => { setOpenOrder(null); setPage(p); } }}>
              {/* every page has a tab: its own name (the common page design) */}
              {/* patch-supplier-signup: until Leap approves the company, where the application stands (gone once approved) */}
              {profile && profile.verificationStatus !== "verified" && !openOrder && <ApplicationBanner status={profile.verificationStatus} onGo={goFromBanner} />}
              {profile && profile.frozenAt && !openOrder && (      /* patch-supplier-freeze */
                <div role="status" data-testid="frozen-banner" style={{ margin: "16px 24px 0", padding: "12px 16px", borderRadius: 12, background: "#E8EEF7", border: "1px solid #C9D6EA", color: "#1D4E89", fontSize: 13, lineHeight: 1.6 }}>
                  <b>❄ 您的账户已被冻结 · Your account is frozen.</b> 商品暂不向买家展示，也不会收到新订单；您仍可完成已接订单、处理退货并查看结算。 Your products are hidden and you get no new orders; you can still finish orders you have, answer returns and see payouts.
                  {profile.frozenReason && <div style={{ marginTop: 4 }}>Leap: {profile.frozenReason}</div>}
                </div>
              )}
              {profile && profile.verificationStatus === "verified" && (licenseNow || profile.license) && !openOrder && (() => {      /* patch-license-expiry: the business license's expiry */
                const L = licenseNow || profile.license;
                if (!["soon", "expired", "frozen", "no_date"].includes(L.status)) return null;
                const say = (zh, en, trS, arS) => (lang === "tr" ? trS : lang === "ar" ? arS : tx(lang, zh, en));
                const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(localeOf(lang), { day: "numeric", month: "long", year: "numeric" });
                const red = !L.review && (L.status === "expired" || L.status === "frozen");      // patch-supplier-lock: review = the new license waits for Leap
                const lastDays = L.status === "expired" && !L.overdue && L.daysLeft <= -7;
                const [head, body] = L.review
                  ? [say("新的营业执照已提交：Leap 正在审核", "New license sent: Leap is checking it", "Yeni ruhsat gönderildi: Leap kontrol ediyor", "تم إرسال الرخصة الجديدة: Leap تراجعها"),
                     L.status === "frozen" ? say("审核通过后，您的店铺将自动解冻。", "Once it is approved, your store is unfrozen automatically.", "Onaylandığında mağazanız otomatik olarak açılır.", "بعد الموافقة عليها يُلغى تجميد متجرك تلقائياً.")
                       : say("在审核期间，店铺不会因执照到期而被冻结。", "While Leap checks it, your store is not frozen for the expired license.", "Leap kontrol ederken mağazanız süresi dolan ruhsat yüzünden dondurulmaz.", "خلال مراجعة Leap لا يُجمَّد متجرك بسبب الرخصة المنتهية.")]
                  : L.status === "no_date"
                  ? [say("请填写营业执照的到期日期", "Add your business license's expiry date", "İşletme ruhsatınızın son geçerlilik tarihini ekleyin", "أضف تاريخ انتهاء رخصتك التجارية"),
                     say("我们会在到期前 7 天提醒您。如果营业执照长期有效，请勾选“长期有效”。", "We remind you 7 days before it expires. If your license has no expiry date, tick \"My license has no expiry date\".", "Süresi dolmadan 7 gün önce size hatırlatırız. Ruhsatınızın son tarihi yoksa \"Ruhsatımın son geçerlilik tarihi yok\" kutusunu işaretleyin.", "سنذكّرك قبل انتهائها بـ 7 أيام. إذا كانت رخصتك بلا تاريخ انتهاء فاختر \"رخصتي بلا تاريخ انتهاء\".")]
                  : L.status === "soon"
                  ? [L.daysLeft === 0 ? say("您的营业执照今天到期", "Your business license expires today", "İşletme ruhsatınızın süresi bugün doluyor", "تنتهي رخصتك التجارية اليوم")
                       : say(`您的营业执照将在 ${L.daysLeft} 天后到期`, `Your business license expires in ${L.daysLeft} days`, `İşletme ruhsatınızın süresi ${L.daysLeft} gün içinde doluyor`, `تنتهي رخصتك التجارية خلال ${L.daysLeft} أيام`),
                     say(`到期日：${day(L.expiresOn)}。请上传新的营业执照，以免店铺受影响。`, `It expires on ${day(L.expiresOn)}. Upload the new license so your store keeps running.`, `Son tarih: ${day(L.expiresOn)}. Mağazanızın çalışmaya devam etmesi için yeni ruhsatı yükleyin.`, `تاريخ الانتهاء: ${day(L.expiresOn)}. ارفع الرخصة الجديدة حتى يستمر متجرك في العمل.`)]
                  : L.status === "frozen"
                  ? [say("您的店铺因营业执照过期已被冻结", "Your store is frozen: your business license expired", "Mağazanız donduruldu: işletme ruhsatınızın süresi doldu", "تم تجميد متجرك: انتهت صلاحية رخصتك التجارية"),
                     say("请上传新的营业执照并填写新的到期日期，Leap 审核后会为您解冻。", "Upload the new license and its new expiry date. Leap will check it and unfreeze your store.", "Yeni ruhsatı ve yeni son tarihini yükleyin. Leap kontrol edip mağazanızı açacak.", "ارفع الرخصة الجديدة وتاريخ انتهائها الجديد، وستتحقق منها Leap وتعيد فتح متجرك.")]
                  : L.overdue
                  ? [say("您的营业执照已过期", "Your business license has expired", "İşletme ruhsatınızın süresi doldu", "انتهت صلاحية رخصتك التجارية"),
                     say(`已于 ${day(L.expiresOn)} 到期。请上传新的营业执照。`, `It expired on ${day(L.expiresOn)}. Upload the new license.`, `${day(L.expiresOn)} tarihinde doldu. Yeni ruhsatı yükleyin.`, `انتهت في ${day(L.expiresOn)}. ارفع الرخصة الجديدة.`)]
                  : [lastDays ? say(`还有 ${10 + L.daysLeft} 天：您的店铺将被冻结`, `${10 + L.daysLeft} days left: your store will be frozen`, `${10 + L.daysLeft} gün kaldı: mağazanız dondurulacak`, `بقي ${10 + L.daysLeft} أيام: سيتم تجميد متجرك`)
                       : say("您的营业执照已过期", "Your business license has expired", "İşletme ruhsatınızın süresi doldu", "انتهت صلاحية رخصتك التجارية"),
                     say(`已于 ${day(L.expiresOn)} 到期。如果在 ${day(L.freezeOn)} 之前没有上传新的营业执照，店铺将被自动冻结：商品将被隐藏，也不会收到新订单。`, `It expired on ${day(L.expiresOn)}. If the new license is not uploaded before ${day(L.freezeOn)}, your store is frozen automatically: your products are hidden and you get no new orders.`, `${day(L.expiresOn)} tarihinde doldu. Yeni ruhsat ${day(L.freezeOn)} tarihinden önce yüklenmezse mağazanız otomatik olarak dondurulur: ürünleriniz gizlenir ve yeni sipariş almazsınız.`, `انتهت في ${day(L.expiresOn)}. إذا لم تُرفع الرخصة الجديدة قبل ${day(L.freezeOn)} فسيُجمَّد متجرك تلقائياً: تُخفى منتجاتك ولن تصلك طلبات جديدة.`)];
                return (
                  <div role="status" data-testid="license-banner" data-state={L.status} style={{ margin: "16px 24px 0", padding: "12px 16px", borderRadius: 12, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", background: red ? C.redBg : C.amberBg, border: `1px solid ${red ? "#F2C4BF" : "#F0D9A8"}`, color: red ? C.redInk : C.amberInk, fontSize: 13, lineHeight: 1.6 }}>
                    <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                    <div style={{ flex: "1 1 320px", minWidth: 0 }}><b>{head}</b><div>{body}</div></div>
                    <button type="button" onClick={() => goFromBanner("settings:verification")} style={{ height: 34, padding: "0 14px", borderRadius: 9, border: "none", background: red ? C.red : C.navy, color: "#fff", fontSize: 12.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" }}>
                      {L.review ? say("查看", "View", "Görüntüle", "عرض") : L.status === "no_date" ? say("填写到期日期", "Add the date", "Tarihi ekle", "أضف التاريخ") : say("上传新的营业执照", "Upload the new license", "Yeni ruhsatı yükle", "ارفع الرخصة الجديدة")}
                    </button>
                  </div>
                );
              })()}
              <PageTabsContext.Provider value={pageTab}>
                {content}
              </PageTabsContext.Provider>
            </SupplierContext.Provider>
          </div>
        </div>
      </main>
      {/* patch-supplier-responsive: on a phone, the menu is a bar at the bottom of the screen */}
      {screen === "phone" && <PhoneNav items={navOrder} activeId={openOrder ? "orders" : page} label={navLabel} iconFor={(id) => NAV_ICONS[id]} badgeFor={(id) => menuBadge(menuCounts, id, lang)}
        onGo={(id) => { setPage(id); setOpenOrder(null); setAddGo((g) => ({ ...g, brandId: null, modelId: null })); }} langToggle={<LangToggle />} profileName={profile ? profile.name : ""} onLogout={onLogout} />}
    </div>
  );
}

/**
 * Auth gate — checks for a saved session on load (verifying the token is
 * still valid via GET /auth/me and that the role is 'supplier', not just
 * trusting whatever's in localStorage), fetches the real supplier profile
 * once authenticated (so TopBar/sidebar/Settings show real data via
 * SupplierContext), and shows LoginPage otherwise.
 */
export default function LeapSupplierPortalApp() {
  // patch-i18n-2/3: Chinese, English, Turkish or Arabic (right to left); remembered on this computer. A supplier who never chose starts in their country's language.
  const [lang, setLangState] = useState(startLang);
  const [authState, setAuthState] = useState({ status: "checking", user: null, profile: null });
  // patch-supplier-currency: the supplier's currency (CNY, SAR or TRY): every amount and price label follows it
  const moneyCode = (authState.profile && authState.profile.currencyCode) || "CNY";
  setMoneyCurrency(moneyCode);
  // patch-supplier-languages: the languages Leap has switched on; a supplier whose language is off sees English (their choice is kept)
  const [, setLangsVersion] = useState(0);
  useEffect(() => {
    let live = true;
    fetch(`${API_BASE_URL}/supplier-texts/languages`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!live || !d || !Array.isArray(d.languages)) return;
      setEnabledLangs(d.languages);
      setLangsVersion((v) => v + 1);
      setLangState((cur) => (ENABLED_LANGS.includes(cur) ? cur : "en"));
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  // patch-supplier-texts: Leap's corrections to the Turkish / Arabic texts (admin > Settings > Supplier portal texts), checked again every 5 minutes
  const [textsVersion, setTextsVersion] = useState(0);
  useEffect(() => {
    if (lang !== "tr" && lang !== "ar") return undefined;
    let live = true;
    const get = () => fetch(`${API_BASE_URL}/supplier-texts/${lang}`).then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d && d.texts && applyTextOverrides(lang, d.texts)) setTextsVersion((v) => v + 1); }).catch(() => {});
    get();
    const id = setInterval(get, 5 * 60 * 1000);
    return () => { live = false; clearInterval(id); };
  }, [lang]);
  const t = useMemo(() => fixMoneyDeep(STRINGS[lang]), [lang, moneyCode, textsVersion]);
  const setLang = (l) => {
    if (!ENABLED_LANGS.includes(l)) return; setLangState(l); saveLang(l);
    const token = getStoredToken(); if (token && authState.status === "loggedIn") saveMyLanguage(token, l).catch(() => {});      // Leap's messages follow it
  };
  const toggle = () => setLang(ENABLED_LANGS[(ENABLED_LANGS.indexOf(lang) + 1) % ENABLED_LANGS.length]);
  setApiLanguage(lang);      // the server's messages, dates and numbers follow the chosen language
  useEffect(() => {
    try {
      document.documentElement.lang = lang;
      document.documentElement.dir = isRtl(lang) ? "rtl" : "ltr";      // Arabic: the whole portal right to left
      if (lang === "ar" && !document.getElementById("leap-arabic")) {
        // the Arabic font, and no letter spacing on Arabic (it would break the joined letters)
        const link = document.createElement("link"); link.id = "leap-arabic"; link.rel = "stylesheet";
        // patch-fonts-self-hosted: from the API, not Google (blocked in China)
        link.href = (import.meta.env.VITE_API_BASE_URL || "http://localhost:4000").replace(/\/+$/, "") + "/fonts/css2?family=Noto+Sans+Arabic:wght@400;500;600;700;800&display=swap";
        document.head.appendChild(link);
        const style = document.createElement("style"); style.id = "leap-arabic-css";
        style.textContent = "html[dir=rtl]{--leap-edge:-1}html[dir=rtl] body, html[dir=rtl] body *{letter-spacing:0!important}html[dir=rtl] body{font-family:'Manrope','Noto Sans Arabic','Segoe UI',Tahoma,sans-serif}";
        document.head.appendChild(style);
      }
    } catch { /* no document */ }
  }, [lang]);

  const loadProfile = (token, user) => {
    fetchMySupplierProfile(token)
      .then((profile) => {
        if (!savedLang() && chosenLang()) setLangState("en");      // patch-supplier-languages: the language they chose is switched off: English
        else if (!savedLang()) { const l0 = (profile && ENABLED_LANGS.includes(profile.portalLanguage) && profile.portalLanguage) || langForCountry(profile && profile.country); const l = l0 && ENABLED_LANGS.includes(l0) ? l0 : (l0 ? "en" : null); if (l) setLangState(l); }      // patch-supplier-languages: a language switched off -> English
        else if (profile && profile.portalLanguage !== savedLang()) saveMyLanguage(token, savedLang()).catch(() => {});      // the server learns the language chosen here
        setAuthState({ status: "loggedIn", user, profile });
      })
      .catch(() => {
        // Profile fetch failing after a valid login is a real error worth
        // surfacing rather than silently logging out — but we still show
        // the shell, just with a null profile (TopBar handles that gracefully).
        setAuthState({ status: "loggedIn", user, profile: null });
      });
  };

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthState({ status: "loggedOut", user: null, profile: null });
      return;
    }
    getCurrentUser(token)
      .then((user) => {
        if (user.role === "investor") { setAuthState({ status: "loggedIn", user, profile: null }); return; }      // patch-investors: the investor's own read-only view
        if (user.role !== "supplier") {
          clearToken();
          setAuthState({ status: "loggedOut", user: null, profile: null });
          return;
        }
        loadProfile(token, user);
      })
      .catch(() => {
        clearToken();
        setAuthState({ status: "loggedOut", user: null, profile: null });
      });
  }, []);

  // patch-supplier-forgot-password: the emailed reset link (supplier.leapautoparts.com/?reset=...) opens the new-password page first
  const [resetToken, setResetToken] = useState(() => { try { return new URLSearchParams(window.location.search).get("reset"); } catch { return null; } });
  const [openForgot, setOpenForgot] = useState(false);

  const handleLoginSuccess = (token, user) => {
    saveToken(token);
    if (user && user.role === "investor") { setAuthState({ status: "loggedIn", user, profile: null }); return; }      // patch-investors
    loadProfile(token, user);
  };

  const handleLogout = () => {
    clearToken();
    setAuthState({ status: "loggedOut", user: null, profile: null });
  };

  // patch-investors: the invitation email opens supplier.leapautoparts.com/?investor=...: choose a password, then the investor is signed in
  const [investorToken, setInvestorToken] = useState(() => { try { return new URLSearchParams(window.location.search).get("investor"); } catch { return null; } });
  if (investorToken) {
    return <InvestorAccept token={investorToken} onDone={(token, user) => {
      try { window.history.replaceState(null, "", window.location.pathname); } catch { /* the address keeps the link */ }
      setInvestorToken(null); setAuthState({ status: "loggedIn", user, profile: null });
    }} />;
  }
  if (resetToken) {
    return (
      <LangContext.Provider value={{ lang, t, toggle, setLang }}>
        <ResetPassword token={resetToken} onDone={(askAgain) => {
          try { window.history.replaceState(null, "", window.location.pathname); } catch { /* an old browser: the address keeps the link */ }
          setResetToken(null); setOpenForgot(Boolean(askAgain)); handleLogout();
        }} />
      </LangContext.Provider>
    );
  }

  return (
    <LangContext.Provider value={{ lang, t, toggle, setLang }}>
      {authState.status === "checking" && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 700, fontFamily: "'Inter', sans-serif", color: "#6B7280", fontSize: 13 }}>
          {tx(lang, "正在检查登录状态…", "Checking session…")}
        </div>
      )}
      {authState.status === "loggedOut" && <LoginPage onLoginSuccess={handleLoginSuccess} startForgot={openForgot} />}
      {/* patch-portal-password: a temporary password: choose your own before anything else */}
      {authState.status === "loggedIn" && authState.user.mustChangePassword && (
        <NewPassword token={getStoredToken()} lang={lang} onLogout={handleLogout}
          onDone={(token) => { saveToken(token); getCurrentUser(token).then((user) => loadProfile(token, user)).catch(handleLogout); }} />
      )}
      {/* patch-portals-mfa: two-step sign-in is required for suppliers; until it is on, only the setup */}
      {authState.status === "loggedIn" && !authState.user.mustChangePassword && needsTwoStepSetup(authState.user) && (
        <TwoStepSetup token={getStoredToken()} lang={lang} onLogout={handleLogout}
          onDone={() => { const token = getStoredToken(); getCurrentUser(token).then((user) => loadProfile(token, user)).catch(handleLogout); }} />
      )}
      {authState.status === "loggedIn" && authState.user.role === "investor" && <InvestorApp onLogout={handleLogout} />}{/* patch-investors */}
      {authState.status === "loggedIn" && authState.user.role !== "investor" && !authState.user.mustChangePassword && !needsTwoStepSetup(authState.user) && (
        <SupplierContext.Provider value={{ profile: authState.profile, currentUser: authState.user, onLogout: handleLogout, onSessionExpired: handleLogout, onProfileChanged: (changes) => setAuthState((st) => ({ ...st, profile: st.profile ? { ...st.profile, ...changes } : st.profile })) }}>
          <PortalShell />
        </SupplierContext.Provider>
      )}
    </LangContext.Provider>
  );
}
