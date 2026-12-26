import { orderName, displayName } from '../utils/gujarati';
import { isMix, mixDetails, mixKg } from '../utils/masalo';
import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Keyboard,
  Linking,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { Product, ProductUnit, PurchaseOrder, PurchaseOrderItem } from '../types';
import {
  formatDate,
  formatQuantityWithUnit,
  formatWeight,
  getTodayDateString,
} from '../utils/formatters';
import { ProductSearchModal } from '../components/ProductSearchModal';
import { DatePickerModal } from '../components/DatePickerModal';

export const ShopOrderScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { products, purchaseOrders, savePurchaseOrder } = useApp();

  const [orderItems, setOrderItems] = useState<PurchaseOrderItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [activeUnit, setActiveUnit] = useState<ProductUnit>('kg');
  const [quantityInput, setQuantityInput] = useState('1');
  const [shopName, setShopName] = useState('');
  const [orderDate, setOrderDate] = useState(getTodayDateString());
  const [notes, setNotes] = useState('');

  // Modals
  const [productPickerVisible, setProductPickerVisible] = useState(false);
  const [historyPickerVisible, setHistoryPickerVisible] = useState(false);
  const [datePickerVisible, setDatePickerVisible] = useState(false);

  const mixing = isMix(selectedProduct?.name) && activeUnit === 'kg';
  const numQty = parseFloat(quantityInput) || 0;

  // Check if currently selected product already exists in the order
  const existingItemIndex = selectedProduct
    ? orderItems.findIndex(
        (it) =>
          it.productId === selectedProduct.id ||
          it.productName.toLowerCase() === selectedProduct.name.toLowerCase()
      )
    : -1;
  const existingOrderItem = existingItemIndex >= 0 ? orderItems[existingItemIndex] : null;

  const handleSelectProduct = (prod: Product) => {
    setSelectedProduct(prod);
    const existing = orderItems.find(
      (it) =>
        it.productId === prod.id ||
        it.productName.toLowerCase() === prod.name.toLowerCase()
    );
    if (existing) {
      // Pre-fill with existing quantity and unit so user can easily review or override
      setActiveUnit((existing.unit as ProductUnit) || prod.unit || 'kg');
      setQuantityInput(existing.quantityKg.toString());
    } else {
      const unit = prod.unit || 'kg';
      setActiveUnit(unit);
      setQuantityInput(isMix(prod.name) && unit === 'kg' ? String(mixKg) : '1');
    }
  };

  const handleAddItem = () => {
    if (!selectedProduct) {
      Alert.alert('Select Item', 'Please select a product to add to your order.');
      return;
    }
    if (mixing && (!Number.isFinite(numQty) || Math.abs(numQty / mixKg - Math.round(numQty / mixKg)) > 1e-8)) {
      Alert.alert('Aakho garam masalo', 'Use multiples of 350 g (0.35 kg).');
      return;
    }
    if (numQty <= 0) {
      Alert.alert('Invalid Quantity', 'Please enter a valid quantity greater than 0.');
      return;
    }

    if (existingItemIndex >= 0) {
      // OVERRIDE the existing item with the newly specified quantity and unit
      const updated = [...orderItems];
      updated[existingItemIndex] = {
        ...updated[existingItemIndex],
        quantityKg: numQty,
        unit: activeUnit,
      };
      setOrderItems(updated);
    } else {
      const newItem: PurchaseOrderItem = {
        id: 'po_item_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        quantityKg: numQty,
        unit: activeUnit,
      };
      // Prepend to top so the newly added item is immediately visible
      setOrderItems((prev) => [newItem, ...prev]);
    }

    setSelectedProduct(null);
    setQuantityInput('1');
    Keyboard.dismiss();
  };

  const handleRemoveItem = (index: number) => {
    setOrderItems((prev) => {
      const updated = [...prev];
      updated.splice(index, 1);
      return updated;
    });
  };

  const handleUpdateItemQty = (index: number, delta: number) => {
    setOrderItems((prev) => {
      const updated = [...prev];
      const change = isMix(updated[index].productName) && updated[index].unit === 'kg' ? Math.sign(delta) * mixKg : delta;
      const newQty = Math.round((updated[index].quantityKg + change) * 1000) / 1000;
      if (newQty <= 0) {
        updated.splice(index, 1);
      } else {
        updated[index] = { ...updated[index], quantityKg: newQty };
      }
      return updated;
    });
  };

  const handleClearOrder = () => {
    Alert.alert('Clear Order', 'Are you sure you want to remove all items from this order?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear All',
        style: 'destructive',
        onPress: () => {
          setOrderItems([]);
          setSelectedProduct(null);
          setQuantityInput('1');
        },
      },
    ]);
  };

  const handleLoadFromPrevious = (prevOrder: PurchaseOrder) => {
    setShopName(prevOrder.shopName || '');
    const clonedItems: PurchaseOrderItem[] = prevOrder.items.map((it) => ({
      id: 'po_item_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
      productId: it.productId,
      productName: it.productName,
      quantityKg: it.quantityKg,
      unit: it.unit || 'kg',
    }));
    setOrderItems(clonedItems);
    setHistoryPickerVisible(false);
    Alert.alert(
      'Order Loaded',
      `Loaded ${clonedItems.length} items from previous order (${formatDate(prevOrder.date)}). You can adjust quantities and add or remove items.`
    );
  };

  const generateWhatsAppMessage = () => {
    const formattedDate = formatDate(orderDate);
    const headerTitle = shopName.trim()
      ? `*ORDER - ${shopName.trim()}* (${formattedDate})`
      : `*ORDER* (${formattedDate})`;

    let msg = `${headerTitle}\n\n`;

    orderItems.forEach((item) => {
      msg += `• ${orderName(item, products)} : ${formatQuantityWithUnit(item.quantityKg, item.unit)}\n`;
      if (isMix(item.productName) && item.unit === 'kg') msg += `  ${mixDetails(item.quantityKg)}\n`;
    });

    const totalWeight = orderItems.reduce((acc, item) => acc + item.quantityKg, 0);
    msg += `\nTotal: ${orderItems.length} items (${formatWeight(totalWeight)})`;

    return msg;
  };

  const handleSaveOrderOnly = async () => {
    if (orderItems.length === 0) {
      Alert.alert('Empty Order', 'Please add at least one item before saving.');
      return;
    }

    try {
      const saved = await savePurchaseOrder({
        date: orderDate,
        shopName: shopName.trim(),
        items: orderItems,
        notes: notes.trim() || undefined,
      });

      Alert.alert(
        'Order Saved! ✅',
        `Purchase order ${saved.orderNumber} saved successfully. You can view and track it anytime in the History tab.`,
        [
          {
            text: 'Start New Order',
            onPress: () => {
              setOrderItems([]);
              setShopName('');
              setNotes('');
              setSelectedProduct(null);
            },
          },
          { text: 'Keep Current', style: 'cancel' },
        ]
      );
    } catch {
      Alert.alert('Error', 'Failed to save purchase order.');
    }
  };

  const handleShareWhatsApp = async () => {
    if (orderItems.length === 0) {
      Alert.alert('Empty Order', 'Please add at least one item before sending.');
      return;
    }

    // Auto save order to history first
    try {
      await savePurchaseOrder({
        date: orderDate,
        shopName: shopName.trim(),
        items: orderItems,
        notes: notes.trim() || undefined,
      });
    } catch {
      // Continue dispatch even if background save had an issue
    }

    const message = generateWhatsAppMessage();
    const whatsappUrl = `whatsapp://send?text=${encodeURIComponent(message)}`;

    try {
      const supported = await Linking.canOpenURL(whatsappUrl);
      if (supported) {
        await Linking.openURL(whatsappUrl);
      } else {
        await Share.share({
          message,
          title: 'Purchase Order Details',
        });
      }
    } catch {
      await Share.share({
        message,
        title: 'Purchase Order Details',
      });
    }
  };

  const totalWeight = orderItems.reduce((acc, item) => acc + item.quantityKg, 0);

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Compact Top Bar: Date + Vendor Name + Quick History Icon */}
        <View style={styles.compactTopBar}>
          <TouchableOpacity
            style={styles.compactDateBtn}
            onPress={() => setDatePickerVisible(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="calendar-outline" size={13} color="#0f172a" />
            <Text style={styles.compactDateText}>{formatDate(orderDate)}</Text>
          </TouchableOpacity>

          <View style={styles.compactVendorInputBox}>
            <Ionicons name="storefront-outline" size={14} color="#64748b" />
            <TextInput
              style={styles.compactVendorInput}
              placeholder="Shop / Vendor Name (Optional)..."
              placeholderTextColor="#94a3b8"
              value={shopName}
              onChangeText={setShopName}
            />
            {shopName.length > 0 && (
              <TouchableOpacity onPress={() => setShopName('')}>
                <Ionicons name="close-circle" size={15} color="#94a3b8" />
              </TouchableOpacity>
            )}
          </View>

          {purchaseOrders.length > 0 && (
            <TouchableOpacity
              style={styles.compactHistoryIconBtn}
              onPress={() => setHistoryPickerVisible(true)}
              activeOpacity={0.7}
            >
              <Ionicons name="time-outline" size={16} color="#0f172a" />
            </TouchableOpacity>
          )}
        </View>

        {/* Compact Add/Override Item Entry Card */}
        <View style={styles.compactEntryCard}>
          {/* Row 1: Product Picker + Unit Chips */}
          <View style={styles.entryRow1}>
            <TouchableOpacity
              style={[
                styles.compactProductPicker,
                selectedProduct && styles.compactProductPickerSelected,
                existingOrderItem && styles.compactProductPickerOverride,
              ]}
              onPress={() => setProductPickerVisible(true)}
              activeOpacity={0.8}
            >
              <Ionicons
                name="basket"
                size={16}
                color={existingOrderItem ? '#ea580c' : selectedProduct ? '#0f172a' : '#64748b'}
              />
              <View style={{ flex: 1, paddingRight: 4 }}>
                <Text
                  style={[
                    styles.compactProductPickerText,
                    selectedProduct && styles.compactProductPickerTextSelected,
                  ]}
                  numberOfLines={1}
                >
                  {selectedProduct ? displayName(selectedProduct) : 'Select / Add Item...'}
                </Text>
              </View>
              {existingOrderItem ? (
                <View style={styles.overrideBadge}>
                  <Text style={styles.overrideBadgeText}>Override</Text>
                </View>
              ) : (
                <Ionicons name="chevron-down" size={14} color="#94a3b8" />
              )}
            </TouchableOpacity>

            {/* Measurement Unit Selector */}
            <View style={styles.compactUnitGroup}>
              {((mixing ? ['kg'] : ['kg', 'Bag', 'Tin']) as ProductUnit[]).map((u) => (
                <TouchableOpacity
                  key={u}
                  style={[
                    styles.compactUnitChip,
                    activeUnit === u && styles.compactUnitChipActive,
                  ]}
                  onPress={() => setActiveUnit(u)}
                >
                  <Text
                    style={[
                      styles.compactUnitChipText,
                      activeUnit === u && styles.compactUnitChipTextActive,
                    ]}
                  >
                    {u}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Row 2: Quantity Stepper + Add / Override Button */}
          <View style={styles.entryRow2}>
            {/* Stepper with Input */}
            <View style={styles.compactQtyBox}>
              <TouchableOpacity
                style={styles.compactStepBtn}
                onPress={() => {
                  const current = parseFloat(quantityInput) || 1;
                  const step = mixing ? mixKg : activeUnit === 'kg' && current <= 2 ? 0.5 : 1;
                  setQuantityInput(Math.max(mixing ? mixKg : 1, Math.round((current - step) * 1000) / 1000).toString());
                }}
              >
                <Ionicons name="remove" size={15} color="#0f172a" />
              </TouchableOpacity>

              <TextInput
                style={styles.compactQtyInput}
                value={quantityInput}
                onChangeText={setQuantityInput}
                keyboardType="numeric"
                placeholder="0"
                selectTextOnFocus
              />
              <Text style={styles.compactQtyUnitText}>{activeUnit}</Text>

              <TouchableOpacity
                style={styles.compactStepBtn}
                onPress={() => {
                  const current = parseFloat(quantityInput) || 0;
                  const step = mixing ? mixKg : activeUnit === 'kg' && current < 2 ? 0.5 : 1;
                  setQuantityInput((Math.round((current + step) * 1000) / 1000).toString());
                }}
              >
                <Ionicons name="add" size={15} color="#0f172a" />
              </TouchableOpacity>
            </View>

            {/* Add or Override Action Button */}
            <TouchableOpacity
              style={[
                styles.compactAddBtn,
                existingOrderItem ? styles.compactOverrideBtn : null,
              ]}
              onPress={handleAddItem}
              activeOpacity={0.8}
            >
              <Ionicons
                name={existingOrderItem ? 'refresh-circle' : 'add-circle'}
                size={18}
                color="#ffffff"
              />
              <Text style={styles.compactAddBtnText}>
                {existingOrderItem ? 'Override Item' : 'Add to Order'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Row 3: Horizontal Scrollable Quick Quantity Presets */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.presetsStrip}
            style={styles.presetsScrollView}
          >
            {(mixing ? [1, 2, 3, 4].map(n => ({ label: n * 350 + ' g', val: n * 350 / 1000 })) : activeUnit === 'Bag'
              ? [
                  { label: '1 Bag', val: 1 },
                  { label: '2 Bags', val: 2 },
                  { label: '3 Bags', val: 3 },
                  { label: '4 Bags', val: 4 },
                  { label: '5 Bags', val: 5 },
                  { label: '6 Bags', val: 6 },
                  { label: '7 Bags', val: 7 },
                  { label: '8 Bags', val: 8 },
                  { label: '9 Bags', val: 9 },
                  { label: '10 Bags', val: 10 },
                  { label: '15 Bags', val: 15 },
                  { label: '20 Bags', val: 20 },
                  { label: '25 Bags', val: 25 },
                  { label: '50 Bags', val: 50 },
                ]
              : activeUnit === 'Tin'
              ? [
                  { label: '1 Tin', val: 1 },
                  { label: '2 Tins', val: 2 },
                  { label: '3 Tins', val: 3 },
                  { label: '4 Tins', val: 4 },
                  { label: '5 Tins', val: 5 },
                  { label: '6 Tins', val: 6 },
                  { label: '7 Tins', val: 7 },
                  { label: '8 Tins', val: 8 },
                  { label: '9 Tins', val: 9 },
                  { label: '10 Tins', val: 10 },
                  { label: '15 Tins', val: 15 },
                  { label: '20 Tins', val: 20 },
                ]
              : [
                  { label: '250g', val: 0.25 },
                  { label: '500g', val: 0.5 },
                  { label: '1 kg', val: 1 },
                  { label: '2 kg', val: 2 },
                  { label: '3 kg', val: 3 },
                  { label: '4 kg', val: 4 },
                  { label: '5 kg', val: 5 },
                  { label: '6 kg', val: 6 },
                  { label: '7 kg', val: 7 },
                  { label: '8 kg', val: 8 },
                  { label: '9 kg', val: 9 },
                  { label: '10 kg', val: 10 },
                  { label: '15 kg', val: 15 },
                  { label: '20 kg', val: 20 },
                  { label: '25 kg', val: 25 },
                  { label: '50 kg', val: 50 },
                ]
            ).map((preset) => (
              <TouchableOpacity
                key={preset.label}
                style={[
                  styles.presetChipCompact,
                  quantityInput === preset.val.toString() && styles.presetChipCompactActive,
                ]}
                onPress={() => setQuantityInput(preset.val.toString())}
              >
                <Text
                  style={[
                    styles.presetChipCompactText,
                    quantityInput === preset.val.toString() && styles.presetChipCompactTextActive,
                  ]}
                >
                  {preset.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Current Order Items List */}
        <View style={styles.orderListSection}>
          <View style={styles.orderListHeader}>
            <View style={styles.orderCountBadge}>
              <Ionicons name="cart" size={15} color="#0f172a" />
              <Text style={styles.orderCountText}>
                Order Items ({orderItems.length})
              </Text>
            </View>
            {orderItems.length > 0 && (
              <TouchableOpacity onPress={handleClearOrder}>
                <Text style={styles.clearAllText}>Clear All</Text>
              </TouchableOpacity>
            )}
          </View>

          {orderItems.length === 0 ? (
            <View style={styles.emptyOrderCard}>
              <Ionicons name="basket-outline" size={40} color="#cbd5e1" />
              <Text style={styles.emptyOrderTitle}>No items added yet</Text>
              <Text style={styles.emptyOrderSubtitle}>
                Select an item and quantity above to build your order list.
              </Text>
            </View>
          ) : (
            <View style={styles.itemsContainer}>
              {orderItems.map((item, index) => (
                <View key={item.id} style={styles.orderItemCard}>
                  <View style={styles.itemIndexBadge}>
                    <Text style={styles.itemIndexText}>{index + 1}</Text>
                  </View>

                  <View style={{ flex: 1, paddingHorizontal: 8 }}>
                    <Text style={styles.itemProductName}>{orderName(item, products)}</Text>
                    {isMix(item.productName) && item.unit === 'kg' && (
                      <Text style={{ fontSize: 13 }}>{mixDetails(item.quantityKg)}</Text>
                    )}
                    <Text style={styles.itemQuantityText}>
                      {formatQuantityWithUnit(item.quantityKg, item.unit)}
                    </Text>
                  </View>

                  {/* Quantity Stepper buttons */}
                  <View style={styles.inlineStepper}>
                    <TouchableOpacity
                      style={styles.stepperSmallBtn}
                      onPress={() => handleUpdateItemQty(index, -1)}
                    >
                      <Ionicons name="remove" size={14} color="#0f172a" />
                    </TouchableOpacity>

                    <Text style={styles.inlineQtyNum}>{item.quantityKg}</Text>

                    <TouchableOpacity
                      style={styles.stepperSmallBtn}
                      onPress={() => handleUpdateItemQty(index, 1)}
                    >
                      <Ionicons name="add" size={14} color="#0f172a" />
                    </TouchableOpacity>
                  </View>

                  {/* Delete button */}
                  <TouchableOpacity
                    style={styles.itemDeleteBtn}
                    onPress={() => handleRemoveItem(index)}
                  >
                    <Ionicons name="trash-outline" size={16} color="#ef4444" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Optional Notes Input */}
        {orderItems.length > 0 && (
          <View style={styles.notesCard}>
            <Ionicons name="document-text-outline" size={18} color="#64748b" />
            <TextInput
              style={styles.notesInput}
              placeholder="Delivery note / instructions (e.g., Deliver before 9 AM)..."
              placeholderTextColor="#94a3b8"
              value={notes}
              onChangeText={setNotes}
            />
          </View>
        )}
      </ScrollView>

      {/* Fixed Bottom Action Bar */}
      {/* App's SafeAreaView already reserves the system navigation area. */}
      <View style={styles.bottomActionBar}>
        <View style={styles.bottomSummary}>
          <Text style={styles.bottomCountText}>
            {orderItems.length} {orderItems.length === 1 ? 'item' : 'items'}
          </Text>
          <Text style={styles.bottomWeightText}>
            {orderItems.length > 0 ? `Total: ${formatWeight(totalWeight)}` : 'Empty order'}
          </Text>
        </View>

        <View style={styles.bottomButtonsRow}>
          {/* Save Order to History Only */}
          <TouchableOpacity
            style={[
              styles.saveBtn,
              orderItems.length === 0 && styles.btnDisabled,
            ]}
            onPress={handleSaveOrderOnly}
            disabled={orderItems.length === 0}
            activeOpacity={0.8}
          >
            <Ionicons name="save-outline" size={17} color="#0f172a" />
            <Text style={styles.saveBtnText}>Save</Text>
          </TouchableOpacity>

          {/* Share directly on WhatsApp */}
          <TouchableOpacity
            style={[
              styles.whatsAppBtn,
              orderItems.length === 0 && styles.btnDisabled,
            ]}
            onPress={handleShareWhatsApp}
            disabled={orderItems.length === 0}
            activeOpacity={0.85}
          >
            <Ionicons name="logo-whatsapp" size={18} color="#ffffff" />
            <Text style={styles.whatsAppBtnText}>WhatsApp Order</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Product Selection Modal */}
      <ProductSearchModal
        visible={productPickerVisible}
        onClose={() => setProductPickerVisible(false)}
        onSelectProduct={handleSelectProduct}
        existingProductIds={orderItems.flatMap((it) => [it.productId, it.productName.toLowerCase()])}
      />

      {/* Date Picker Modal */}
      <DatePickerModal
        visible={datePickerVisible}
        onClose={() => setDatePickerVisible(false)}
        onSelectDate={setOrderDate}
        currentDate={orderDate}
      />

      {/* Previous Order Template Modal */}
      <Modal
        visible={historyPickerVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setHistoryPickerVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.historyPickerCard, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.historyPickerHeader}>
              <View>
                <Text style={styles.historyPickerTitle}>Past Purchase Orders</Text>
                <Text style={styles.historyPickerSubtitle}>
                  Tap any order to autofill into your current order
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setHistoryPickerVisible(false)}
                style={{ padding: 4 }}
              >
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <FlatList
              data={purchaseOrders}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ padding: 16 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.historyRowItem}
                  onPress={() => handleLoadFromPrevious(item)}
                  activeOpacity={0.7}
                >
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.historyRowNumber}>{item.orderNumber}</Text>
                      <Text style={styles.historyRowDate}>({formatDate(item.date)})</Text>
                    </View>
                    {item.shopName ? (
                      <Text style={styles.historyRowShop}>🏪 {item.shopName}</Text>
                    ) : null}
                    <Text style={styles.historyRowSnippet} numberOfLines={1}>
                      {item.items
                        .map(
                          (it) => `${orderName(it, products)} (${formatQuantityWithUnit(it.quantityKg, it.unit)})`
                        )
                        .join(', ')}
                    </Text>
                  </View>
                  <View style={styles.autofillPill}>
                    <Text style={styles.autofillText}>Load</Text>
                    <Ionicons name="arrow-forward" size={14} color="#0f172a" />
                  </View>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 20,
  },
  compactTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  compactDateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ffffff',
    paddingHorizontal: 8,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  compactDateText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0f172a',
  },
  compactVendorInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 8,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
  },
  compactVendorInput: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#0f172a',
    padding: 0,
  },
  compactHistoryIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactEntryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
    marginBottom: 10,
    gap: 8,
  },
  entryRow1: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compactProductPicker: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38,
    gap: 6,
  },
  compactProductPickerSelected: {
    borderColor: '#3b82f6',
    backgroundColor: '#eff6ff',
  },
  compactProductPickerOverride: {
    borderColor: '#f59e0b',
    backgroundColor: '#fffbeb',
  },
  compactProductPickerText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#64748b',
  },
  compactProductPickerTextSelected: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  overrideBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  overrideBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b45309',
    textTransform: 'uppercase',
  },
  compactUnitGroup: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    padding: 2,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    height: 38,
    alignItems: 'center',
  },
  compactUnitChip: {
    paddingHorizontal: 7,
    paddingVertical: 6,
    borderRadius: 6,
  },
  compactUnitChipActive: {
    backgroundColor: '#0f172a',
  },
  compactUnitChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
  },
  compactUnitChipTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  entryRow2: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compactQtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    height: 36,
    paddingHorizontal: 3,
    flex: 1,
  },
  compactStepBtn: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  compactQtyInput: {
    flex: 1,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    padding: 0,
  },
  compactQtyUnitText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    marginRight: 4,
  },
  compactAddBtn: {
    backgroundColor: '#0f172a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 8,
    gap: 5,
  },
  compactOverrideBtn: {
    backgroundColor: '#d97706',
  },
  compactAddBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  presetsScrollView: {
    maxHeight: 30,
  },
  presetsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  presetChipCompact: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  presetChipCompactActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  presetChipCompactText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  presetChipCompactTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  orderListSection: {
    marginBottom: 14,
  },
  orderListHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  orderCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  orderCountText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  clearAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ef4444',
  },
  emptyOrderCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderStyle: 'dashed',
  },
  emptyOrderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 8,
  },
  emptyOrderSubtitle: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 2,
  },
  itemsContainer: {
    gap: 8,
  },
  orderItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  itemIndexBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemIndexText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
  },
  itemProductName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  itemQuantityText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
    marginTop: 1,
  },
  inlineStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 2,
    gap: 6,
    marginRight: 6,
  },
  stepperSmallBtn: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  inlineQtyNum: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
    minWidth: 18,
    textAlign: 'center',
  },
  itemDeleteBtn: {
    padding: 6,
  },
  notesCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
    marginBottom: 8,
  },
  notesInput: {
    flex: 1,
    fontSize: 13,
    color: '#0f172a',
  },
  bottomActionBar: {
    flexShrink: 0,
    paddingBottom: 12,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingHorizontal: 16,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 8,
  },
  bottomSummary: {
    justifyContent: 'center',
  },
  bottomCountText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  bottomWeightText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '500',
  },
  bottomButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 5,
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  whatsAppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16a34a',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 6,
    shadowColor: '#16a34a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  whatsAppBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  historyPickerCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
  },
  historyPickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  historyPickerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  historyPickerSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  historyRowItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    gap: 12,
  },
  historyRowNumber: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  historyRowDate: {
    fontSize: 12,
    color: '#64748b',
  },
  historyRowShop: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginTop: 2,
  },
  historyRowSnippet: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  autofillPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    gap: 4,
  },
  autofillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },
});
