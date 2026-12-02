import { useEffect, useRef, useState } from 'react';
import {
  clearDeliveredOrders,
  closeTableBill,
  createOrder,
  seedDemoOrders,
  submitTablePayment,
  subscribeOrders,
  updateOrderStatus,
} from '../services/restaurantService';

export function useOrders({
  tableNumber = null,
  activeOnly = false,
  openBillOnly = false,
  onOrderCreated,
  onOrderUpdated,
} = {}) {
  const [orders, setOrders] = useState([]);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState(null);

  const prevMapRef = useRef(null);
  const onCreatedRef = useRef(onOrderCreated);
  const onUpdatedRef = useRef(onOrderUpdated);
  onCreatedRef.current = onOrderCreated;
  onUpdatedRef.current = onOrderUpdated;

  useEffect(() => {
    prevMapRef.current = null;
    const unsubscribe = subscribeOrders(
      { tableNumber, activeOnly, openBillOnly },
      (nextOrders) => {
        setOnline(true);
        setError(null);

        const prevMap = prevMapRef.current;
        if (prevMap) {
          for (const order of nextOrders) {
            const prev = prevMap.get(order.id);
            if (!prev) {
              onCreatedRef.current?.(order);
            } else if (prev.status !== order.status) {
              onUpdatedRef.current?.(order, prev.status);
            }
          }
        }

        prevMapRef.current = new Map(nextOrders.map((o) => [o.id, o]));
        setOrders(nextOrders);
      },
      (err) => {
        setOnline(false);
        setError(err?.message || 'Error de conexión con Firestore');
      }
    );

    return () => unsubscribe();
  }, [tableNumber, activeOnly, openBillOnly]);

  return {
    orders,
    online,
    error,
    createOrder,
    updateStatus: updateOrderStatus,
    closeTableBill,
    submitTablePayment,
    clearDelivered: clearDeliveredOrders,
    seedDemoOrders,
  };
}
