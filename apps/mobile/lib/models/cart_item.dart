/// Mirrors the item shape returned by every services/api/cart endpoint
/// (GET, POST, PATCH, DELETE all return this same shape — see that
/// module's header comment for why).
/// One price line of a basket part (Pricing > Discount rules > Rules): during a checkout hold a part can have two,
/// the held units and the units added later at today's price.
import 'product.dart' show FastDeliveryOffer;      // patch-fast-delivery-screens

class CartPriceLine {
  final int quantity;
  final double price;
  final bool held;
  final bool lowered;
  final bool isNew;
  final double? originalPrice;
  const CartPriceLine({required this.quantity, required this.price, this.held = false, this.lowered = false, this.isNew = false, this.originalPrice});
  factory CartPriceLine.fromJson(Map<String, dynamic> j) => CartPriceLine(
        quantity: (j['quantity'] as num).toInt(),
        price: (j['price'] as num).toDouble(),
        held: j['held'] as bool? ?? false,
        lowered: j['lowered'] as bool? ?? false,
        isNew: j['isNew'] as bool? ?? false,
        originalPrice: (j['originalPrice'] as num?)?.toDouble(),
      );
}

class CartItem {
  final String productId;
  final int quantity;
  final String name;
  /// The title in parts (patch-name-car-part); null from an older server.
  final Map<String, dynamic>? fitTitle;
  final double price;
  // Confirmed with the person: mirrors Product's own originalPrice --
  // null means no real discount rule currently matches this item.
  final double? originalPrice;
  // Confirmed with the person: true only while a checkout price lock
  // is active AND the real, live price has genuinely diverged from
  // the real locked snapshot -- the displayed price stays the
  // locked one regardless; this is purely an informational flag.
  final bool priceChanged;
  final String currencyCode;
  final String? supplierName;
  // Real primary product image (new) -- closes a real gap: no image
  // at all was available for a cart item before, only its name as
  // plain text.
  final String? imageUrl;
  // Real, live stock quantity (new) -- lets the UI warn/clamp a buyer
  // before checkout, rather than the only real guard being order
  // placement's own atomic stock check. See services/api/src/modules/
  // cart/routes.js's own comment on why this is an early warning, not
  // a reservation (stock isn't held per-cart anywhere in this schema).
  final int stockQuantity;
  // Real weight (#23) -- null when a real product has no real weight
  // on file, never a fabricated default.
  final double? weightKg;
  // From a quotation ("Order these parts", migration 141): its number, who it is for and its car. Null: a part from the catalogue.
  final String? quotationId;
  final String? quotationParty;
  final String? quotationCar;
  // its price lines; `price` is their average, so price x quantity is still the line total
  final List<CartPriceLine> lines;
  // patch-fast-delivery-screens: null = not offered; on = the buyer chose it (its extra is inside price)
  final FastDeliveryOffer? fastDelivery;

  const CartItem({
    required this.productId,
    required this.quantity,
    required this.name,
    this.fitTitle,
    required this.price,
    this.originalPrice,
    this.priceChanged = false,
    required this.currencyCode,
    required this.stockQuantity,
    this.supplierName,
    this.imageUrl,
    this.weightKg,
    this.quotationId,
    this.quotationParty,
    this.quotationCar,
    this.lines = const [],
    this.fastDelivery,
  });

  double get lineTotal => price * quantity;
  // Confirmed with the person: pre-discount total for this line --
  // falls back to price when no real discount applies, so summing
  // this across every item always gives a correct "before discount"
  // total regardless of which items are actually discounted.
  double get lineOriginalTotal => (originalPrice ?? price) * quantity;

  factory CartItem.fromJson(Map<String, dynamic> json) => CartItem(
        productId: json['productId'] as String,
        quantity: json['quantity'] as int,
        name: json['name'] as String,
        fitTitle: json['fitTitle'] is Map ? Map<String, dynamic>.from(json['fitTitle'] as Map) : null,
        price: (json['price'] as num).toDouble(),
        originalPrice: json['originalPrice'] == null ? null : (json['originalPrice'] as num).toDouble(),
        priceChanged: json['priceChanged'] as bool? ?? false,
        currencyCode: json['currencyCode'] as String? ?? 'USD',
        stockQuantity: json['stockQuantity'] as int? ?? 0,
        supplierName: json['supplierName'] as String?,
        imageUrl: json['imageUrl'] as String?,
        weightKg: (json['weightKg'] as num?)?.toDouble(),
        quotationId: (json['quotation'] as Map<String, dynamic>?)?['id'] as String?,
        quotationParty: (json['quotation'] as Map<String, dynamic>?)?['partyName'] as String?,
        quotationCar: (json['quotation'] as Map<String, dynamic>?)?['car'] as String?,
        lines: (json['lines'] as List<dynamic>? ?? const []).map((l) => CartPriceLine.fromJson(l as Map<String, dynamic>)).toList(),
        fastDelivery: json['fastDelivery'] is Map ? FastDeliveryOffer.fromJson(Map<String, dynamic>.from(json['fastDelivery'] as Map)) : null,
      );
}
