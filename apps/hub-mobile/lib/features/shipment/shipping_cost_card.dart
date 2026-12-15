import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/language_state.dart';
import '../../core/theme.dart';
import '../../services/api_client.dart';
import '../../widgets/evidence_photo_picker.dart';

/// The "Shipping cost" step (migration 127), exactly as the web hub portal's ShippingCostCard.jsx: once the parcel is packed, before it is
/// shipped to the buyer, the hub enters what it paid the carrier, in its own currency. The hub never sees the planned cost, nor an amount
/// after saving: only whether it may ship. A parcel dearer than planned needs a photo of it with its size and weight written on it, then
/// waits for Leap's approval. [onChange] tells the screen whether "Shipped to buyer" may be pressed.
class ShippingCostCard extends StatefulWidget {
  final String shipmentId;
  final String token;
  final void Function(bool mayShip) onChange;
  const ShippingCostCard({super.key, required this.shipmentId, required this.token, required this.onChange});

  @override
  State<ShippingCostCard> createState() => _ShippingCostCardState();
}

class _CostText {
  final String title, hint, amount, currency, carrier, carrierPlaceholder, receipt, save, saving, cleared, waiting, needsPhoto, parcelPhoto, sendPhoto,
      sentBack, note, errAmount, errCarrier, errPhoto, only;
  const _CostText({
    required this.title, required this.hint, required this.amount, required this.currency, required this.carrier, required this.carrierPlaceholder,
    required this.receipt, required this.save, required this.saving, required this.cleared, required this.waiting, required this.needsPhoto,
    required this.parcelPhoto, required this.sendPhoto, required this.sentBack, required this.note, required this.errAmount, required this.errCarrier,
    required this.errPhoto, required this.only,
  });
}

const _text = {
  'zh': _CostText(
    title: '运费', hint: '请填写您实际支付给承运商的运费。保存后才能发货给买家。',
    amount: '实际支付的运费', currency: '币种', carrier: '承运商', carrierPlaceholder: '例如 Aramex', receipt: '收据照片（可选）',
    save: '发送运费', saving: '发送中…',      // patch-parcel-cost-order
    cleared: '运费已记录。可以发货。', waiting: '运费已发送给 Leap 审核。请先不要发货：审核通过后会通知您。',
    needsPhoto: 'Leap 需要包裹照片：请拍摄包裹，并在包裹上写明尺寸（长×宽×高）和重量。', parcelPhoto: '包裹照片（写明尺寸和重量），1 至 4 张', sendPhoto: '发送照片',
    sentBack: 'Leap 要求您重新填写运费。', note: '说明：',
    errAmount: '请填写大于 0 的运费。', errCarrier: '请填写承运商。', errPhoto: '请先拍摄包裹照片。', only: '金额仅 Leap 管理员可见。',
  ),
  'en': _CostText(
    title: 'Shipping cost', hint: 'Enter what you paid the carrier for this parcel. It can be shipped to the buyer once it is saved.',
    amount: 'What you paid the carrier', currency: 'Currency', carrier: 'Carrier', carrierPlaceholder: 'for example Aramex', receipt: 'Receipt photo (optional)',
    save: 'Send the cost', saving: 'Sending…',      // patch-parcel-cost-order
    cleared: 'Cost recorded. You can ship this parcel.', waiting: 'Sent to Leap to check. Do not ship this parcel yet: you will see here when you can.',
    needsPhoto: 'Leap asks for photos of the parcel with its size (L×W×H) and weight written on it.', parcelPhoto: 'Parcel photos (size and weight written on it), 1 to 4', sendPhoto: 'Send the photos',
    sentBack: 'Leap asked you to enter the shipping cost again.', note: 'Note:',
    errAmount: 'Enter what you paid, a number above 0.', errCarrier: 'Enter the carrier.', errPhoto: 'Take the parcel photo first.', only: "Only Leap's admins see the amounts.",
  ),
};

class _ShippingCostCardState extends State<ShippingCostCard> {
  Map<String, dynamic>? _status;
  final _amountController = TextEditingController();
  final _carrierController = TextEditingController();
  String _currency = '';
  List<String> _receipt = [];
  List<String> _parcelPhoto = [];
  bool _uploadingReceipt = false;
  bool _uploadingParcel = false;
  bool _saving = false;
  String? _error;
  // patch-parcel-cost-change: the hub changes the amount until the parcel is shipped
  bool _changing = false;
  final _newAmountController = TextEditingController();
  final _whyController = TextEditingController();

  // read again every 5 seconds, so Leap's approval (or a request to enter it again) appears by itself; what is being typed is not touched
  Timer? _refreshTimer;

  @override
  void initState() {
    super.initState();
    _load();
    _refreshTimer = Timer.periodic(const Duration(seconds: 5), (_) async {
      if (!mounted || _saving) return;
      try {
        final s = await ApiClient().fetchParcelCost(widget.token, widget.shipmentId);
        if (mounted && jsonEncode(s) != jsonEncode(_status)) _take(s);
      } on ApiException {
        // quiet: the card keeps what it has
      }
    });
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    _amountController.dispose();
    _carrierController.dispose();
    _newAmountController.dispose();
    _whyController.dispose();
    super.dispose();
  }

  void _take(Map<String, dynamic> status) {
    setState(() {
      _status = status;
      if (_currency.isEmpty) _currency = (status['lastCurrency'] as String?) ?? 'USD';
    });
    widget.onChange(status['mayShip'] == true);
  }

  Future<void> _load() async {
    try {
      _take(await ApiClient().fetchParcelCost(widget.token, widget.shipmentId));
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _save(_CostText x) async {
    final amount = double.tryParse(_amountController.text.trim().replaceAll(',', '.'));
    if (amount == null || amount <= 0) { setState(() => _error = x.errAmount); return; }
    if (_carrierController.text.trim().isEmpty) { setState(() => _error = x.errCarrier); return; }
    setState(() { _saving = true; _error = null; });
    try {
      _take(await ApiClient().saveParcelCost(widget.token, widget.shipmentId, {
        'amount': amount, 'currency': _currency, 'carrier': _carrierController.text.trim(),
        if (_receipt.isNotEmpty) 'receiptPhoto': _receipt.first,
      }));
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _sendChange(_CostText x) async {      // patch-parcel-cost-change
    final amount = double.tryParse(_newAmountController.text.trim().replaceAll(',', '.'));
    if (amount == null || amount <= 0) { setState(() => _error = x.errAmount); return; }
    setState(() { _saving = true; _error = null; });
    try {
      final next = await ApiClient().saveParcelCost(widget.token, widget.shipmentId, {
        'change': true, 'amount': amount, 'currency': _currency, if (_whyController.text.trim().isNotEmpty) 'why': _whyController.text.trim(),
      });
      _take({'currencies': _status?['currencies'], 'lastCurrency': _status?['lastCurrency'], ...next});
      if (mounted) setState(() { _changing = false; _newAmountController.clear(); _whyController.clear(); });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _sendPhoto(_CostText x) async {
    if (_parcelPhoto.isEmpty) { setState(() => _error = x.errPhoto); return; }
    setState(() { _saving = true; _error = null; });
    try {
      _take(await ApiClient().saveParcelCost(widget.token, widget.shipmentId, {'parcelPhotos': _parcelPhoto}));      // patch-parcel-cost-order: 1 to 4
      if (mounted) setState(() => _parcelPhoto = []);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _banner(Color bg, Color fg, String text) => Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8)),
        child: Text(text, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: fg)),
      );

  Widget _label(String text) => Padding(
        padding: const EdgeInsets.only(top: 14, bottom: 6),
        child: Text(text.toUpperCase(), style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: HubColors.muted)),
      );

  Widget _button(String text, VoidCallback? onPressed) => SizedBox(
        width: double.infinity,
        child: ElevatedButton(
          onPressed: onPressed,
          style: ElevatedButton.styleFrom(backgroundColor: onPressed == null ? const Color(0xFFD1D5DB) : HubColors.ink),
          child: Text(text),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final x = _text[context.watch<LanguageState>().language] ?? _text['en']!;
    final status = _status;
    if (status == null) {
      return _error == null ? const SizedBox.shrink() : Text(_error!, style: const TextStyle(fontSize: 12.5, color: HubColors.red));
    }
    final state = status['state'] as String? ?? 'missing';
    final mayShip = status['mayShip'] == true;
    final editing = state == 'missing' || state == 'sent_back';
    final currencies = ((status['currencies'] as List?) ?? const ['USD']).map((c) => c.toString()).toList();
    final note = status['adminNote'] as String?;
    final canChange = status['canChange'] == true;      // patch-parcel-cost-change
    final zh = context.watch<LanguageState>().language == 'zh';
    return Container(
      key: const Key('shipping-cost-card'),
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(color: HubColors.card, border: Border.all(color: mayShip ? HubColors.line : HubColors.signal), borderRadius: BorderRadius.circular(12)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(x.title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: HubColors.ink)),
          const SizedBox(height: 6),
          if (mayShip) _banner(HubColors.gaugeBg, const Color(0xFF14532D), '✓ ${x.cleared}'),
          if (state == 'waiting') _banner(HubColors.amberBg, const Color(0xFF5C4306), '⏸ ${x.waiting}'),
          if (state == 'sent_back') _banner(HubColors.redBg, HubColors.red, note == null ? x.sentBack : '${x.sentBack} ${x.note} $note'),
          if (state == 'needs_photo') ...[
            _banner(HubColors.amberBg, const Color(0xFF5C4306), x.needsPhoto),
            if (note != null) ...[const SizedBox(height: 8), _banner(const Color(0xFFF3F4F6), HubColors.ink, '${x.note} $note')],      // patch-parcel-cost-order: Leap's note
            _label(x.parcelPhoto),
            EvidencePhotoPicker(
              photoUrls: _parcelPhoto,
              onAdd: (url) => setState(() { if (_parcelPhoto.length < 4) _parcelPhoto = [..._parcelPhoto, url]; }),
              onRemove: (url) => setState(() => _parcelPhoto = _parcelPhoto.where((u) => u != url).toList()),
              isUploading: _uploadingParcel,
              onUploadingChanged: (v) => setState(() => _uploadingParcel = v),
              onError: (msg) => setState(() => _error = msg),
              token: widget.token,
            ),
            if (_error != null) ...[const SizedBox(height: 10), Text(_error!, style: const TextStyle(fontSize: 12.5, color: HubColors.red))],
            const SizedBox(height: 14),
            _button(_saving ? x.saving : x.sendPhoto, _saving ? null : () => _sendPhoto(x)),
          ],
          if (editing) ...[
            const SizedBox(height: 4),
            Text(x.hint, style: const TextStyle(fontSize: 12.5, color: HubColors.muted)),
            _label(x.amount),
            TextField(controller: _amountController, keyboardType: const TextInputType.numberWithOptions(decimal: true)),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  flex: 2,
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    _label(x.currency),
                    DropdownButtonFormField<String>(
                      value: currencies.contains(_currency) ? _currency : currencies.first,
                      items: currencies.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
                      onChanged: (v) => setState(() => _currency = v ?? _currency),
                    ),
                  ]),
                ),
                const SizedBox(width: 10),
                Expanded(
                  flex: 3,
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    _label(x.carrier),
                    TextField(controller: _carrierController, decoration: InputDecoration(hintText: x.carrierPlaceholder)),
                  ]),
                ),
              ],
            ),
            _label(x.receipt),
            EvidencePhotoPicker(
              photoUrls: _receipt,
              onAdd: (url) => setState(() => _receipt = [url]),
              onRemove: (url) => setState(() => _receipt = []),
              isUploading: _uploadingReceipt,
              onUploadingChanged: (v) => setState(() => _uploadingReceipt = v),
              onError: (msg) => setState(() => _error = msg),
              token: widget.token,
            ),
            if (_error != null) ...[const SizedBox(height: 10), Text(_error!, style: const TextStyle(fontSize: 12.5, color: HubColors.red))],
            const SizedBox(height: 14),
            _button(_saving ? x.saving : x.save, _saving ? null : () => _save(x)),
            const SizedBox(height: 8),
            Text(x.only, style: const TextStyle(fontSize: 11, color: HubColors.muted)),
          ],
          if (canChange && !_changing) ...[      // patch-parcel-cost-change
            const SizedBox(height: 12),
            OutlinedButton(key: const Key('cost-change'), onPressed: () => setState(() { _changing = true; _error = null; }), child: Text(zh ? '✎ 修改金额' : '✎ Change the amount')),
          ],
          if (canChange && _changing) ...[
            const SizedBox(height: 12),
            Text(zh ? '修改金额' : 'Change the amount', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: HubColors.ink)),
            const SizedBox(height: 4),
            Text(state == 'cleared'
                ? (zh ? '如果新金额超出预算，将发送给 Leap 审核，审核通过前不能发货。' : 'If the new amount is over budget, it goes to Leap and you cannot ship until Leap approves.')
                : (zh ? '新金额会再次发送给 Leap 审核。' : 'It goes to Leap again with the new amount. Leap sees both amounts.'),
                style: const TextStyle(fontSize: 12.5, color: HubColors.muted)),
            _label(zh ? '新金额' : 'New amount'),
            Row(children: [
              Expanded(flex: 3, child: TextField(key: const Key('cost-change-amount'), controller: _newAmountController, keyboardType: const TextInputType.numberWithOptions(decimal: true))),
              const SizedBox(width: 10),
              Expanded(
                flex: 2,
                child: DropdownButtonFormField<String>(
                  value: currencies.contains(_currency) ? _currency : currencies.first,
                  items: currencies.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
                  onChanged: (v) => setState(() => _currency = v ?? _currency),
                ),
              ),
            ]),
            _label(zh ? '原因（可选）' : 'Why (optional)'),
            TextField(controller: _whyController, decoration: InputDecoration(hintText: zh ? '例如：承运商给了折扣' : 'for example: the carrier gave a discount')),
            if (_error != null) ...[const SizedBox(height: 10), Text(_error!, style: const TextStyle(fontSize: 12.5, color: HubColors.red))],
            const SizedBox(height: 12),
            _button(_saving ? x.saving : (zh ? '发送新金额' : 'Send the new amount'), _saving ? null : () => _sendChange(x)),
            TextButton(onPressed: () => setState(() { _changing = false; _error = null; }), child: Text(zh ? '取消' : 'Cancel')),
          ],
        ],
      ),
    );
  }
}
