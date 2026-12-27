#!/usr/bin/env node
/* patch-fast-delivery-screens (part 2 of faster delivery: the hub and the apps). Needs patch-fast-delivery (part 1) first.
 *   - Hub portal: each parcel shows how to ship it: a gold "⚡ Faster (buyer paid) · Air express 空运快线" or a blue "Ship by: …"; a "⚡ Faster" filter;
 *     faster parcels still to ship go first (list and Board); the parcel page banner ("don't send it by the cheaper one") and each faster part.
 *   - Hub app (Flutter): the same tag on the list (faster first) and the banner on the parcel page.
 *   - Buyer app (Flutter): the product page switch under the stock box (date, price, Add to cart follow it); the basket tag to switch.
 *   node scripts/patch-fast-delivery-screens.js --write
 */
const DONE = 'Then commit, push and deploy (and build the apps).';
const M = "patch-fast-delivery-screens";
const FILES = [
{
"path": "apps/hub-mobile/lib/features/shipment/shipment_detail_screen.dart",
"edits": [
{
"old": "import '../../widgets/evidence_photo_picker.dart';\nimport 'shipping_cost_card.dart';",
"new": "import '../../widgets/evidence_photo_picker.dart';\nimport '../../widgets/ship_method_tag.dart';      // patch-fast-delivery-screens\nimport 'shipping_cost_card.dart';"
},
{
"old": "    final body = <Widget>[\n      if (shipment.replacementFor != null) ...[",
"new": "    final body = <Widget>[\n      // patch-fast-delivery-screens: how to ship this parcel (gold when the buyer paid for faster delivery)\n      if (shipment.fast || (shipment.shipMethod ?? '').isNotEmpty || (shipment.shipMethodZh ?? '').isNotEmpty) ...[\n        ShipMethodTag(fast: shipment.fast, method: shipment.shipMethod, methodZh: shipment.shipMethodZh, chinese: context.watch<LanguageState>().isChinese, banner: true),\n        const SizedBox(height: 10),\n      ],\n      if (shipment.replacementFor != null) ...["
}
]
},
{
"path": "apps/hub-mobile/lib/features/queue/queue_screen.dart",
"edits": [
{
"old": "import '../../widgets/status_badge.dart';\nimport '../shipment/shipment_detail_screen.dart';",
"new": "import '../../widgets/status_badge.dart';\nimport '../../widgets/ship_method_tag.dart';      // patch-fast-delivery-screens\nimport '../shipment/shipment_detail_screen.dart';"
},
{
"old": "    }\n    return Column(\n      children: filtered\n          .map((s) => Padding(",
"new": "    }\n    // patch-fast-delivery-screens: faster parcels still to ship go first\n    final ordered = [...filtered]..sort((a, b) => (fastWaiting(b.fast, b.status) ? 1 : 0) - (fastWaiting(a.fast, a.status) ? 1 : 0));\n    final chinese = context.watch<LanguageState>().isChinese;\n    return Column(\n      children: ordered\n          .map((s) => Padding("
},
{
"old": "                            Text(s.supplierName, style: const TextStyle(fontSize: 12, color: HubColors.muted)),\n                          ],",
"new": "                            Text(s.supplierName, style: const TextStyle(fontSize: 12, color: HubColors.muted)),\n                            ShipMethodTag(fast: s.fast, method: s.shipMethod, methodZh: s.shipMethodZh, chinese: chinese),      // patch-fast-delivery-screens\n                          ],"
}
]
},
{
"path": "apps/hub-mobile/lib/models/shipment.dart",
"edits": [
{
"old": "  final DateTime? resolvedAt;\n\n  ShipmentSummary({\n    required this.id, required this.status, required this.createdAt, required this.updatedAt,\n    required this.subOrderId, required this.orderId, required this.supplierName,\n    this.replacementFor, this.resolution, this.resolvedAt,\n  });",
"new": "  final DateTime? resolvedAt;\n  // patch-fast-delivery-screens: how the parcel is shipped (the faster method when the buyer paid for it)\n  final bool fast;\n  final String? shipMethod;\n  final String? shipMethodZh;\n\n  ShipmentSummary({\n    required this.id, required this.status, required this.createdAt, required this.updatedAt,\n    required this.subOrderId, required this.orderId, required this.supplierName,\n    this.replacementFor, this.resolution, this.resolvedAt,\n    this.fast = false, this.shipMethod, this.shipMethodZh,\n  });"
},
{
"old": "        resolvedAt: json['resolvedAt'] == null ? null : DateTime.parse(json['resolvedAt'] as String),\n      );",
"new": "        resolvedAt: json['resolvedAt'] == null ? null : DateTime.parse(json['resolvedAt'] as String),\n        fast: json['fast'] == true,\n        shipMethod: json['shipMethod'] as String?,\n        shipMethodZh: json['shipMethodZh'] as String?,\n      );"
},
{
"old": "  final Map<String, List<String>>? draftPhotos;\n",
"new": "  final Map<String, List<String>>? draftPhotos;\n  // patch-fast-delivery-screens: how the parcel is shipped\n  final bool fast;\n  final String? shipMethod;\n  final String? shipMethodZh;\n"
},
{
"old": "    this.replacementFor, this.resolution, this.resolvedAt, this.faultCase, this.deliveredAt, this.delivery, this.draftPhotos,\n  });",
"new": "    this.replacementFor, this.resolution, this.resolvedAt, this.faultCase, this.deliveredAt, this.delivery, this.draftPhotos,\n    this.fast = false, this.shipMethod, this.shipMethodZh,\n  });"
},
{
"old": "            : null,\n      );",
"new": "            : null,\n        fast: json['fast'] == true,\n        shipMethod: json['shipMethod'] as String?,\n        shipMethodZh: json['shipMethodZh'] as String?,\n      );"
}
]
},
{
"path": "apps/hub-mobile/lib/widgets/ship_method_tag.dart",
"create": "// patch-fast-delivery-screens: how a parcel is shipped (Admin > Delivery Rules: each rule's shipping method). A parcel with a part the buyer paid faster\n// delivery for goes by that faster method: a gold \"⚡ Faster (buyer paid)\" tag; otherwise a blue \"Ship by: ...\". The same as the hub portal.\nimport 'package:flutter/material.dart';\n\nString _methodName(String? en, String? zh, bool chinese) {\n  final e = en ?? '';\n  final z = zh ?? '';\n  if (chinese) return z.isNotEmpty && e.isNotEmpty ? '$z $e' : (z.isNotEmpty ? z : e);\n  return e.isNotEmpty && z.isNotEmpty ? '$e $z' : (e.isNotEmpty ? e : z);\n}\n\n/// True when this parcel goes faster and is still to be shipped (it goes to the top of the list).\nbool fastWaiting(bool fast, String status) => fast && status != 'shipped_to_buyer' && status != 'delivered';\n\nclass ShipMethodTag extends StatelessWidget {\n  final bool fast;\n  final String? method;\n  final String? methodZh;\n  final bool chinese;\n  final bool banner;\n  const ShipMethodTag({super.key, required this.fast, this.method, this.methodZh, required this.chinese, this.banner = false});\n\n  @override\n  Widget build(BuildContext context) {\n    final name = _methodName(method, methodZh, chinese);\n    if (!fast && name.isEmpty) return const SizedBox.shrink();\n    final fastLabel = chinese ? '⚡ 加急（买家已付费）' : '⚡ Faster (buyer paid)';\n    final shipBy = chinese ? '运输方式' : 'Ship by';\n    final text = fast ? (name.isEmpty ? fastLabel : '$fastLabel · $name') : '$shipBy: $name';\n    final bg = fast ? (banner ? const Color(0xFFFFF4D6) : const Color(0xFFF8B11B)) : const Color(0xFFE8EEF7);\n    final ink = fast ? const Color(0xFF07202F) : const Color(0xFF1D3F73);\n    if (!banner) {\n      return Container(\n        margin: const EdgeInsets.only(top: 4),\n        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),\n        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8)),\n        child: Text(text, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: ink)),\n      );\n    }\n    final hint = fast\n        ? (chinese ? '请使用此方式发货，不要改用更便宜的方式。' : \"Use this method; don't send it by the cheaper one.\")\n        : (chinese ? '标准运输。' : 'Standard delivery.');\n    return Container(\n      width: double.infinity,\n      padding: const EdgeInsets.all(12),\n      decoration: BoxDecoration(\n        color: bg,\n        borderRadius: BorderRadius.circular(12),\n        border: Border.all(color: fast ? const Color(0xFFF8B11B) : const Color(0xFFC9D6EA), width: fast ? 1.5 : 1),\n      ),\n      child: Column(\n        crossAxisAlignment: CrossAxisAlignment.start,\n        children: [\n          Text(fast ? (name.isEmpty ? fastLabel : '$fastLabel · $shipBy: $name') : '$shipBy: $name',\n              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w900, color: fast ? const Color(0xFF5B3C00) : ink)),\n          const SizedBox(height: 4),\n          Text(hint, style: TextStyle(fontSize: 12.5, color: fast ? const Color(0xFF5B3C00) : ink)),\n        ],\n      ),\n    );\n  }\n}\n"
},
{
"path": "apps/hub-portal/src/ShipMethod.jsx",
"create": "// patch-fast-delivery-screens: how a parcel is shipped (Admin › Delivery Rules: each rule's shipping method). A parcel with a part the buyer paid faster\n// delivery for goes by that faster method (a box cannot go two ways): a gold \"⚡ Faster (buyer paid)\" badge; otherwise a blue \"Ship by: …\".\nimport React from \"react\";\n\nconst T = {\n  en: { fast: \"⚡ Faster (buyer paid)\", shipBy: \"Ship by\", fastHint: \"Use this method; don't send it by the cheaper one.\", stdHint: \"Standard delivery.\", filter: \"⚡ Faster\" },\n  zh: { fast: \"⚡ 加急（买家已付费）\", shipBy: \"运输方式\", fastHint: \"请使用此方式发货，不要改用更便宜的方式。\", stdHint: \"标准运输。\", filter: \"⚡ 加急\" },\n};\nexport const shipText = (lang) => T[lang === \"zh\" ? \"zh\" : \"en\"];\n\n// both names when there are both (the hub reads Chinese; the admin may have typed only one)\nfunction methodName(s, lang) {\n  const en = s.shipMethod || \"\"; const zh = s.shipMethodZh || \"\";\n  if (lang === \"zh\") return zh && en ? `${zh} ${en}` : zh || en;\n  return en && zh ? `${en} ${zh}` : en || zh;\n}\n\n/** Whether the parcel goes faster and is still to be shipped (it goes to the top of the list). */\nexport const fastWaiting = (s) => Boolean(s && s.fast) && ![\"shipped_to_buyer\", \"delivered\"].includes(s.status);\n\n/** The small tag on a parcel card. Nothing when the parcel has no method and is not faster. */\nexport function ShipMethodTag({ s, lang, small = false }) {\n  if (!s || (!s.fast && !s.shipMethod && !s.shipMethodZh)) return null;\n  const x = shipText(lang);\n  const name = methodName(s, lang);\n  return (\n    <span data-testid=\"ship-method-tag\" data-fast={s.fast ? \"true\" : \"false\"} style={{\n      display: \"inline-flex\", alignItems: \"center\", gap: 6, alignSelf: \"flex-start\", borderRadius: 8, fontWeight: 800,\n      fontSize: small ? 10.5 : 11.5, padding: small ? \"2px 7px\" : \"3px 9px\", marginTop: small ? 4 : 0,\n      background: s.fast ? \"#F8B11B\" : \"#E8EEF7\", color: s.fast ? \"#07202F\" : \"#1D3F73\",\n    }}>\n      {s.fast ? x.fast : `${x.shipBy}:`}{name ? <span style={{ fontWeight: s.fast ? 800 : 700 }}>{s.fast ? ` · ${name}` : ` ${name}`}</span> : null}\n    </span>\n  );\n}\n\n/** The banner at the top of a parcel's page. */\nexport function ShipMethodBanner({ shipment, lang }) {\n  if (!shipment || (!shipment.fast && !shipment.shipMethod && !shipment.shipMethodZh)) return null;\n  const x = shipText(lang);\n  const name = methodName(shipment, lang);\n  return (\n    <div data-testid=\"ship-method-banner\" style={{\n      fontSize: 13.5, lineHeight: 1.5, borderRadius: 12, padding: 12, display: \"flex\", flexDirection: \"column\", gap: 4,\n      ...(shipment.fast ? { background: \"#FFF4D6\", border: \"1.5px solid #F8B11B\", color: \"#5B3C00\" } : { background: \"#E8EEF7\", border: \"1px solid #C9D6EA\", color: \"#1D3F73\" }),\n    }}>\n      <div style={{ fontWeight: 900, fontSize: 15 }}>{shipment.fast ? x.fast : x.shipBy}{name ? ` · ${shipment.fast ? `${x.shipBy}: ` : \"\"}${name}` : \"\"}</div>\n      <div style={{ fontSize: 12.5 }}>{shipment.fast ? x.fastHint : x.stdHint}</div>\n    </div>\n  );\n}\n"
},
{
"path": "apps/hub-portal/src/App.jsx",
"edits": [
{
"old": "import { TwoStepSetup, needsTwoStepSetup, TwoStepSecurityCard } from \"./TwoStep\";      // patch-portals-mfa      // patch-two-step-help: TwoStepSecurityCard\nimport { HubMenu, HubBoard, HubStepBar, HubEmptyPane, useHubShipments, menuCounts, shipmentIdFromScan } from \"./HubWorkspace\";      // the new frame: side menu, Board, Shipments workbench",
"new": "import { TwoStepSetup, needsTwoStepSetup, TwoStepSecurityCard } from \"./TwoStep\";      // patch-portals-mfa      // patch-two-step-help: TwoStepSecurityCard\nimport { ShipMethodTag, ShipMethodBanner, fastWaiting, shipText } from \"./ShipMethod\";      // patch-fast-delivery-screens\nimport { HubMenu, HubBoard, HubStepBar, HubEmptyPane, useHubShipments, menuCounts, shipmentIdFromScan } from \"./HubWorkspace\";      // the new frame: side menu, Board, Shipments workbench"
},
{
"old": "\nconst FILTER_IDS = [\"all\", \"awaiting_receipt\", \"in_progress\", \"shipped_to_buyer\", \"delivered\", \"flagged\"];\nconst IN_PROGRESS_STATUSES = [\"received\", \"opened\", \"inspected\", \"packed\"];\n// A confirmed fault whose unit has already left the hub still belongs under \"Flagged\" until the platform closes it.\nconst FLAGGED_STATUSES = [\"flagged\", \"returned_to_supplier\", \"discarded_at_hub\"];\n\n// The number on a queue filter (how many shipments are in it): gold for work coming or at the hub, red for open flags, grey otherwise.\nconst FILTER_TONE = { awaiting_receipt: \"gold\", in_progress: \"gold\", flagged: \"red\" };\nfunction FilterCount({ n, tone, active }) {",
"new": "\nconst FILTER_IDS = [\"all\", \"awaiting_receipt\", \"in_progress\", \"shipped_to_buyer\", \"delivered\", \"flagged\", \"fast\"];      // patch-fast-delivery-screens: + fast (parcels the buyer paid faster delivery for)\nconst IN_PROGRESS_STATUSES = [\"received\", \"opened\", \"inspected\", \"packed\"];\n// A confirmed fault whose unit has already left the hub still belongs under \"Flagged\" until the platform closes it.\nconst FLAGGED_STATUSES = [\"flagged\", \"returned_to_supplier\", \"discarded_at_hub\"];\n\n// The number on a queue filter (how many shipments are in it): gold for work coming or at the hub, red for open flags, grey otherwise.\nconst FILTER_TONE = { awaiting_receipt: \"gold\", in_progress: \"gold\", flagged: \"red\", fast: \"gold\" };\nfunction FilterCount({ n, tone, active }) {"
},
{
"old": "  // the number on each filter: every shipment in it, whatever is typed in the search box\n  const inFilter = (s, id) => (id === \"all\" ? true : id === \"in_progress\" ? IN_PROGRESS_STATUSES.includes(s.status) : id === \"flagged\" ? s.status === \"flagged\" && !s.resolvedAt : s.status === id);      // sent back / thrown away: under \"All\" (patch-hub-flagged-done)\n  const countOf = (id) => shipments.filter((s) => inFilter(s, id)).length;\n\n  const filtered = shipments.filter((s) => {\n    if (filter === \"all\") { /* no status filter */ }\n    else if (filter === \"in_progress\") { if (!IN_PROGRESS_STATUSES.includes(s.status)) return false; }\n    else if (filter === \"flagged\") { if (s.status !== \"flagged\" || s.resolvedAt) return false; } // a flag the platform has CLOSED (however) is no longer an open problem: it stays under \"All\"\n    else if (s.status !== filter) return false;",
"new": "  // the number on each filter: every shipment in it, whatever is typed in the search box\n  const inFilter = (s, id) => (id === \"fast\" ? fastWaiting(s) : id === \"all\" ? true : id === \"in_progress\" ? IN_PROGRESS_STATUSES.includes(s.status) : id === \"flagged\" ? s.status === \"flagged\" && !s.resolvedAt : s.status === id);      // sent back / thrown away: under \"All\" (patch-hub-flagged-done)\n  const countOf = (id) => shipments.filter((s) => inFilter(s, id)).length;\n\n  const filtered = shipments.filter((s) => {\n    if (filter === \"all\") { /* no status filter */ }\n    else if (filter === \"in_progress\") { if (!IN_PROGRESS_STATUSES.includes(s.status)) return false; }\n    else if (filter === \"flagged\") { if (s.status !== \"flagged\" || s.resolvedAt) return false; }\n    else if (filter === \"fast\") { if (!fastWaiting(s)) return false; }      // patch-fast-delivery-screens // a flag the platform has CLOSED (however) is no longer an open problem: it stays under \"All\"\n    else if (s.status !== filter) return false;"
},
{
"old": "    return true;\n  });\n",
"new": "    return true;\n  }).sort((a, b) => Number(fastWaiting(b)) - Number(fastWaiting(a)));      // patch-fast-delivery-screens: faster parcels still to ship go first\n"
},
{
"old": "            }}\n          >{t.filters[id]}{loadState === \"ready\" && <FilterCount n={countOf(id)} tone={FILTER_TONE[id]} active={filter === id} />}</button>\n        ))}",
"new": "            }}\n          >{id === \"fast\" ? shipText(lang).filter : t.filters[id]}{loadState === \"ready\" && <FilterCount n={countOf(id)} tone={FILTER_TONE[id]} active={filter === id} />}</button>\n        ))}"
},
{
"old": "              </div>\n              {note && <div data-testid=\"parcel-note\" style={{ ...body, alignSelf: \"flex-start\", fontSize: 11.5, fontWeight: 800, color: fill.ink, background: fill.chip, borderRadius: 8, padding: \"3px 8px\" }}>↳ {note}</div>}",
"new": "              </div>\n              <ShipMethodTag s={s} lang={lang} />{/* patch-fast-delivery-screens */}\n              {note && <div data-testid=\"parcel-note\" style={{ ...body, alignSelf: \"flex-start\", fontSize: 11.5, fontWeight: 800, color: fill.ink, background: fill.chip, borderRadius: 8, padding: \"3px 8px\" }}>↳ {note}</div>}"
},
{
"old": "        <div data-hub-work=\"\" style={{ flex: \"1 1 420px\", minWidth: 0, display: \"flex\", flexDirection: \"column\", gap: 14 }}>\n          {/* A free REPLACEMENT for a faulty unit (migration 095): handled like any other shipment, but staff are told what it is. */}",
"new": "        <div data-hub-work=\"\" style={{ flex: \"1 1 420px\", minWidth: 0, display: \"flex\", flexDirection: \"column\", gap: 14 }}>\n          <ShipMethodBanner shipment={shipment} lang={lang} />{/* patch-fast-delivery-screens: how to ship this parcel */}\n          {/* A free REPLACEMENT for a faulty unit (migration 095): handled like any other shipment, but staff are told what it is. */}"
},
{
"old": "                    <span style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{item.name} × {item.quantity}</span>\n                  </div>",
"new": "                    <span style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{item.name} × {item.quantity}</span>\n                    {item.fast && <ShipMethodTag s={item} lang={lang} small />}{/* patch-fast-delivery-screens */}\n                  </div>"
}
]
},
{
"path": "apps/hub-portal/src/HubWorkspace.jsx",
"edits": [
{
"old": "import { parcelFill } from \"./parcelColor\";      // patch-hub-parcel-colours\n",
"new": "import { parcelFill } from \"./parcelColor\";      // patch-hub-parcel-colours\nimport { ShipMethodTag, fastWaiting } from \"./ShipMethod\";      // patch-fast-delivery-screens\n"
},
{
"old": "  const x = useText();\n  const list = shipments || [];",
"new": "  const x = useText();\n  const { lang } = useLang();      // patch-fast-delivery-screens\n  const list = shipments || [];"
},
{
"old": "          // patch-hub-newest-first: parcels waiting too long stay on top, then the newest first\n          const cards = list.filter((s) => s.status === col).sort((a, b) => Number(isLate(b)) - Number(isLate(a)) || new Date(b.createdAt || b.updatedAt) - new Date(a.createdAt || a.updatedAt));\n          return (",
"new": "          // patch-hub-newest-first: parcels waiting too long stay on top, then the newest first\n          const cards = list.filter((s) => s.status === col).sort((a, b) => Number(fastWaiting(b)) - Number(fastWaiting(a)) || Number(isLate(b)) - Number(isLate(a)) ||      /* patch-fast-delivery-screens: faster first */ new Date(b.createdAt || b.updatedAt) - new Date(a.createdAt || a.updatedAt));\n          return ("
},
{
"old": "                    <div style={{ fontSize: 11, color: late ? fill.ink : fill.soft, marginTop: 2, fontWeight: late ? 800 : 500 }}>{s.supplierName} · {late ? \"⚠ \" : \"\"}{x.days(waitedDays(s))}</div>\n                  </button>",
"new": "                    <div style={{ fontSize: 11, color: late ? fill.ink : fill.soft, marginTop: 2, fontWeight: late ? 800 : 500 }}>{s.supplierName} · {late ? \"⚠ \" : \"\"}{x.days(waitedDays(s))}</div>\n                    {s.fast && <ShipMethodTag s={s} lang={lang} small />}{/* patch-fast-delivery-screens */}\n                  </button>"
}
]
},
{
"path": "apps/hub-portal/src/ShipMethod.test.jsx",
"create": "// patch-fast-delivery-screens: the hub sees how each parcel is shipped; faster parcels are marked and go first\nimport React from \"react\";\nimport { describe, it, expect } from \"vitest\";\nimport { render, screen } from \"@testing-library/react\";\nimport { ShipMethodTag, ShipMethodBanner, fastWaiting } from \"./ShipMethod\";\n\ndescribe(\"shipping method\", () => {\n  it(\"CRITICAL: a faster parcel: gold badge with the method, in Chinese and English\", () => {\n    const s = { fast: true, shipMethod: \"Air express\", shipMethodZh: \"空运快线\", status: \"received\" };\n    const { rerender } = render(<ShipMethodTag s={s} lang=\"zh\" />);\n    expect(screen.getByTestId(\"ship-method-tag\")).toHaveTextContent(\"⚡ 加急（买家已付费） · 空运快线 Air express\");\n    expect(screen.getByTestId(\"ship-method-tag\").dataset.fast).toBe(\"true\");\n    rerender(<ShipMethodTag s={s} lang=\"en\" />);\n    expect(screen.getByTestId(\"ship-method-tag\")).toHaveTextContent(\"⚡ Faster (buyer paid) · Air express 空运快线\");\n  });\n  it(\"a standard parcel: Ship by: method; none: nothing\", () => {\n    const { rerender, container } = render(<ShipMethodTag s={{ fast: false, shipMethod: \"Air economy\", shipMethodZh: \"空运经济\" }} lang=\"en\" />);\n    expect(screen.getByTestId(\"ship-method-tag\")).toHaveTextContent(\"Ship by: Air economy 空运经济\");\n    rerender(<ShipMethodTag s={{ fast: false, shipMethod: null }} lang=\"en\" />);\n    expect(container.textContent).toBe(\"\");\n  });\n  it(\"the parcel page banner says not to use the cheaper method\", () => {\n    render(<ShipMethodBanner shipment={{ fast: true, shipMethod: \"Air express\", shipMethodZh: \"空运快线\" }} lang=\"zh\" />);\n    expect(screen.getByTestId(\"ship-method-banner\")).toHaveTextContent(\"不要改用更便宜的方式\");\n  });\n  it(\"faster parcels still to ship go first; shipped ones not\", () => {\n    expect(fastWaiting({ fast: true, status: \"inspected\" })).toBe(true);\n    expect(fastWaiting({ fast: true, status: \"shipped_to_buyer\" })).toBe(false);\n    expect(fastWaiting({ fast: false, status: \"received\" })).toBe(false);\n  });\n});\n"
},
{
"path": "apps/mobile/lib/services/api_client.dart",
"edits": [
{
"old": "  /// (the backend merges quantities on repeat adds — see that module).\n  Future<Cart> addCartItem(String cartId, String productId, int quantity, {String? token, String lang = 'en'}) async {\n    final response = await _client.post(\n      Uri.parse('$baseUrl/cart/$cartId/items?lang=$lang'),\n      headers: _authHeaders(token),\n      body: jsonEncode({'productId': productId, 'quantity': quantity}),\n    );",
"new": "  /// (the backend merges quantities on repeat adds — see that module).\n  Future<Cart> addCartItem(String cartId, String productId, int quantity, {String? token, String lang = 'en', bool? fastDelivery}) async {\n    final response = await _client.post(\n      Uri.parse('$baseUrl/cart/$cartId/items?lang=$lang'),\n      headers: _authHeaders(token),\n      body: jsonEncode({'productId': productId, 'quantity': quantity, if (fastDelivery != null) 'fastDelivery': fastDelivery}),      // patch-fast-delivery-screens\n    );\n    return _decodeCart(response);\n  }\n\n  /// patch-fast-delivery-screens: turns faster delivery on or off for a heavy part in the basket.\n  Future<Cart> setCartItemFastDelivery(String cartId, String productId, bool on, {String? token, String lang = 'en'}) async {\n    final response = await _client.put(\n      Uri.parse('$baseUrl/cart/$cartId/items/$productId/fast-delivery?lang=$lang'),\n      headers: _authHeaders(token),\n      body: jsonEncode({'on': on}),\n    );"
}
]
},
{
"path": "apps/mobile/lib/features/catalog/product_screen.dart",
"edits": [
{
"old": "import '../../widgets/newest_products_section.dart';\n",
"new": "import '../../widgets/newest_products_section.dart';\nimport '../../widgets/fast_delivery.dart';      // patch-fast-delivery-screens\n"
},
{
"old": "  bool _isAdding = false;\n  String? _loadedForLanguage;",
"new": "  bool _isAdding = false;\n  bool _fast = false;      // patch-fast-delivery-screens: \"⚡ Faster delivery\" switched on\n  String? _loadedForLanguage;"
},
{
"old": "    try {\n      await cart.addItem(product.id, _qty);\n      // No \"Added to cart\" message: the photo flying to the cart, and its number going up, already say so. A failure is still said (below).",
"new": "    try {\n      await cart.addItem(product.id, _qty, fastDelivery: product.fastDelivery != null ? _fast : null);      // patch-fast-delivery-screens\n      // No \"Added to cart\" message: the photo flying to the cart, and its number going up, already say so. A failure is still said (below)."
},
{
"old": "            onAddToCart: () => _addToCart(product),\n            photoKey: _photoKey,",
"new": "            onAddToCart: () => _addToCart(product),\n            fastOn: _fast,\n            onFastChanged: (v) => setState(() => _fast = v),      // patch-fast-delivery-screens\n            photoKey: _photoKey,"
},
{
"old": "  final GlobalKey photoKey;\n  final VoidCallback onShare;\n\n  const _ProductDetailBody({",
"new": "  final GlobalKey photoKey;\n  final VoidCallback onShare;\n  // patch-fast-delivery-screens\n  final bool fastOn;\n  final ValueChanged<bool> onFastChanged;\n\n  const _ProductDetailBody({"
},
{
"old": "    required this.onShare,\n  });",
"new": "    required this.onShare,\n    this.fastOn = false,\n    required this.onFastChanged,\n  });"
},
{
"old": "    final hasDiscount = product.originalPrice != null && product.originalPrice! > product.price;\n    final discountPercent = hasDiscount ? (((product.originalPrice! - product.price) / product.originalPrice!) * 100).round() : 0;",
"new": "    final hasDiscount = product.originalPrice != null && product.originalPrice! > product.price;\n    // patch-fast-delivery-screens: a heavy part that can go faster (Delivery Rules > Faster delivery): the switch, its date and its price\n    final FastDeliveryOffer? fast = product.fastDelivery != null && product.stockQuantity > 0 && !product.deliveryHidden ? product.fastDelivery : null;\n    final fastActive = fast != null && fastOn;\n    final shownPrice = product.price + (fastActive ? fast!.extraUsd : 0);\n    String shownDate(bool isAr) => fastActive ? Product.dateLabelFor(fast!.days, fast.range, isAr) : product.deliveryDateLabel(isAr);\n    final discountPercent = hasDiscount ? (((product.originalPrice! - product.price) / product.originalPrice!) * 100).round() : 0;"
},
{
"old": "                              : product.stockQuantity <= 5\n                                  ? (_isAr ? 'متبقٍ ${product.stockQuantity} فقط · التسليم: ${product.deliveryDateLabel(true)}' : 'Only ${product.stockQuantity} left · Delivery: ${product.deliveryDateLabel(false)}')\n                                  : (_isAr ? 'متوفر · التسليم: ${product.deliveryDateLabel(true)}' : 'In stock · Delivery: ${product.deliveryDateLabel(false)}'),\n                          style: TextStyle(color: product.stockQuantity > 0 && product.stockQuantity <= 5 ? palette.torque : palette.gauge, fontWeight: product.stockQuantity > 0 && product.stockQuantity <= 5 ? FontWeight.w700 : FontWeight.w400),\n                        ),\n                      ),\n                    ],\n                  ),\n                ),\n                // Real, anonymous supplier signals (#73, #74) -- never",
"new": "                              : product.stockQuantity <= 5\n                                  ? (_isAr ? 'متبقٍ ${product.stockQuantity} فقط · التسليم: ${shownDate(true)}' : 'Only ${product.stockQuantity} left · Delivery: ${shownDate(false)}')\n                                  : (_isAr ? 'متوفر · التسليم: ${shownDate(true)}' : 'In stock · Delivery: ${shownDate(false)}'),\n                          style: TextStyle(color: product.stockQuantity > 0 && product.stockQuantity <= 5 ? palette.torque : palette.gauge, fontWeight: product.stockQuantity > 0 && product.stockQuantity <= 5 ? FontWeight.w700 : FontWeight.w400),\n                        ),\n                      ),\n                    ],\n                  ),\n                ),\n                // patch-fast-delivery-screens: the switch under the stock box (design C); the whole row can be tapped\n                if (fast != null)\n                  Container(\n                    key: const Key('fast-strip'),\n                    margin: const EdgeInsets.only(top: 6),\n                    decoration: BoxDecoration(\n                      color: palette.card,\n                      borderRadius: BorderRadius.circular(10),\n                      border: Border.all(color: fastActive ? const Color(0xFFF8B11B) : palette.line),\n                    ),\n                    child: FastSwitchRow(\n                      on: fastActive,\n                      onChanged: onFastChanged,\n                      extraUsd: fast.extraUsd,\n                      sooner: product.estimatedDeliveryDays - fast.days,\n                      isAr: _isAr,\n                    ),\n                  ),\n                // Real, anonymous supplier signals (#73, #74) -- never"
},
{
"old": "              children: [\n                Text(formatPrice(context, product.price), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 26, color: palette.signal)),\n                if (hasDiscount) ...[",
"new": "              children: [\n                Text(formatPrice(context, shownPrice), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 26, color: palette.signal)),      // patch-fast-delivery-screens: + the extra when on\n                if (fastActive) Text(_isAr ? 'شامل التوصيل الأسرع' : 'incl. faster delivery', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: palette.muted)),\n                if (hasDiscount) ...["
},
{
"old": "                                ? SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2, color: palette.onSignal))\n                                : Text('${_isAr ? \"أضف إلى السلة\" : \"Add to cart\"} · ${formatPrice(context, product.price * qty)}'),\n                          )",
"new": "                                ? SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2, color: palette.onSignal))\n                                : Text('${_isAr ? \"أضف إلى السلة\" : \"Add to cart\"} · ${formatPrice(context, shownPrice * qty)}'),\n                          )"
},
{
"old": "                                        Text(product.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: Colors.white)),\n                                        Text(formatPrice(context, product.price), maxLines: 1, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Color(0xFFF2CA50))),\n                                      ],",
"new": "                                        Text(product.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: Colors.white)),\n                                        Text(formatPrice(context, shownPrice), maxLines: 1, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Color(0xFFF2CA50))),\n                                      ],"
}
]
},
{
"path": "apps/mobile/lib/features/cart/cart_screen.dart",
"edits": [
{
"old": "import '../../widgets/product_title.dart';\n",
"new": "import '../../widgets/product_title.dart';\nimport '../../widgets/fast_delivery.dart';      // patch-fast-delivery-screens\n"
},
{
"old": "                ),\n                if (_fit != null)",
"new": "                ),\n                // patch-fast-delivery-screens: a heavy part's \"⚡ Faster / Standard\" choice, one tap to switch\n                if (item.fastDelivery != null)\n                  CartFastTag(\n                    offer: item.fastDelivery!,\n                    isAr: context.watch<LanguageState>().isArabic,\n                    onSwitch: (on) async {\n                      final messenger = ScaffoldMessenger.of(context);\n                      try {\n                        await cart.setFastDelivery(item.productId, on);\n                      } on ApiException catch (e) {\n                        messenger.showSnackBar(SnackBar(content: Text(e.message)));\n                      }\n                    },\n                  ),\n                if (_fit != null)"
}
]
},
{
"path": "apps/mobile/lib/models/cart_item.dart",
"edits": [
{
"old": "/// the held units and the units added later at today's price.\nclass CartPriceLine {",
"new": "/// the held units and the units added later at today's price.\nimport 'product.dart' show FastDeliveryOffer;      // patch-fast-delivery-screens\n\nclass CartPriceLine {"
},
{
"old": "  final List<CartPriceLine> lines;\n",
"new": "  final List<CartPriceLine> lines;\n  // patch-fast-delivery-screens: null = not offered; on = the buyer chose it (its extra is inside price)\n  final FastDeliveryOffer? fastDelivery;\n"
},
{
"old": "    this.lines = const [],\n  });",
"new": "    this.lines = const [],\n    this.fastDelivery,\n  });"
},
{
"old": "        lines: (json['lines'] as List<dynamic>? ?? const []).map((l) => CartPriceLine.fromJson(l as Map<String, dynamic>)).toList(),\n      );",
"new": "        lines: (json['lines'] as List<dynamic>? ?? const []).map((l) => CartPriceLine.fromJson(l as Map<String, dynamic>)).toList(),\n        fastDelivery: json['fastDelivery'] is Map ? FastDeliveryOffer.fromJson(Map<String, dynamic>.from(json['fastDelivery'] as Map)) : null,\n      );"
}
]
},
{
"path": "apps/mobile/lib/models/product.dart",
"edits": [
{
"old": "  final bool deliveryHidden;\n  final List<String> images;",
"new": "  final bool deliveryHidden;\n  // patch-fast-delivery-screens: a heavy part's \"⚡ Faster delivery\" (the extra in dollars and its days), null when not offered\n  final FastDeliveryOffer? fastDelivery;\n  final List<String> images;"
},
{
"old": "    this.deliveryHidden = false,\n    this.images = const [],",
"new": "    this.deliveryHidden = false,\n    this.fastDelivery,\n    this.images = const [],"
},
{
"old": "        deliveryHidden: json.containsKey('estimatedDeliveryDays') && json['estimatedDeliveryDays'] == null,\n        images: (json['images'] as List?)?.cast<String>() ?? const [],",
"new": "        deliveryHidden: json.containsKey('estimatedDeliveryDays') && json['estimatedDeliveryDays'] == null,\n        fastDelivery: json['fastDelivery'] is Map ? FastDeliveryOffer.fromJson(Map<String, dynamic>.from(json['fastDelivery'] as Map)) : null,\n        images: (json['images'] as List?)?.cast<String>() ?? const [],"
},
{
"old": "    if (deliveryHidden) return isAr ? 'يُحدد لاحقًا' : 'to be confirmed';\n    String one(int days) {\n      final date = DateTime.now().add(Duration(days: days));\n      if (isAr) return '${date.day} ${_monthNamesAr[date.month - 1]}';\n      return '${_monthNamesEn[date.month - 1]} ${date.day}';\n    }\n    final range = estimatedDeliveryRange;\n    if (range != null && range > 0) return '${one(estimatedDeliveryDays - range < 0 ? 0 : estimatedDeliveryDays - range)} – ${one(estimatedDeliveryDays + range)}';\n    return one(estimatedDeliveryDays);\n  }\n}",
"new": "    if (deliveryHidden) return isAr ? 'يُحدد لاحقًا' : 'to be confirmed';\n    return dateLabelFor(estimatedDeliveryDays, estimatedDeliveryRange, isAr);\n  }\n\n  /// patch-fast-delivery-screens: the date for any number of days (the faster date too), the same way as deliveryDateLabel.\n  static String dateLabelFor(int days, int? range, bool isAr) {\n    String one(int d) {\n      final date = DateTime.now().add(Duration(days: d));\n      if (isAr) return '${date.day} ${_monthNamesAr[date.month - 1]}';\n      return '${_monthNamesEn[date.month - 1]} ${date.day}';\n    }\n    if (range != null && range > 0) return '${one(days - range < 0 ? 0 : days - range)} – ${one(days + range)}';\n    return one(days);\n  }\n}\n\n/// patch-fast-delivery-screens: what faster delivery costs (only the shipping difference) and when it arrives (calendar days). [on]: chosen in the basket.\nclass FastDeliveryOffer {\n  final double extraUsd;\n  final int days;\n  final int? range;\n  final int? standardDays;\n  final bool on;\n  const FastDeliveryOffer({required this.extraUsd, required this.days, this.range, this.standardDays, this.on = false});\n  factory FastDeliveryOffer.fromJson(Map<String, dynamic> j) => FastDeliveryOffer(\n        extraUsd: (j['extraUsd'] as num?)?.toDouble() ?? 0,\n        days: (j['days'] as num?)?.toInt() ?? 0,\n        range: (j['range'] as num?)?.toInt(),\n        standardDays: (j['standardDays'] as num?)?.toInt(),\n        on: j['on'] == true,\n      );\n}"
}
]
},
{
"path": "apps/mobile/lib/core/cart_state.dart",
"edits": [
{
"old": "\n  Future<void> addItem(String productId, int quantity) async {\n    if (_cartId == null) return;\n    if (_unselected.remove(productId)) _saveUnselected();          // added again: ticked again\n    _applyCart(await _apiClient.addCartItem(_cartId!, productId, quantity, token: _token, lang: _language));\n    VisitCounter.instance.count('cart', productId: productId, quantity: quantity);      // patch-visitors\n    _errorMessage = null;",
"new": "\n  Future<void> addItem(String productId, int quantity, {bool? fastDelivery}) async {\n    if (_cartId == null) return;\n    if (_unselected.remove(productId)) _saveUnselected();          // added again: ticked again\n    _applyCart(await _apiClient.addCartItem(_cartId!, productId, quantity, token: _token, lang: _language, fastDelivery: fastDelivery));      // patch-fast-delivery-screens: + fastDelivery\n    VisitCounter.instance.count('cart', productId: productId, quantity: quantity);      // patch-visitors\n    _errorMessage = null;\n    notifyListeners();\n  }\n\n  /// patch-fast-delivery-screens: the basket's \"⚡ Faster / Standard\" switch for a heavy part.\n  Future<void> setFastDelivery(String productId, bool on) async {\n    if (_cartId == null) return;\n    _applyCart(await _apiClient.setCartItemFastDelivery(_cartId!, productId, on, token: _token, lang: _language));\n    _errorMessage = null;"
}
]
},
{
"path": "apps/mobile/lib/widgets/fast_delivery.dart",
"create": "// patch-fast-delivery-screens: \"⚡ Faster delivery\" for heavy parts, design C (confirmed with the person via mockup), the same as the website:\n// a row with a switch under the stock box on the product page, and a tag on the basket line (one tap to switch).\nimport 'package:flutter/material.dart';\nimport '../core/currency_state.dart';\nimport '../core/theme.dart';\nimport '../models/product.dart';\n\n/// The whole row can be tapped, not only the small switch.\nclass FastSwitchRow extends StatelessWidget {\n  final bool on;\n  final ValueChanged<bool> onChanged;\n  final double extraUsd;\n  final int sooner;\n  final bool isAr;\n  const FastSwitchRow({super.key, required this.on, required this.onChanged, required this.extraUsd, required this.sooner, required this.isAr});\n\n  @override\n  Widget build(BuildContext context) {\n    final palette = LeapPalette.of(context);\n    final String? sub = sooner <= 0\n        ? null\n        : isAr\n            ? (on ? 'مفعّل: تصلك أسرع بحوالي $sooner أيام' : 'قطعة ثقيلة: تصلك أسرع بحوالي $sooner أيام')\n            : (on ? 'On: it arrives about $sooner days sooner' : 'Heavy part: get it about $sooner days sooner');\n    return Material(\n      color: Colors.transparent,\n      child: InkWell(\n        key: const Key('fast-switch-row'),\n        borderRadius: BorderRadius.circular(10),\n        onTap: () => onChanged(!on),\n        child: Padding(\n          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),\n          child: Row(\n            children: [\n              Switch(value: on, onChanged: onChanged, activeTrackColor: const Color(0xFFF8B11B)),\n              const SizedBox(width: 8),\n              Expanded(\n                child: Column(\n                  crossAxisAlignment: CrossAxisAlignment.start,\n                  children: [\n                    Text(isAr ? '⚡ توصيل أسرع' : '⚡ Faster delivery', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14, color: palette.ink)),\n                    if (sub != null) Text(sub, style: TextStyle(fontSize: 12, color: palette.muted)),\n                  ],\n                ),\n              ),\n              Container(\n                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),\n                decoration: BoxDecoration(color: const Color(0xFFFFF4D6), borderRadius: BorderRadius.circular(999)),\n                child: Text('+${formatPrice(context, extraUsd)}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5, color: Color(0xFF7A5300))),\n              ),\n            ],\n          ),\n        ),\n      ),\n    );\n  }\n}\n\n/// The basket line's choice: \"⚡ Faster · date  [Standard]\" or \"Standard · date  [⚡ Faster +$X]\".\nclass CartFastTag extends StatelessWidget {\n  final FastDeliveryOffer offer;\n  final ValueChanged<bool> onSwitch;\n  final bool isAr;\n  final bool busy;\n  const CartFastTag({super.key, required this.offer, required this.onSwitch, required this.isAr, this.busy = false});\n\n  @override\n  Widget build(BuildContext context) {\n    final on = offer.on;\n    final int? days = on ? offer.days : offer.standardDays;\n    final String? date = days == null ? null : Product.dateLabelFor(days, offer.range, isAr);\n    final fastWord = isAr ? '⚡ أسرع' : '⚡ Faster';\n    final stdWord = isAr ? 'عادي' : 'Standard';\n    final label = on ? fastWord : stdWord;\n    final action = on ? stdWord : '$fastWord +${formatPrice(context, offer.extraUsd)}';\n    return Container(\n      key: const Key('cart-fast-tag'),\n      margin: const EdgeInsets.only(top: 6),\n      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),\n      decoration: BoxDecoration(color: on ? const Color(0xFFFFF4D6) : const Color(0xFFEEF0F3), borderRadius: BorderRadius.circular(999)),\n      child: Wrap(\n        crossAxisAlignment: WrapCrossAlignment.center,\n        spacing: 6,\n        children: [\n          Text(date == null ? label : '$label · $date', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: on ? const Color(0xFF7A5300) : const Color(0xFF4B5563))),\n          GestureDetector(\n            key: const Key('cart-fast-switch'),\n            onTap: busy ? null : () => onSwitch(!on),\n            child: Text(action, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: Color(0xFF0B3146), decoration: TextDecoration.underline)),\n          ),\n        ],\n      ),\n    );\n  }\n}\n"
}
];

const fs = require('fs'); const path = require('path');
const WRITE = process.argv.includes('--write'); const ROOT = path.resolve(__dirname, '..');
const out = []; let failed = false; const todo = [];
for (const f of FILES) {
  const full = path.join(ROOT, f.path);
  if (f.create != null) {
    if (fs.existsSync(full)) { const cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); if (cur === f.create) { out.push(`already   ${f.path}`); continue; } failed = true; out.push(`REFUSED   ${f.path}: a different file is already there, so nothing was changed. Send this file.`); continue; }
    todo.push({ full, text: f.create, crlf: false }); out.push(`create    ${f.path}`); continue;
  }
  if (!fs.existsSync(full)) { failed = true; out.push(`REFUSED   ${f.path}: the file is missing, so nothing was changed.`); continue; }
  const raw = fs.readFileSync(full, 'utf8'); const crlf = raw.includes('\r\n'); let t = raw.replace(/\r\n/g, '\n');
  if (t.includes(M)) { out.push(`already   ${f.path}`); continue; }
  let bad = null;
  for (const e of f.edits) { const n = t.split(e.old).length - 1; if (n !== 1) { bad = e.old.split('\n').find((l) => l.trim()) || e.old; break; } t = t.replace(e.old, () => e.new); }
  if (bad) { failed = true; out.push(`REFUSED   ${f.path}: this part was not found: "${bad.trim().slice(0, 120)}", so nothing was changed. Send this file.`); continue; }
  todo.push({ full, text: t, crlf }); out.push(`change    ${f.path} (${f.edits.length} edits)`);
}
console.log(out.join('\n'));
if (failed) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
if (WRITE) for (const x of todo) { fs.mkdirSync(path.dirname(x.full), { recursive: true }); fs.writeFileSync(x.full, x.crlf ? x.text.replace(/\n/g, '\r\n') : x.text); }
console.log(WRITE ? (todo.length ? '\nDone. ' + DONE : '\nNothing to do: already applied.') : '\nDry run: nothing written. Add --write to apply.');
