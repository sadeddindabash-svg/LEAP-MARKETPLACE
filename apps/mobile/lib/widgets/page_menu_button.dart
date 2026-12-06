// patch-leap-decides-share: the bottom menu's five places (Home, Shop, Cart with its count, Orders, Account) from a ⋮ button, for the pages that have no
// bottom menu: the product page, product comparison, search, category and car parts pages. The same names and icons as the bottom menu.
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../core/app_strings.dart';
import '../core/cart_state.dart';
import '../core/language_state.dart';

class PageMenuButton extends StatelessWidget {
  final Color? iconColor;
  final double iconSize;
  const PageMenuButton({super.key, this.iconColor, this.iconSize = 24});

  @override
  Widget build(BuildContext context) {
    final isAr = context.watch<LanguageState>().isArabic;
    final count = context.watch<CartState>().itemCount;
    // the labels are read here, in build (tr() listens to the language)
    final home = tr(context, 'nav_home'), shop = tr(context, 'nav_shop'), cart = tr(context, 'nav_cart'), orders = tr(context, 'nav_orders'), account = tr(context, 'nav_account');
    PopupMenuItem<String> item(String route, IconData icon, String label, {int badge = 0}) => PopupMenuItem<String>(
          value: route,
          height: 46,
          child: Row(
            children: [
              Icon(icon, size: 21),
              const SizedBox(width: 12),
              Expanded(child: Text(label, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600))),
              if (badge > 0)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
                  decoration: BoxDecoration(color: const Color(0xFFF9B317), borderRadius: BorderRadius.circular(999)),
                  child: Text(badge > 99 ? '99+' : '$badge', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFF241A05))),
                ),
            ],
          ),
        );
    return PopupMenuButton<String>(
      key: const Key('page-menu-button'),
      tooltip: isAr ? 'القائمة' : 'Menu',
      icon: Icon(Icons.more_vert, color: iconColor, size: iconSize),
      position: PopupMenuPosition.under,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      constraints: const BoxConstraints(minWidth: 190),
      onSelected: (route) => context.go(route),
      itemBuilder: (menuContext) => [
        item('/home', Icons.home_outlined, home),
        item('/categories', Icons.grid_view_outlined, shop),
        item('/cart', Icons.shopping_cart_outlined, cart, badge: count),
        item('/orders', Icons.inventory_2_outlined, orders),
        item('/account', Icons.person_outline, account),
      ],
    );
  }
}
