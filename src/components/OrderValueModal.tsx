import { SafeAreaView } from 'react-native-safe-area-context';
import { orderName } from '../utils/gujarati';
import React, { useState, useEffect } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp, OrderItemValueInput } from '../context/AppContext';
import { PurchaseOrder } from '../types';
import {
  formatDate,
  formatINR,
  formatQuantityWithUnit,
  formatRateWithUnit,
} from '../utils/formatters';
import { calculatePriceDiff } from '../utils/calculations';
import { PriceDiffBadge } from './PriceDiffBadge';

interface OrderValueModalProps {
  visible: boolean;
  onClose: () => void;
  order: PurchaseOrder;
}

interface ItemRowState {
  itemId: string;
  productId: string;
  productName: string;
  quantityKg: number;
  unit: string;
  amountStr: string;
  rateStr: string;
  previousRate?: number;
}

export const OrderValueModal: React.FC<OrderValueModalProps> = ({
  visible,
  onClose,
  order,
}) => {
  const { products, applyOrderValues } = useApp();
  const [itemsState, setItemsState] = useState<ItemRowState[]>([]);
  const [autoUpdateProducts, setAutoUpdateProducts] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible && order) {
      const initialRows: ItemRowState[] = order.items.map((item) => {
        const prod = products.find(
          (p) =>
            p.id === item.productId ||
            p.name.trim().toLowerCase() === item.productName.trim().toLowerCase()
        );
        const existingPrevRate = item.previousRatePerKg ?? prod?.defaultRatePerKg;

        const currentAmt =
          item.totalAmount !== undefined && item.totalAmount > 0
            ? item.totalAmount.toString()
            : '';
        const currentRate =
          item.ratePerKg !== undefined && item.ratePerKg > 0
            ? item.ratePerKg.toString()
            : item.totalAmount && item.quantityKg > 0
            ? (Math.round((item.totalAmount / item.quantityKg) * 100) / 100).toString()
            : '';

        return {
          itemId: item.id,
          productId: item.productId,
          productName: orderName(item, products),
          quantityKg: item.quantityKg,
          unit: item.unit || prod?.unit || 'kg',
          amountStr: currentAmt,
          rateStr: currentRate,
          previousRate: existingPrevRate,
        };
      });

      setItemsState(initialRows);
      setAutoUpdateProducts(true);
    }
  }, [visible, order, products]);

  // When user edits Total Amount for an item, recalculate Rate
  const handleAmountChange = (index: number, val: string) => {
    setItemsState((prev) => {
      const updated = [...prev];
      const row = { ...updated[index], amountStr: val };
      const parsedAmt = parseFloat(val);
      if (!isNaN(parsedAmt) && parsedAmt >= 0 && row.quantityKg > 0) {
        const calculatedRate = Math.round((parsedAmt / row.quantityKg) * 100) / 100;
        row.rateStr = calculatedRate.toString();
      } else if (val === '') {
        row.rateStr = '';
      }
      updated[index] = row;
      return updated;
    });
  };

  // When user edits Rate per unit, recalculate Total Amount
  const handleRateChange = (index: number, val: string) => {
    setItemsState((prev) => {
      const updated = [...prev];
      const row = { ...updated[index], rateStr: val };
      const parsedRate = parseFloat(val);
      if (!isNaN(parsedRate) && parsedRate >= 0 && row.quantityKg > 0) {
        const calculatedAmt = Math.round(parsedRate * row.quantityKg * 100) / 100;
        row.amountStr = calculatedAmt.toString();
      } else if (val === '') {
        row.amountStr = '';
      }
      updated[index] = row;
      return updated;
    });
  };

  // Calculate order grand total from rows
  const orderTotalAmount = itemsState.reduce((sum, row) => {
    const val = parseFloat(row.amountStr);
    return sum + (!isNaN(val) && val > 0 ? val : 0);
  }, 0);

  const handleSave = async () => {
    try {
      setSaving(true);
      const payload: OrderItemValueInput[] = itemsState.map((row) => {
        const amt = parseFloat(row.amountStr) || 0;
        const rate =
          parseFloat(row.rateStr) ||
          (amt > 0 && row.quantityKg > 0
            ? Math.round((amt / row.quantityKg) * 100) / 100
            : 0);

        return {
          itemId: row.itemId,
          totalAmount: amt,
          ratePerKg: rate,
        };
      });

      await applyOrderValues(order.id, payload, autoUpdateProducts);

      const itemsWithPrice = payload.filter((p) => p.totalAmount > 0);
      Alert.alert(
        'Order Value Saved',
        `Recorded ${formatINR(orderTotalAmount)} for Order ${order.orderNumber}.${
          autoUpdateProducts && itemsWithPrice.length > 0
            ? ` ${itemsWithPrice.length} product(s) updated in catalog with latest prices & history.`
            : ''
        }`,
        [{ text: 'OK', onPress: onClose }]
      );
    } catch (err: any) {
      Alert.alert('Error Saving Value', err?.message || 'Could not save order value.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardContainer}
        >
          <SafeAreaView edges={['bottom']} style={styles.cardContainer}>
            {/* Header */}
            <View style={styles.headerRow}>
              <View>
                <View style={styles.orderBadgeRow}>
                  <Text style={styles.orderNumberText}>{order.orderNumber}</Text>
                  <Text style={styles.orderDateText}>• {formatDate(order.date)}</Text>
                </View>
                {order.shopName ? (
                  <Text style={styles.shopNameText}>🏪 {order.shopName}</Text>
                ) : null}
              </View>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
              {/* Instruction Banner */}
              <View style={styles.infoBanner}>
                <Ionicons name="calculator-outline" size={20} color="#0284c7" />
                <Text style={styles.infoBannerText}>
                  Enter the bill amount for each item. The rate per{' '}
                  <Text style={{ fontWeight: '700' }}>kg / Bag / Tin</Text> will be
                  automatically calculated and updated in your product catalog.
                </Text>
              </View>

              <View style={styles.itemsContent}>
                {itemsState.map((row, index) => {
                  const parsedRate = parseFloat(row.rateStr) || 0;
                  const parsedAmt = parseFloat(row.amountStr) || 0;
                  const hasCalculatedRate = parsedRate > 0;
                  const diffResult =
                    hasCalculatedRate && row.previousRate !== undefined
                      ? calculatePriceDiff(parsedRate, row.previousRate)
                      : null;

                  return (
                    <View key={row.itemId} style={styles.itemCard}>
                      {/* Item Top Info */}
                      <View style={styles.itemTitleRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemNameText}>{row.productName}</Text>
                          <Text style={styles.itemQtySubtitle}>
                            Quantity: {formatQuantityWithUnit(row.quantityKg, row.unit)}
                            {row.previousRate ? (
                              <Text style={styles.prevRateText}>
                                {' '}
                                • Prev: {formatRateWithUnit(row.previousRate, row.unit)}
                              </Text>
                            ) : null}
                          </Text>
                        </View>
                        <View style={styles.unitBadge}>
                          <Text style={styles.unitBadgeText}>{row.unit}</Text>
                        </View>
                      </View>

                      {/* Inputs Row: Total Value & Rate */}
                      <View style={styles.inputsRow}>
                        {/* Total Value Input */}
                        <View style={styles.inputWrapper}>
                          <Text style={styles.fieldLabel}>Total Amount (₹)</Text>
                          <View style={styles.textInputBox}>
                            <Text style={styles.currencyPrefix}>₹</Text>
                            <TextInput
                              style={styles.fieldInput}
                              placeholder="e.g. 180"
                              placeholderTextColor="#94a3b8"
                              keyboardType="numeric"
                              value={row.amountStr}
                              onChangeText={(val) => handleAmountChange(index, val)}
                            />
                          </View>
                        </View>

                        {/* Direction Icon */}
                        <View style={styles.syncIconContainer}>
                          <Ionicons name="swap-horizontal" size={18} color="#94a3b8" />
                        </View>

                        {/* Rate Input */}
                        <View style={styles.inputWrapper}>
                          <Text style={styles.fieldLabel}>Rate / {row.unit} (₹)</Text>
                          <View style={styles.textInputBox}>
                            <Text style={styles.currencyPrefix}>₹</Text>
                            <TextInput
                              style={styles.fieldInput}
                              placeholder="e.g. 60"
                              placeholderTextColor="#94a3b8"
                              keyboardType="numeric"
                              value={row.rateStr}
                              onChangeText={(val) => handleRateChange(index, val)}
                            />
                          </View>
                        </View>
                      </View>

                      {/* Calculation & Price Diff Feedback */}
                      {hasCalculatedRate && (
                        <View style={styles.calcFeedbackRow}>
                          <View style={styles.calcFormulaBadge}>
                            <Ionicons name="sparkles" size={13} color="#0284c7" />
                            <Text style={styles.calcFormulaText}>
                              ₹{parsedAmt} ÷ {row.quantityKg} {row.unit} ={' '}
                              <Text style={{ fontWeight: '700', color: '#0f172a' }}>
                                ₹{parsedRate.toFixed(2)}/{row.unit}
                              </Text>
                            </Text>
                          </View>

                          {diffResult && (
                            <PriceDiffBadge diffResult={diffResult} unit={row.unit} compact />
                          )}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>

              {/* Footer Summary & Auto-Update Switch */}
              <View style={styles.footerContainer}>
                <View style={styles.switchRow}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.switchTitle}>Update Product Prices</Text>
                    <Text style={styles.switchSubtitle}>
                      Save latest rates & track price change history in catalog
                    </Text>
                  </View>
                  <Switch
                    value={autoUpdateProducts}
                    onValueChange={setAutoUpdateProducts}
                    trackColor={{ false: '#cbd5e1', true: '#0f172a' }}
                    thumbColor="#ffffff"
                  />
                </View>

                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Total Order Value:</Text>
                  <Text style={styles.totalValue}>{formatINR(orderTotalAmount)}</Text>
                </View>

                <View style={styles.actionButtonsRow}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={onClose}
                    disabled={saving}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                    onPress={handleSave}
                    disabled={saving}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="checkmark-circle-outline" size={18} color="#ffffff" />
                    <Text style={styles.saveBtnText}>
                      {saving ? 'Saving...' : 'Save & Update'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  keyboardContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  cardContainer: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '92%',
    paddingBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  orderBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orderNumberText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  orderDateText: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '500',
  },
  shopNameText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '600',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 10,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#0369a1',
    lineHeight: 17,
  },

  itemsContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 12,
  },
  itemCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  itemTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  itemNameText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  itemQtySubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  prevRateText: {
    color: '#475569',
    fontWeight: '600',
  },
  unitBadge: {
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  unitBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  inputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputWrapper: {
    flex: 1,
  },
  syncIconContainer: {
    paddingTop: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 4,
  },
  textInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 40,
  },
  currencyPrefix: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748b',
    marginRight: 4,
  },
  fieldInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    paddingVertical: 0,
  },
  calcFeedbackRow: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  calcFormulaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
  },
  calcFormulaText: {
    fontSize: 11,
    color: '#0369a1',
  },
  footerContainer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginBottom: 12,
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  switchSubtitle: {
    fontSize: 11,
    color: '#64748b',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#475569',
  },
  totalValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#16a34a',
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748b',
  },
  saveBtn: {
    flex: 2,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
});
