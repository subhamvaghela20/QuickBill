import { SafeAreaView } from 'react-native-safe-area-context';
import { displayName, translate } from '../utils/gujarati';
import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { Product, ProductUnit } from '../types';
import { formatDate, formatINR, formatQuantityWithUnit, formatRateWithUnit } from '../utils/formatters';
import { calculatePriceDiff } from '../utils/calculations';
import { PriceDiffBadge } from '../components/PriceDiffBadge';

export const ProductsScreen: React.FC = () => {
  const { products, purchaseOrders, addProduct, updateProduct, deleteProduct, clearProducts } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdRate, setNewProdRate] = useState('');
  const [newProdUnit, setNewProdUnit] = useState<ProductUnit>('kg');
  const [newProdCategory, setNewProdCategory] = useState('Vegetables');

  // Edit product state
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [guName, setGuName] = useState('');
  const [editProdName, setEditProdName] = useState('');
  const [editProdRate, setEditProdRate] = useState('');
  const [editProdUnit, setEditProdUnit] = useState<ProductUnit>('kg');
  const [editProdCategory, setEditProdCategory] = useState('Vegetables');

  // Selected product to inspect price trend & orders
  const [inspectProduct, setInspectProduct] = useState<Product | null>(null);
  const [inspectTab, setInspectTab] = useState<'prices' | 'orders'>('prices');

  const handleOpenEdit = (prod: Product) => {
    setEditProduct(prod);
    setEditProdName(prod.name);
    setGuName(prod.gujaratiName || '');
    setEditProdRate(prod.defaultRatePerKg ? prod.defaultRatePerKg.toString() : '');
    setEditProdUnit(prod.unit || 'kg');
    setEditProdCategory(prod.category || 'Vegetables');
  };

  const handleSaveEdit = async () => {
    if (!editProduct) return;
    if (!editProdName.trim()) {
      Alert.alert('Required', 'Please enter a product name');
      return;
    }
    const rate = parseFloat(editProdRate) || undefined;
    await updateProduct(editProduct.id, {
      name: editProdName.trim(),
      gujaratiName: guName.trim(),
      category: editProdCategory,
      defaultRatePerKg: rate,
      unit: editProdUnit,
    });
    setEditProduct(null);
  };

  const handleDeleteProduct = (prod: Product) => {
    Alert.alert(
      'Delete Product',
      `Are you sure you want to delete "${prod.name}" from your catalog?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteProduct(prod.id),
        },
      ]
    );
  };

  const handleClearAll = () => {
    Alert.alert(
      'Clear All Products',
      'Are you sure you want to remove all saved products from the catalog?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear All', style: 'destructive', onPress: () => clearProducts() },
      ]
    );
  };

  const filteredProducts = products.filter((p) =>
    [p.name, displayName(p)].some(n => n.toLowerCase().includes(searchQuery.toLowerCase().trim()))
  );

  const handleAddNew = async () => {
    if (!newProdName.trim()) {
      Alert.alert('Required', 'Please enter a product name');
      return;
    }
    const rate = parseFloat(newProdRate) || undefined;
    await addProduct(newProdName.trim(), newProdCategory, rate, newProdUnit);
    setNewProdName('');
    setNewProdRate('');
    setNewProdUnit('kg');
    setAddModalVisible(false);
  };

  // Find all historical purchase order occurrences of the inspected product
  const getProductOrderHistory = (productId: string, productName: string) => {
    const history: {
      date: string;
      orderNumber: string;
      shopName?: string;
      quantityKg: number;
      unit?: ProductUnit;
      ratePerKg?: number;
      totalAmount?: number;
    }[] = [];
    const norm = productName.trim().toLowerCase();

    purchaseOrders.forEach((po) => {
      const item = po.items.find(
        (it) =>
          it.productId === productId ||
          it.productName.trim().toLowerCase() === norm
      );
      if (item) {
        history.push({
          date: po.date,
          orderNumber: po.orderNumber,
          shopName: po.shopName,
          quantityKg: item.quantityKg,
          unit: item.unit,
          ratePerKg: item.ratePerKg,
          totalAmount: item.totalAmount,
        });
      }
    });

    return history;
  };

  return (
    <View style={styles.container}>
      {/* Search and Add Header */}
      <View style={styles.headerBar}>
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={18} color="#94a3b8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search products..."
            placeholderTextColor="#94a3b8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
        {products.length > 0 && (
          <TouchableOpacity
            style={styles.clearHeaderBtn}
            onPress={handleClearAll}
          >
            <Ionicons name="trash-outline" size={18} color="#ef4444" />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => setAddModalVisible(true)}
        >
          <Ionicons name="add" size={20} color="#ffffff" />
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      {/* Products List */}
      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <View style={styles.productCard}>
            <TouchableOpacity
              style={styles.productCardContent}
              onPress={() => {
                setInspectProduct(item);
                setInspectTab('prices');
              }}
              activeOpacity={0.7}
            >
              <View style={{ flex: 1, paddingRight: 6 }}>
                <Text style={styles.productName}>{displayName(item)}{displayName(item) !== item.name ? " · " + item.name : ""}</Text>
                <Text style={styles.categoryText}>
                  {item.category || 'General'} • Unit:{' '}
                  <Text style={{ fontWeight: '700', color: '#0f172a' }}>{item.unit || 'kg'}</Text>
                </Text>
                {item.defaultRatePerKg ? (
                  <View style={styles.rateDiffGroup}>
                    <View style={styles.priceHighlightBadge}>
                      <Text style={styles.priceHighlightText}>
                        {formatRateWithUnit(item.defaultRatePerKg, item.unit)}
                      </Text>
                    </View>
                    {item.previousRatePerKg !== undefined && item.previousRatePerKg > 0 ? (
                      <PriceDiffBadge
                        diffResult={calculatePriceDiff(
                          item.defaultRatePerKg,
                          item.previousRatePerKg,
                          item.previousPriceDate
                        )}
                        unit={item.unit}
                        compact
                      />
                    ) : null}
                  </View>
                ) : (
                  <Text style={styles.noRateText}>No default rate</Text>
                )}
              </View>
            </TouchableOpacity>

            {/* Quick Action Buttons: History, Edit, Delete */}
            <View style={styles.productActionsRow}>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => {
                  setInspectProduct(item);
                  setInspectTab('prices');
                }}
              >
                <Ionicons name="trending-up" size={15} color="#0f172a" />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => handleOpenEdit(item)}
              >
                <Ionicons name="pencil-outline" size={15} color="#475569" />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, styles.deleteBtn]}
                onPress={() => handleDeleteProduct(item)}
              >
                <Ionicons name="trash-outline" size={15} color="#ef4444" />
              </TouchableOpacity>
            </View>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="basket-outline" size={48} color="#cbd5e1" />
            <Text style={styles.emptyTitle}>No Products in Catalog</Text>
            <Text style={styles.emptySubtitle}>
              Your product catalog is empty. Tap "+ Add" above to add products, or add them on the fly while creating an order.
            </Text>
          </View>
        }
      />

      {/* Price Changes & Order History Inspection Modal */}
      {inspectProduct && (
        <Modal
          visible={!!inspectProduct}
          animationType="slide"
          transparent
          onRequestClose={() => setInspectProduct(null)}
        >
          <SafeAreaView style={styles.modalOverlay}>
            <View style={styles.trendCard}>
              <View style={styles.trendHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.trendTitle}>{displayName(inspectProduct)}</Text>
                  <Text style={styles.trendSubtitle}>
                    {inspectProduct.category || 'General'} • Unit: {inspectProduct.unit || 'kg'}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setInspectProduct(null)} style={{ padding: 4 }}>
                  <Ionicons name="close" size={24} color="#64748b" />
                </TouchableOpacity>
              </View>

              {/* Current Price Banner */}
              <View style={styles.priceHighlightBox}>
                <View>
                  <Text style={styles.priceHighlightLabel}>Current Price</Text>
                  <Text style={styles.priceHighlightValue}>
                    {inspectProduct.defaultRatePerKg
                      ? formatRateWithUnit(inspectProduct.defaultRatePerKg, inspectProduct.unit)
                      : 'No price set'}
                  </Text>
                </View>
                {inspectProduct.defaultRatePerKg &&
                inspectProduct.previousRatePerKg !== undefined &&
                inspectProduct.previousRatePerKg > 0 ? (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.previousPriceLabel}>
                      Prev: {formatRateWithUnit(inspectProduct.previousRatePerKg, inspectProduct.unit)}
                    </Text>
                    <PriceDiffBadge
                      diffResult={calculatePriceDiff(
                        inspectProduct.defaultRatePerKg,
                        inspectProduct.previousRatePerKg,
                        inspectProduct.previousPriceDate
                      )}
                      unit={inspectProduct.unit}
                    />
                  </View>
                ) : null}
              </View>

              {/* Segmented Tab Switcher */}
              <View style={styles.segmentedTabBar}>
                <TouchableOpacity
                  style={[
                    styles.segmentedTab,
                    inspectTab === 'prices' && styles.segmentedTabActive,
                  ]}
                  onPress={() => setInspectTab('prices')}
                >
                  <Ionicons
                    name="trending-up"
                    size={14}
                    color={inspectTab === 'prices' ? '#0f172a' : '#64748b'}
                  />
                  <Text
                    style={[
                      styles.segmentedTabText,
                      inspectTab === 'prices' && styles.segmentedTabTextActive,
                    ]}
                  >
                    Price History ({inspectProduct.priceHistory ? inspectProduct.priceHistory.length : 0})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.segmentedTab,
                    inspectTab === 'orders' && styles.segmentedTabActive,
                  ]}
                  onPress={() => setInspectTab('orders')}
                >
                  <Ionicons
                    name="cart-outline"
                    size={14}
                    color={inspectTab === 'orders' ? '#0f172a' : '#64748b'}
                  />
                  <Text
                    style={[
                      styles.segmentedTabText,
                      inspectTab === 'orders' && styles.segmentedTabTextActive,
                    ]}
                  >
                    Orders ({getProductOrderHistory(inspectProduct.id, inspectProduct.name).length})
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Tab 1: Price Change History */}
              {inspectTab === 'prices' ? (
                <FlatList
                  data={inspectProduct.priceHistory || []}
                  keyExtractor={(item) => item.id}
                  contentContainerStyle={{ padding: 16 }}
                  renderItem={({ item }) => {
                    const diffResult =
                      item.previousRate !== undefined && item.previousRate > 0
                        ? calculatePriceDiff(item.rate, item.previousRate)
                        : null;

                    return (
                      <View style={styles.priceHistoryRow}>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <View style={styles.priceHistoryDateRow}>
                            <Text style={styles.trendDate}>{formatDate(item.date)}</Text>
                            <View style={styles.priceHistorySourceBadge}>
                              <Text style={styles.priceHistorySourceBadgeText}>
                                {item.orderNumber ? `Order ${item.orderNumber}` : 'Manual Edit'}
                              </Text>
                            </View>
                          </View>
                          {item.shopName ? (
                            <Text style={styles.priceHistoryShopText}>🏪 {item.shopName}</Text>
                          ) : null}
                          {item.quantity && item.totalAmount ? (
                            <Text style={styles.priceHistoryCalcText}>
                              Bought {formatQuantityWithUnit(item.quantity, item.unit)} for {formatINR(item.totalAmount)}
                            </Text>
                          ) : null}
                        </View>

                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.trendRate}>
                            {formatRateWithUnit(item.rate, item.unit || inspectProduct.unit)}
                          </Text>
                          {diffResult ? (
                            <PriceDiffBadge
                              diffResult={diffResult}
                              unit={item.unit || inspectProduct.unit}
                              compact
                            />
                          ) : item.previousRate ? (
                            <Text style={styles.trendDiffPrev}>
                              Prev: {formatINR(item.previousRate)}
                            </Text>
                          ) : (
                            <Text style={styles.initialPriceTag}>Starting Rate</Text>
                          )}
                        </View>
                      </View>
                    );
                  }}
                  ListEmptyComponent={
                    <View style={styles.emptyTrendContainer}>
                      <Ionicons name="pricetags-outline" size={40} color="#cbd5e1" />
                      <Text style={styles.emptyTrendTitle}>No Price History Recorded</Text>
                      <Text style={styles.emptyTrendSubtitle}>
                        Record item amounts in Order History to automatically calculate and track rates over time.
                      </Text>
                    </View>
                  }
                />
              ) : (
                /* Tab 2: Orders History */
                <FlatList
                  data={getProductOrderHistory(inspectProduct.id, inspectProduct.name)}
                  keyExtractor={(_, index) => index.toString()}
                  contentContainerStyle={{ padding: 16 }}
                  renderItem={({ item }) => (
                    <View style={styles.trendRow}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.trendDate}>{formatDate(item.date)}</Text>
                        <Text style={styles.trendBill}>Order {item.orderNumber}</Text>
                        {item.shopName ? (
                          <Text style={{ fontSize: 11, color: '#64748b', marginTop: 1 }}>
                            🏪 {item.shopName}
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ fontSize: 14, fontWeight: '700', color: '#0f172a' }}>
                          {formatQuantityWithUnit(item.quantityKg, item.unit)}
                        </Text>
                        {item.ratePerKg && item.ratePerKg > 0 ? (
                          <Text style={{ fontSize: 11, color: '#0369a1', fontWeight: '600', marginTop: 1 }}>
                            @ {formatRateWithUnit(item.ratePerKg, item.unit)}
                          </Text>
                        ) : null}
                        {item.totalAmount && item.totalAmount > 0 ? (
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#16a34a', marginTop: 1 }}>
                            = {formatINR(item.totalAmount)}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  )}
                  ListEmptyComponent={
                    <View style={styles.emptyTrendContainer}>
                      <Ionicons name="cart-outline" size={40} color="#cbd5e1" />
                      <Text style={styles.emptyTrendTitle}>No Orders Found</Text>
                      <Text style={styles.emptyTrendSubtitle}>
                        No saved purchase orders containing this product found yet.
                      </Text>
                    </View>
                  }
                />
              )}
            </View>
          </SafeAreaView>
        </Modal>
      )}

      {/* Add New Product Modal */}
      <Modal
        visible={addModalVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setAddModalVisible(false)}
      >
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <SafeAreaView style={styles.modalOverlay}>
            <ScrollView
              style={{ width: '100%', maxHeight: '100%', flexGrow: 0 }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={styles.addModalCard}
            >
              <Text style={styles.addModalTitle}>Add New Product</Text>

              <Text style={styles.inputLabel}>Product Name *</Text>
              <TextInput
                style={styles.modalTextInput}
                placeholder="e.g. Almonds (बादाम)"
                value={newProdName}
                onChangeText={setNewProdName}
                autoFocus
              />

              <Text style={styles.inputLabel}>Measurement Unit *</Text>
              <View style={styles.unitPillsRow}>
                {(['kg', 'Bag', 'Tin'] as ProductUnit[]).map((u) => (
                  <TouchableOpacity
                    key={u}
                    style={[
                      styles.unitPill,
                      newProdUnit === u && styles.unitPillActive,
                    ]}
                    onPress={() => setNewProdUnit(u)}
                  >
                    <Text
                      style={[
                        styles.unitPillText,
                        newProdUnit === u && styles.unitPillTextActive,
                      ]}
                    >
                      {u === 'kg' ? 'kg (Kilogram)' : u === 'Bag' ? 'Bag (बोरी / कट्टा)' : 'Tin (तेल का डिब्बा)'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Default Price per {newProdUnit} (₹ optional)</Text>
              <TextInput
                style={styles.modalTextInput}
                placeholder={newProdUnit === 'Bag' ? 'e.g. 1450' : newProdUnit === 'Tin' ? 'e.g. 2350' : 'e.g. 850'}
                keyboardType="numeric"
                value={newProdRate}
                onChangeText={setNewProdRate}
              />

              <Text style={styles.inputLabel}>Category</Text>
              <View style={styles.categoryPills}>
                {['Vegetables', 'Fruits', 'Grains', 'Oil (तेल)', 'Flour / Loth (आटा)', 'Grocery', 'Dry Fruits'].map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[
                      styles.catPill,
                      newProdCategory === cat && styles.catPillActive,
                    ]}
                    onPress={() => {
                      setNewProdCategory(cat);
                      if (cat.includes('Oil')) setNewProdUnit('Tin');
                      if (cat.includes('Loth') || cat.includes('Flour')) setNewProdUnit('Bag');
                    }}
                  >
                    <Text
                      style={[
                        styles.catPillText,
                        newProdCategory === cat && styles.catPillTextActive,
                      ]}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setAddModalVisible(false)}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveProdBtn} onPress={handleAddNew}>
                  <Text style={styles.saveProdBtnText}>Save Product</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Product Modal */}
      <Modal
        visible={!!editProduct}
        animationType="fade"
        transparent
        onRequestClose={() => setEditProduct(null)}
      >
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <SafeAreaView style={styles.modalOverlay}>
            <ScrollView
              style={{ width: '100%', maxHeight: '100%', flexGrow: 0 }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={styles.addModalCard}
            >
              <View style={styles.modalHeaderRow}>
                <Text style={styles.addModalTitle}>Edit Product</Text>
                <TouchableOpacity onPress={() => setEditProduct(null)}>
                  <Ionicons name="close" size={22} color="#64748b" />
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Product Name *</Text>
              <TextInput
                style={styles.modalTextInput}
                placeholder="e.g. Almonds (बादाम)"
                value={editProdName}
                onChangeText={setEditProdName}
              />

              <Text style={styles.inputLabel}>Gujarati name · ગુજરાતી નામ</Text>
              <TextInput
                style={styles.modalTextInput}
                value={guName}
                onChangeText={setGuName}
                placeholder={translate(editProdName) === editProdName ? 'ગુજરાતી નામ લખો' : translate(editProdName)}
              />

              <Text style={styles.inputLabel}>Measurement Unit *</Text>
              <View style={styles.unitPillsRow}>
                {(['kg', 'Bag', 'Tin'] as ProductUnit[]).map((u) => (
                  <TouchableOpacity
                    key={u}
                    style={[
                      styles.unitPill,
                      editProdUnit === u && styles.unitPillActive,
                    ]}
                    onPress={() => setEditProdUnit(u)}
                  >
                    <Text
                      style={[
                        styles.unitPillText,
                        editProdUnit === u && styles.unitPillTextActive,
                      ]}
                    >
                      {u === 'kg' ? 'kg (Kilogram)' : u === 'Bag' ? 'Bag (बोरी / कट्टा)' : 'Tin (तेल का डिब्बा)'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Default Price per {editProdUnit} (₹ optional)</Text>
              <TextInput
                style={styles.modalTextInput}
                placeholder={editProdUnit === 'Bag' ? 'e.g. 1450' : editProdUnit === 'Tin' ? 'e.g. 2350' : 'e.g. 850'}
                keyboardType="numeric"
                value={editProdRate}
                onChangeText={setEditProdRate}
              />

              <Text style={styles.inputLabel}>Category</Text>
              <View style={styles.categoryPills}>
                {['Vegetables', 'Fruits', 'Grains', 'Oil (तेल)', 'Flour / Loth (आटा)', 'Grocery', 'Dry Fruits'].map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[
                      styles.catPill,
                      editProdCategory === cat && styles.catPillActive,
                    ]}
                    onPress={() => {
                      setEditProdCategory(cat);
                      if (cat.includes('Oil')) setEditProdUnit('Tin');
                      if (cat.includes('Loth') || cat.includes('Flour')) setEditProdUnit('Bag');
                    }}
                  >
                    <Text
                      style={[
                        styles.catPillText,
                        editProdCategory === cat && styles.catPillTextActive,
                      ]}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setEditProduct(null)}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveProdBtn} onPress={handleSaveEdit}>
                  <Text style={styles.saveProdBtnText}>Save Changes</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  headerBar: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
    alignItems: 'center',
  },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    height: 38,
    borderRadius: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0f172a',
    padding: 0,
  },
  clearHeaderBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 10,
    gap: 4,
  },
  addBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 20,
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  productCardContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  productActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 4,
  },
  actionBtn: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    backgroundColor: '#fef2f2',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  productName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  categoryText: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  rateContainer: {
    alignItems: 'flex-end',
  },
  priceHighlightBadge: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  priceHighlightText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#047857',
  },
  rateText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#047857',
  },
  noRateText: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  trendCard: {
    width: '100%',
    maxHeight: '70%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    overflow: 'hidden',
  },
  trendHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    backgroundColor: '#f8fafc',
  },
  trendTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
  },
  trendSubtitle: {
    fontSize: 12,
    color: '#64748b',
  },
  rateDiffGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 3,
    flexWrap: 'wrap',
  },
  priceHighlightBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  priceHighlightLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  priceHighlightValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 2,
  },
  previousPriceLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    marginBottom: 2,
  },
  segmentedTabBar: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  segmentedTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  segmentedTabActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  segmentedTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  segmentedTabTextActive: {
    color: '#0f172a',
    fontWeight: '700',
  },
  priceHistoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  priceHistoryDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  priceHistorySourceBadge: {
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  priceHistorySourceBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#334155',
  },
  priceHistoryShopText: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
    fontWeight: '500',
  },
  priceHistoryCalcText: {
    fontSize: 11,
    color: '#0369a1',
    marginTop: 2,
    fontWeight: '500',
  },
  trendDiffPrev: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  initialPriceTag: {
    fontSize: 11,
    color: '#94a3b8',
    fontStyle: 'italic',
    marginTop: 2,
  },
  emptyTrendContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  emptyTrendTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
    marginTop: 8,
  },
  emptyTrendSubtitle: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  trendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  trendDate: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
  },
  trendBill: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  trendRate: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  trendDiff: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  diffUp: {
    color: '#dc2626',
  },
  diffDown: {
    color: '#16a34a',
  },
  addModalCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  addModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 6,
  },
  modalTextInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    color: '#0f172a',
    marginBottom: 14,
  },
  unitPillsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
    flexWrap: 'wrap',
  },
  unitPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
  },
  unitPillActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  unitPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  unitPillTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  categoryPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 20,
  },
  catPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  catPillActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  catPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  catPillTextActive: {
    color: '#ffffff',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748b',
  },
  saveProdBtn: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  saveProdBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#475569',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
});
