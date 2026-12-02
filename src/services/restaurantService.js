import {
  get,
  onValue,
  push,
  ref,
  remove,
  runTransaction,
  set,
  update,
} from 'firebase/database';
import { db } from '../firebase';
import { INITIAL_MENU } from '../data/initialMenu';

export const DEFAULT_CONFIG = {
  restaurantName: 'La Mesa Digital',
  tableCount: 12,
  staffPin: '1234',
  managerUser: 'gerente@restaurante.pe',
  managerPass: 'admin123',
  geminiApiKey: '',
};

function withTimeout(promise, ms = 12000) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              'Tiempo de espera agotado al conectar con Firebase Realtime Database.'
            )
          ),
        ms
      )
    ),
  ]);
}

let menuSeedPromise = null;
async function ensureMenuSeeded() {
  if (menuSeedPromise) return menuSeedPromise;
  menuSeedPromise = (async () => {
    const seededSnap = await get(ref(db, 'meta/menuSeeded'));
    if (seededSnap.val() === true) return;

    const menuSnap = await get(ref(db, 'menu'));
    if (!menuSnap.exists()) {
      const updates = {};
      INITIAL_MENU.forEach((item, idx) => {
        updates[item.id] = { ...item, available: true, imageUrl: '', sortOrder: idx };
      });
      await set(ref(db, 'menu'), updates);
    }
    await set(ref(db, 'meta/menuSeeded'), true);
  })().catch((err) => {
    menuSeedPromise = null;
    console.error('Error sembrando menú en RTDB:', err);
  });
  return menuSeedPromise;
}

export function subscribeMenu(onData, onError) {
  ensureMenuSeeded();
  const menuRef = ref(db, 'menu');
  return onValue(
    menuRef,
    (snap) => {
      if (!snap.exists()) {
        onData([]);
        return;
      }
      const raw = snap.val();
      const items = Object.entries(raw).map(([id, val]) => ({ id, ...val }));
      items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      onData(items);
    },
    (err) => {
      console.error('Error leyendo menú:', err);
      onError?.(err);
    }
  );
}

export function subscribeOrders(
  { tableNumber = null, activeOnly = false, openBillOnly = false } = {},
  onData,
  onError
) {
  const ordersRef = ref(db, 'orders');
  return onValue(
    ordersRef,
    (snap) => {
      if (!snap.exists()) {
        onData([]);
        return;
      }
      const raw = snap.val();
      let orders = Object.entries(raw).map(([id, val]) => ({ id, ...val }));

      if (tableNumber != null) {
        orders = orders.filter((o) => Number(o.tableNumber) === Number(tableNumber));
      }
      if (openBillOnly) {
        orders = orders.filter((o) => o.billClosed !== true);
      }
      if (activeOnly) {
        orders = orders.filter((o) => o.status !== 'entregada');
      }

      orders.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      onData(orders);
    },
    (err) => {
      console.error('Error leyendo órdenes:', err);
      onError?.(err);
    }
  );
}

export async function createOrder({ tableNumber, customerName, items }) {
  const counterRef = ref(db, 'meta/nextOrderNumber');
  const txResult = await withTimeout(
    runTransaction(counterRef, (current) => (current || 101) + 1)
  );
  const orderNumber = (txResult.snapshot.val() || 102) - 1;

  const total = items.reduce((sum, it) => sum + Number(it.price) * Number(it.quantity), 0);
  const cleanName = customerName?.trim() ? customerName.trim().slice(0, 40) : `Mesa ${tableNumber}`;

  const orderRef = push(ref(db, 'orders'));
  await withTimeout(
    set(orderRef, {
      orderNumber,
      tableNumber: Number(tableNumber),
      customerName: cleanName,
      items: items.map((it) => ({
        id: it.id,
        name: it.name,
        emoji: it.emoji || '🍽️',
        price: Number(it.price),
        quantity: Number(it.quantity),
        notes: typeof it.notes === 'string' ? it.notes.trim().slice(0, 140) : '',
      })),
      total,
      status: 'pendiente',
      billClosed: false,
      createdAt: new Date().toISOString(),
      startedAt: null,
      readyAt: null,
      deliveredAt: null,
    })
  );

  return { id: orderRef.key, orderNumber, tableNumber: Number(tableNumber), total };
}

export async function updateOrderStatus(orderId, status) {
  const now = new Date().toISOString();
  const patch = { status };

  if (status === 'preparando') {
    patch.startedAt = now;
    patch.readyAt = null;
    patch.deliveredAt = null;
  } else if (status === 'lista') {
    patch.readyAt = now;
    patch.deliveredAt = null;
  } else if (status === 'entregada') {
    patch.deliveredAt = now;
  } else if (status === 'pendiente') {
    patch.startedAt = null;
    patch.readyAt = null;
    patch.deliveredAt = null;
  }

  await withTimeout(update(ref(db, `orders/${orderId}`), patch));
}

export async function closeTableBill(tableNumber) {
  const snap = await withTimeout(get(ref(db, 'orders')));
  if (!snap.exists()) return;
  const now = new Date().toISOString();
  const updates = {};

  for (const [id, order] of Object.entries(snap.val())) {
    if (Number(order.tableNumber) === Number(tableNumber) && order.billClosed !== true) {
      updates[`${id}/billClosed`] = true;
      updates[`${id}/closedAt`] = now;
      if (order.status !== 'entregada') {
        updates[`${id}/status`] = 'entregada';
        updates[`${id}/deliveredAt`] = now;
      }
    }
  }

  if (Object.keys(updates).length > 0) {
    await withTimeout(update(ref(db, 'orders'), updates));
  }
}

export async function submitTablePayment({ tableNumber, method, refText = '' }) {
  const snap = await withTimeout(get(ref(db, 'orders')));
  if (!snap.exists()) return;
  const now = new Date().toISOString();
  const updates = {};
  const status = method === 'tarjeta' ? 'pagado_simulado' : 'por_verificar';

  for (const [id, order] of Object.entries(snap.val())) {
    if (Number(order.tableNumber) === Number(tableNumber) && order.billClosed !== true) {
      updates[`${id}/paymentMethod`] = method;
      updates[`${id}/paymentStatus`] = status;
      updates[`${id}/paymentRef`] = refText.trim().slice(0, 80);
      updates[`${id}/paidAt`] = now;
    }
  }

  if (Object.keys(updates).length > 0) {
    await withTimeout(update(ref(db, 'orders'), updates));
  }
}

export async function clearDeliveredOrders() {
  const snap = await withTimeout(get(ref(db, 'orders')));
  if (!snap.exists()) return;
  const raw = snap.val();
  const updates = {};
  for (const [id, order] of Object.entries(raw)) {
    if (order.status === 'entregada') {
      updates[id] = null;
    }
  }
  if (Object.keys(updates).length > 0) {
    await withTimeout(update(ref(db, 'orders'), updates));
  }
}

export async function seedDemoOrders() {
  const snap = await get(ref(db, 'orders'));
  if (snap.exists()) return;

  await set(ref(db, 'meta/nextOrderNumber'), 104);
  const now = Date.now();
  const demo = [
    {
      orderNumber: 101,
      tableNumber: 4,
      customerName: 'Mesa 4',
      items: [
        { id: 'pla-2', name: 'Tacos al Pastor (4 pzas)', emoji: '🌮', price: 185, quantity: 2, notes: 'Salsa aparte' },
        { id: 'beb-1', name: 'Agua Fresca de Horchata', emoji: '🥛', price: 55, quantity: 2, notes: '' },
      ],
      total: 480,
      status: 'lista',
      createdAt: new Date(now - 10 * 60000).toISOString(),
      startedAt: new Date(now - 8 * 60000).toISOString(),
      readyAt: new Date(now - 1 * 60000).toISOString(),
      deliveredAt: null,
    },
    {
      orderNumber: 102,
      tableNumber: 2,
      customerName: 'Mesa 2',
      items: [
        { id: 'pla-1', name: 'Hamburguesa Clásica Smash', emoji: '🍔', price: 210, quantity: 1, notes: 'Sin pepinillos' },
        { id: 'ent-3', name: 'Papas Bravas de la Casa', emoji: '🍟', price: 110, quantity: 1, notes: '' },
      ],
      total: 320,
      status: 'preparando',
      createdAt: new Date(now - 5 * 60000).toISOString(),
      startedAt: new Date(now - 3 * 60000).toISOString(),
      readyAt: null,
      deliveredAt: null,
    },
    {
      orderNumber: 103,
      tableNumber: 7,
      customerName: 'Mesa 7',
      items: [
        { id: 'ent-1', name: 'Guacamole con Totopos', emoji: '🥑', price: 120, quantity: 1, notes: 'Poco picante' },
        { id: 'pla-5', name: 'Pizza Margarita Artesanal', emoji: '🍕', price: 220, quantity: 1, notes: '' },
      ],
      total: 340,
      status: 'pendiente',
      createdAt: new Date(now - 2 * 60000).toISOString(),
      startedAt: null,
      readyAt: null,
      deliveredAt: null,
    },
  ];

  for (const order of demo) {
    await set(push(ref(db, 'orders')), order);
  }
}

export function subscribeConfig(onData, onError) {
  const configRef = ref(db, 'meta/config');
  return onValue(
    configRef,
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_CONFIG);
      } else {
        const data = snap.val();
        onData({
          restaurantName: data.restaurantName || DEFAULT_CONFIG.restaurantName,
          tableCount: Math.max(1, Math.min(99, Number(data.tableCount) || DEFAULT_CONFIG.tableCount)),
          staffPin: String(data.staffPin || DEFAULT_CONFIG.staffPin),
          managerUser: String(data.managerUser || DEFAULT_CONFIG.managerUser),
          managerPass: String(data.managerPass || DEFAULT_CONFIG.managerPass),
          geminiApiKey: String(data.geminiApiKey || ''),
        });
      }
    },
    (err) => {
      console.error('Error en suscripción de configuración:', err);
      onError?.(err);
    }
  );
}

export async function saveConfig({ restaurantName, tableCount, staffPin, managerUser, managerPass, geminiApiKey }) {
  const payload = {};
  if (tableCount !== undefined) {
    payload.tableCount = Math.max(1, Math.min(99, Math.floor(Number(tableCount) || 12)));
  }
  if (restaurantName !== undefined) {
    payload.restaurantName = (restaurantName || '').trim().slice(0, 50) || DEFAULT_CONFIG.restaurantName;
  }
  if (typeof staffPin === 'string' && staffPin.trim().length >= 4) {
    payload.staffPin = staffPin.trim().slice(0, 12);
  }
  if (typeof managerUser === 'string' && managerUser.trim().length >= 3) {
    payload.managerUser = managerUser.trim().slice(0, 60);
  }
  if (typeof managerPass === 'string' && managerPass.trim().length >= 4) {
    payload.managerPass = managerPass.trim().slice(0, 40);
  }
  if (typeof geminiApiKey === 'string') {
    payload.geminiApiKey = geminiApiKey.trim();
  }
  if (Object.keys(payload).length > 0) {
    await withTimeout(update(ref(db, 'meta/config'), payload));
  }
}

export async function saveMenuItem(item) {
  const id = item.id || push(ref(db, 'menu')).key;
  const payload = {
    id,
    name: (item.name || '').trim(),
    category: (item.category || 'Platos Fuertes').trim(),
    price: Math.max(0, Number(item.price) || 0),
    prepTime: Math.max(1, Math.round(Number(item.prepTime) || 10)),
    description: (item.description || '').trim(),
    emoji: (item.emoji || '🍽️').trim() || '🍽️',
    tag: (item.tag || '').trim(),
    imageUrl: (item.imageUrl || '').trim(),
    available: item.available !== false,
    sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : Date.now(),
  };
  await withTimeout(set(ref(db, `menu/${id}`), payload));
  return payload;
}

export async function deleteMenuItem(id) {
  await withTimeout(remove(ref(db, `menu/${id}`)));
}
