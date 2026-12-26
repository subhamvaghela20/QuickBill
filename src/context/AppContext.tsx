import React, { createContext, useContext, useEffect, useState } from 'react';
import { PriceHistoryEntry, Product, ProductUnit, PurchaseOrder, PurchaseOrderItem } from '../types';
import {
  loadProducts,
  loadPurchaseOrders,
  saveProducts,
  savePurchaseOrders,
} from '../storage/storage';

export interface OrderItemValueInput {
  itemId: string;
  totalAmount: number;
  ratePerKg: number;
}

interface AppContextType {
  products: Product[];
  purchaseOrders: PurchaseOrder[];
  loading: boolean;
  addProduct: (
    name: string,
    category?: string,
    defaultRate?: number,
    unit?: ProductUnit
  ) => Promise<Product>;
  updateProduct: (
    id: string,
    updates: { name: string; gujaratiName?: string; category?: string; defaultRatePerKg?: number; unit?: ProductUnit }
  ) => Promise<Product>;
  deleteProduct: (id: string) => Promise<void>;
  savePurchaseOrder: (orderData: {
    date: string;
    shopName?: string;
    items: PurchaseOrderItem[];
    notes?: string;
    totalAmount?: number;
  }) => Promise<PurchaseOrder>;
  updatePurchaseOrder: (
    id: string,
    orderData: {
      date: string;
      shopName?: string;
      items: PurchaseOrderItem[];
      notes?: string;
      totalAmount?: number;
    }
  ) => Promise<PurchaseOrder>;
  deletePurchaseOrder: (id: string) => Promise<void>;
  applyOrderValues: (
    orderId: string,
    itemValues: OrderItemValueInput[],
    updateProductsAutomatically?: boolean
  ) => Promise<{ updatedOrder: PurchaseOrder; updatedProducts: Product[] }>;
  clearProducts: () => Promise<void>;
  refreshData: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshData = async () => {
    try {
      const [loadedProducts, loadedOrders] = await Promise.all([
        loadProducts(),
        loadPurchaseOrders(),
      ]);
      setProducts(loadedProducts);
      setPurchaseOrders(loadedOrders);
    } catch (err) {
      console.error('Failed to load data in AppProvider:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  const addProduct = async (
    name: string,
    category: string = 'General',
    defaultRate?: number,
    unit: ProductUnit = 'kg'
  ): Promise<Product> => {
    const trimmed = name.trim();
    const existing = products.find((p) => p.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      return existing;
    }

    const today = new Date().toISOString().split('T')[0];
    const initialHistory: PriceHistoryEntry[] = [];
    if (defaultRate && defaultRate > 0) {
      initialHistory.push({
        id: 'ph_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        date: today,
        rate: defaultRate,
        diff: 0,
        diffPercent: 0,
        unit,
        createdAt: new Date().toISOString(),
        source: 'manual',
      });
    }

    const newProduct: Product = {
      id: 'prod_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      name: trimmed,
      category,
      defaultRatePerKg: defaultRate,
      unit,
      lastUpdated: today,
      priceHistory: initialHistory,
    };

    const updated = [newProduct, ...products];
    setProducts(updated);
    await saveProducts(updated);
    return newProduct;
  };

  const updateProduct = async (
    id: string,
    updates: { name: string; gujaratiName?: string; category?: string; defaultRatePerKg?: number; unit?: ProductUnit }
  ): Promise<Product> => {
    let updatedProduct: Product | undefined;
    const today = new Date().toISOString().split('T')[0];

    const updated = products.map((p) => {
      if (p.id === id) {
        const prevRate = p.defaultRatePerKg;
        const newRate = updates.defaultRatePerKg;
        const rateChanged =
          newRate !== undefined &&
          newRate !== prevRate;
        const existingHistory = p.priceHistory || [];

        let newHistory = existingHistory;
        if (rateChanged && newRate !== undefined && newRate > 0) {
          const diff =
            prevRate !== undefined && prevRate > 0
              ? Math.round((newRate - prevRate) * 100) / 100
              : 0;
          const diffPercent =
            prevRate !== undefined && prevRate > 0
              ? Math.round(((newRate - prevRate) / prevRate) * 1000) / 10
              : 0;

          const entry: PriceHistoryEntry = {
            id: 'ph_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
            date: today,
            rate: newRate,
            previousRate: prevRate,
            diff,
            diffPercent,
            unit: updates.unit || p.unit || 'kg',
            createdAt: new Date().toISOString(),
            source: 'manual',
          };
          newHistory = [entry, ...existingHistory];
        }

        updatedProduct = {
          ...p,
          name: updates.name.trim(),
          gujaratiName: updates.gujaratiName?.trim() || undefined,
          category: updates.category || p.category,
          defaultRatePerKg: updates.defaultRatePerKg,
          previousRatePerKg: rateChanged && prevRate !== undefined ? prevRate : p.previousRatePerKg,
          previousPriceDate: rateChanged ? p.lastUpdated || today : p.previousPriceDate,
          unit: updates.unit || p.unit || 'kg',
          lastUpdated: today,
          priceHistory: newHistory,
        };
        return updatedProduct;
      }
      return p;
    });

    setProducts(updated);
    await saveProducts(updated);
    return updatedProduct || products.find((p) => p.id === id)!;
  };

  const deleteProduct = async (id: string): Promise<void> => {
    const filtered = products.filter((p) => p.id !== id);
    setProducts(filtered);
    await saveProducts(filtered);
  };

  const savePurchaseOrder = async (orderData: {
    date: string;
    shopName?: string;
    items: PurchaseOrderItem[];
    notes?: string;
    totalAmount?: number;
  }) => {
    const totalWeightKg = orderData.items.reduce((sum, item) => sum + item.quantityKg, 0);
    const orderId = 'po_' + Date.now();
    const orderNumber = 'PO-' + Math.floor(1000 + Math.random() * 9000);

    const calculatedTotalAmount =
      orderData.totalAmount !== undefined
        ? orderData.totalAmount
        : orderData.items.reduce((sum, item) => sum + (item.totalAmount || 0), 0);

    const newOrder: PurchaseOrder = {
      id: orderId,
      orderNumber,
      date: orderData.date,
      shopName: orderData.shopName?.trim(),
      items: orderData.items,
      totalWeightKg: Math.round(totalWeightKg * 1000) / 1000,
      totalAmount: calculatedTotalAmount > 0 ? Math.round(calculatedTotalAmount * 100) / 100 : undefined,
      createdAt: new Date().toISOString(),
      notes: orderData.notes,
    };

    const updated = [newOrder, ...purchaseOrders];
    setPurchaseOrders(updated);
    await savePurchaseOrders(updated);
    return newOrder;
  };

  const updatePurchaseOrder = async (
    id: string,
    orderData: {
      date: string;
      shopName?: string;
      items: PurchaseOrderItem[];
      notes?: string;
      totalAmount?: number;
    }
  ): Promise<PurchaseOrder> => {
    const totalWeightKg = orderData.items.reduce((sum, item) => sum + item.quantityKg, 0);
    const calculatedTotalAmount =
      orderData.totalAmount !== undefined
        ? orderData.totalAmount
        : orderData.items.reduce((sum, item) => sum + (item.totalAmount || 0), 0);

    let updatedOrder: PurchaseOrder | undefined;
    const updated = purchaseOrders.map((o) => {
      if (o.id === id) {
        updatedOrder = {
          ...o,
          date: orderData.date,
          shopName: orderData.shopName?.trim(),
          items: orderData.items,
          totalWeightKg: Math.round(totalWeightKg * 1000) / 1000,
          totalAmount: calculatedTotalAmount > 0 ? Math.round(calculatedTotalAmount * 100) / 100 : o.totalAmount,
          notes: orderData.notes,
        };
        return updatedOrder;
      }
      return o;
    });

    setPurchaseOrders(updated);
    await savePurchaseOrders(updated);
    return updatedOrder || purchaseOrders.find((o) => o.id === id)!;
  };

  const deletePurchaseOrder = async (id: string) => {
    const filtered = purchaseOrders.filter((o) => o.id !== id);
    setPurchaseOrders(filtered);
    await savePurchaseOrders(filtered);
  };

  const applyOrderValues = async (
    orderId: string,
    itemValues: OrderItemValueInput[],
    updateProductsAutomatically: boolean = true
  ): Promise<{ updatedOrder: PurchaseOrder; updatedProducts: Product[] }> => {
    const targetOrder = purchaseOrders.find((o) => o.id === orderId);
    if (!targetOrder) {
      throw new Error(`Order ${orderId} not found`);
    }

    const valuesMap = new Map<string, OrderItemValueInput>();
    itemValues.forEach((v) => valuesMap.set(v.itemId, v));

    let orderTotalAmount = 0;
    const updatedItems: PurchaseOrderItem[] = targetOrder.items.map((item) => {
      const val = valuesMap.get(item.id);
      if (val && val.totalAmount > 0 && item.quantityKg > 0) {
        const ratePerKg =
          val.ratePerKg > 0
            ? val.ratePerKg
            : Math.round((val.totalAmount / item.quantityKg) * 100) / 100;
        const totalAmount = Math.round(val.totalAmount * 100) / 100;
        orderTotalAmount += totalAmount;

        const existingProd = products.find(
          (p) =>
            p.id === item.productId ||
            p.name.trim().toLowerCase() === item.productName.trim().toLowerCase()
        );
        const prevRate = existingProd?.defaultRatePerKg;
        const diff =
          prevRate !== undefined && prevRate > 0
            ? Math.round((ratePerKg - prevRate) * 100) / 100
            : 0;
        const diffPercent =
          prevRate !== undefined && prevRate > 0
            ? Math.round(((ratePerKg - prevRate) / prevRate) * 1000) / 10
            : 0;

        return {
          ...item,
          totalAmount,
          ratePerKg,
          previousRatePerKg: prevRate,
          priceDiffPerKg: diff,
          priceDiffPercent: diffPercent,
        };
      } else if (item.totalAmount) {
        orderTotalAmount += item.totalAmount;
      }
      return item;
    });

    const updatedOrder: PurchaseOrder = {
      ...targetOrder,
      items: updatedItems,
      totalAmount: Math.round(orderTotalAmount * 100) / 100,
    };

    const newOrders = purchaseOrders.map((o) => (o.id === orderId ? updatedOrder : o));
    setPurchaseOrders(newOrders);
    await savePurchaseOrders(newOrders);

    let currentProducts = [...products];

    if (updateProductsAutomatically) {
      for (const item of updatedItems) {
        if (item.ratePerKg && item.ratePerKg > 0) {
          const normName = item.productName.trim().toLowerCase();
          const pIndex = currentProducts.findIndex(
            (p) => p.id === item.productId || p.name.trim().toLowerCase() === normName
          );

          if (pIndex >= 0) {
            const existingProduct = currentProducts[pIndex];
            const previousRate = existingProduct.defaultRatePerKg;
            const diff =
              previousRate !== undefined && previousRate > 0
                ? Math.round((item.ratePerKg - previousRate) * 100) / 100
                : 0;
            const diffPercent =
              previousRate !== undefined && previousRate > 0
                ? Math.round(((item.ratePerKg - previousRate) / previousRate) * 1000) / 10
                : 0;

            const historyEntry: PriceHistoryEntry = {
              id: 'ph_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
              date: targetOrder.date,
              rate: item.ratePerKg,
              previousRate,
              diff,
              diffPercent,
              orderNumber: targetOrder.orderNumber,
              orderId: targetOrder.id,
              shopName: targetOrder.shopName,
              totalAmount: item.totalAmount,
              quantity: item.quantityKg,
              unit: item.unit || existingProduct.unit || 'kg',
              createdAt: new Date().toISOString(),
              source: 'order',
            };

            const existingHistory = existingProduct.priceHistory || [];
            // Remove previous entry for this exact same order if user is updating it again
            const filteredHistory = existingHistory.filter((h) => h.orderId !== targetOrder.id);

            currentProducts[pIndex] = {
              ...existingProduct,
              previousRatePerKg: previousRate,
              previousPriceDate: existingProduct.lastUpdated || targetOrder.date,
              defaultRatePerKg: item.ratePerKg,
              unit: existingProduct.unit || item.unit || 'kg',
              lastUpdated: targetOrder.date,
              priceHistory: [historyEntry, ...filteredHistory],
            };
          } else {
            // New product automatically added to catalog
            const newHistory: PriceHistoryEntry = {
              id: 'ph_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
              date: targetOrder.date,
              rate: item.ratePerKg,
              diff: 0,
              diffPercent: 0,
              orderNumber: targetOrder.orderNumber,
              orderId: targetOrder.id,
              shopName: targetOrder.shopName,
              totalAmount: item.totalAmount,
              quantity: item.quantityKg,
              unit: item.unit || 'kg',
              createdAt: new Date().toISOString(),
              source: 'order',
            };

            const newProduct: Product = {
              id: 'prod_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
              name: item.productName.trim(),
              category: 'General',
              defaultRatePerKg: item.ratePerKg,
              unit: item.unit || 'kg',
              lastUpdated: targetOrder.date,
              priceHistory: [newHistory],
            };
            currentProducts = [newProduct, ...currentProducts];
          }
        }
      }

      setProducts(currentProducts);
      await saveProducts(currentProducts);
    }

    return { updatedOrder, updatedProducts: currentProducts };
  };

  const clearProducts = async () => {
    setProducts([]);
    await saveProducts([]);
  };

  return (
    <AppContext.Provider
      value={{
        products,
        purchaseOrders,
        loading,
        addProduct,
        updateProduct,
        deleteProduct,
        savePurchaseOrder,
        updatePurchaseOrder,
        deletePurchaseOrder,
        applyOrderValues,
        clearProducts,
        refreshData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
