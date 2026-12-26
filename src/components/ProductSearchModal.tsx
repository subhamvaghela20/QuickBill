import { displayName } from '../utils/gujarati';
import React, { useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { Product, ProductUnit } from '../types';
import { formatINR, formatRateWithUnit } from '../utils/formatters';

interface ProductSearchModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  existingProductIds?: string[];
}

export const ProductSearchModal: React.FC<ProductSearchModalProps> = ({
  visible,
  onClose,
  onSelectProduct,
  existingProductIds = [],
}) => {
  const insets = useSafeAreaInsets();
  const { products, addProduct } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [newProductName, setNewProductName] = useState('');
  const [newProductCategory, setNewProductCategory] = useState('Vegetables');

  const isAlreadyInOrder = (item: Product) => {
    if (!existingProductIds || existingProductIds.length === 0) return false;
    return (
      existingProductIds.includes(item.id) ||
      existingProductIds.includes(item.name.toLowerCase())
    );
  };

  const filteredProducts = products.filter((p) =>
    [p.name, displayName(p)].some(n => n.toLowerCase().includes(searchQuery.toLowerCase().trim()))
  );

  const exactMatch = products.some(
    (p) => [p.name, displayName(p)].some(n => n.toLowerCase() === searchQuery.trim().toLowerCase())
  );

  const handleQuickAddAndSelect = async (nameToUse: string) => {
    if (!nameToUse.trim()) return;
    const lower = nameToUse.toLowerCase();
    let detectedUnit: ProductUnit = 'kg';
    let detectedCategory = newProductCategory;

    if (lower.includes('oil') || lower.includes('tel') || lower.includes('तेल')) {
      detectedUnit = 'Tin';
      detectedCategory = 'Oil';
    } else if (lower.includes('loth') || lower.includes('atta') || lower.includes('flour') || lower.includes('आटा') || lower.includes('चावल') || lower.includes('rice')) {
      detectedUnit = 'Bag';
      detectedCategory = 'Loth / Flour';
    }

    const newProd = await addProduct(nameToUse.trim(), detectedCategory, undefined, detectedUnit);
    setSearchQuery('');
    setIsAddingNew(false);
    onSelectProduct(newProd);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.container, { paddingBottom: insets.bottom }]}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Select or Add Product</Text>
              <Text style={styles.subtitle}>Choose from catalog or type new product</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color="#4b5563" />
            </TouchableOpacity>
          </View>

          {/* Search Input */}
          <View style={styles.searchBarContainer}>
            <Ionicons name="search" size={20} color="#9ca3af" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search product (e.g. Tomato, Rice)..."
              placeholderTextColor="#9ca3af"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color="#9ca3af" />
              </TouchableOpacity>
            )}
          </View>

          {/* Quick Add Banner if no exact match */}
          {searchQuery.trim().length > 1 && !exactMatch && (
            <TouchableOpacity
              style={styles.quickAddBanner}
              onPress={() => handleQuickAddAndSelect(searchQuery)}
            >
              <Ionicons name="add-circle" size={22} color="#0f172a" />
              <View style={{ flex: 1 }}>
                <Text style={styles.quickAddTitle}>Add "{searchQuery.trim()}" as new product</Text>
                <Text style={styles.quickAddSubtitle}>Tap here to add to catalog & select</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#0f172a" />
            </TouchableOpacity>
          )}

          {/* Product List */}
          <FlatList
            style={{ flex: 1 }}
            keyboardDismissMode="on-drag"
            data={filteredProducts}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const inOrder = isAlreadyInOrder(item);
              return (
                <TouchableOpacity
                  style={[styles.productItem, inOrder && styles.productItemInOrder]}
                  onPress={() => {
                    onSelectProduct(item);
                    setSearchQuery('');
                    onClose();
                  }}
                >
                  <View style={styles.productInfo}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.productName}>{displayName(item)}{displayName(item) !== item.name ? " · " + item.name : ""}</Text>
                      {inOrder && (
                        <View style={styles.overrideBadgeSmall}>
                          <Text style={styles.overrideBadgeSmallText}>Override</Text>
                        </View>
                      )}
                    </View>
                    {item.category && (
                      <Text style={styles.productCategory}>{item.category}</Text>
                    )}
                  </View>
                  {item.defaultRatePerKg ? (
                    <View style={styles.rateTag}>
                      <Text style={styles.rateTagText}>
                        {formatRateWithUnit(item.defaultRatePerKg, item.unit)}
                      </Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              !exactMatch && searchQuery.trim().length > 0 ? null : (
                <View style={styles.emptyContainer}>
                  <Ionicons name="basket-outline" size={40} color="#9ca3af" />
                  <Text style={styles.emptyText}>No products found</Text>
                  <Text style={styles.emptySubText}>
                    Type a new name above to add it immediately
                  </Text>
                </View>
              )
            }
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    height: '80%',
    paddingTop: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  subtitle: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
  closeButton: {
    padding: 6,
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
    marginHorizontal: 20,
    marginTop: 14,
    paddingHorizontal: 12,
    height: 46,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#111827',
  },
  quickAddBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    marginHorizontal: 20,
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    gap: 10,
  },
  quickAddTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
  quickAddSubtitle: {
    fontSize: 11,
    color: '#475569',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  productItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  productItemInOrder: {
    backgroundColor: '#fffbeb',
    borderRadius: 8,
    paddingHorizontal: 8,
  },
  overrideBadgeSmall: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  overrideBadgeSmallText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b45309',
    textTransform: 'uppercase',
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1f2937',
  },
  productCategory: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 1,
  },
  rateTag: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  rateTagText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#047857',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#4b5563',
    marginTop: 10,
  },
  emptySubText: {
    fontSize: 12,
    color: '#9ca3af',
    marginTop: 4,
  },
});
