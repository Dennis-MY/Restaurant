import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Topbar } from '../components/Topbar';
import { Toast } from '../components/Toast';
import { RestaurantChat } from '../components/RestaurantChat';
import { PaymentModal } from '../components/PaymentModal';
import { useOrders } from '../hooks/useOrders';
import { DEFAULT_CONFIG, subscribeConfig, subscribeMenu } from '../services/restaurantService';
import { elapsedMinutes, formatPrice, playReadyChime } from '../utils/format';

const STATUS_LABELS = {
  pendiente: '⏳ En cola',
  preparando: '🔥 Preparando',
  lista: '✅ ¡Listo para servir!',
  entregada: '🍽️ Entregada',
};

function getInitialTable(searchParams) {
  const paramTable = Number(searchParams.get('mesa'));
  if (Number.isInteger(paramTable) && paramTable >= 1 && paramTable <= 99) return paramTable;
  const saved = Number(localStorage.getItem('restaurante_mesa'));
  if (Number.isInteger(saved) && saved >= 1 && saved <= 99) return saved;
  return 1;
}

export function MenuPage() {
  const [searchParams] = useSearchParams();
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [tableNumber, setTableNumber] = useState(() => getInitialTable(searchParams));
  const [customerName, setCustomerName] = useState('');
  const [menu, setMenu] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState({});
  const [cartOpen, setCartOpen] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState({ msg: '', isError: false });

  const showToast = (msg, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => setToast({ msg: '', isError: false }), 3200);
  };

  const { orders: tableOrders, online, error, createOrder, submitTablePayment } = useOrders({
    tableNumber,
    openBillOnly: true,
    onOrderUpdated: (order) => {
      if (order.tableNumber === tableNumber && order.status === 'lista') {
        playReadyChime();
        showToast(`🛎️ ¡Tu orden #${order.orderNumber} está LISTA!`);
      }
    },
  });

  useEffect(() => {
    const unsubMenu = subscribeMenu(setMenu, (err) => {
      showToast(err?.message || 'Error conectando con Firestore', true);
    });
    const unsubCfg = subscribeConfig(setConfig);
    return () => {
      unsubMenu();
      unsubCfg();
    };
  }, []);

  const availableMenu = useMemo(
    () => menu.filter((d) => d.available !== false),
    [menu]
  );

  const categories = useMemo(
    () => ['Todos', ...new Set(availableMenu.map((d) => d.category))],
    [availableMenu]
  );

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return availableMenu.filter((dish) => {
      const matchCat = selectedCategory === 'Todos' || dish.category === selectedCategory;
      const matchSearch =
        !q ||
        dish.name.toLowerCase().includes(q) ||
        dish.description.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [menu, selectedCategory, search]);

  const cartEntries = Object.values(cart);
  const cartCount = cartEntries.reduce((acc, it) => acc + it.quantity, 0);
  const cartTotal = cartEntries.reduce((acc, it) => acc + it.dish.price * it.quantity, 0);

  const changeQty = (dish, delta) => {
    setCart((prev) => {
      const current = prev[dish.id];
      const nextQty = (current ? current.quantity : 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[dish.id];
        return copy;
      }
      return {
        ...prev,
        [dish.id]: {
          dish,
          quantity: nextQty,
          notes: current ? current.notes : '',
        },
      };
    });
  };

  const updateNote = (dishId, notes) => {
    setCart((prev) => {
      if (!prev[dishId]) return prev;
      return {
        ...prev,
        [dishId]: { ...prev[dishId], notes },
      };
    });
  };

  const handleTableChange = (e) => {
    const num = Number(e.target.value);
    setTableNumber(num);
    localStorage.setItem('restaurante_mesa', String(num));
  };

  const handleSubmitOrder = async () => {
    if (cartEntries.length === 0) return;
    setSubmitting(true);
    try {
      const order = await createOrder({
        tableNumber,
        customerName: customerName.trim(),
        items: cartEntries.map((entry) => ({
          id: entry.dish.id,
          name: entry.dish.name,
          emoji: entry.dish.emoji,
          price: entry.dish.price,
          quantity: entry.quantity,
          notes: entry.notes,
        })),
      });
      setCart({});
      setCartOpen(false);
      showToast(`✅ ¡Pedido #${order.orderNumber} enviado a cocina!`);
    } catch (err) {
      showToast(err.message || 'Error al enviar pedido', true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Topbar icon="🍽️" title={config.restaurantName} online={online} clientMode />

      <main className="container">
        {error && (
          <div
            style={{
              background: '#fee2e2',
              color: '#991b1b',
              padding: '12px 16px',
              borderRadius: 12,
              marginBottom: 14,
              fontSize: '0.9rem',
              fontWeight: 600,
            }}
          >
            ⚠️ Firestore: {error}
          </div>
        )}

        <section className="hero-table-bar">
          <div>
            <h1 style={{ fontSize: '1.3rem', fontWeight: 900 }}>Ordena directo desde tu mesa</h1>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Sin esperar al mesero. Tu pedido llega al instante a cocina.
            </p>
          </div>
          <div className="table-selector-wrap">
            <span className="table-badge">Mesa {tableNumber}</span>
            <select
              className="select-input"
              aria-label="Seleccionar mesa"
              value={tableNumber}
              onChange={handleTableChange}
            >
              {Array.from({ length: config.tableCount }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  Mesa {n}
                </option>
              ))}
            </select>
            <input
              type="text"
              className="text-input"
              placeholder="Tu nombre (opcional)"
              maxLength={40}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              style={{ width: 170 }}
            />
          </div>
        </section>

        {tableOrders.length > 0 && (
          <section className="my-orders-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
              <h2 className="section-title" style={{ marginBottom: 0 }}>
                🛎️ Pedidos de tu mesa ({tableOrders.length})
              </h2>
              <button
                className="btn btn-secondary"
                style={{ fontWeight: 800, border: '1px solid var(--border)' }}
                onClick={() => setBillOpen(true)}
              >
                🧾 Ver mi Cuenta ({formatPrice(tableOrders.reduce((s, o) => s + Number(o.total || 0), 0))})
              </button>
            </div>
            <div className="my-orders-grid">
              {tableOrders.map((order) => (
                <article key={order.id} className={`my-order-card status-${order.status}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong>Orden #{order.orderNumber}</strong>
                    <span className={`status-pill status-${order.status}`}>
                      {STATUS_LABELS[order.status] || order.status}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: 8 }}>
                    {order.items.map((it, idx) => (
                      <div key={idx}>
                        {it.quantity}× {it.emoji} {it.name}
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    <span>Hace {elapsedMinutes(order.createdAt)} min</span>
                    <strong>{formatPrice(order.total)}</strong>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="menu-controls">
          <div className="category-pills">
            {categories.map((cat) => (
              <button
                key={cat}
                className={`cat-pill ${selectedCategory === cat ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
          <input
            type="search"
            className="text-input search-box"
            placeholder="Buscar platillo o bebida..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </section>

        <section className="menu-grid">
          {filteredMenu.length === 0 ? (
            <div className="empty-state" style={{ gridColumn: '1 / -1' }}>
              No se encontraron platillos con &quot;{search}&quot;.
            </div>
          ) : (
            filteredMenu.map((dish) => {
              const qty = cart[dish.id]?.quantity || 0;
              return (
                <article key={dish.id} className="dish-card">
                  <div>
                    {dish.imageUrl && (
                      <img src={dish.imageUrl} alt={dish.name} className="dish-photo" />
                    )}
                    <div className="dish-top">
                      {!dish.imageUrl && (
                        <div className="dish-emoji">{dish.emoji || '🍽️'}</div>
                      )}
                      <div className="dish-meta">
                        {dish.tag && <span className="dish-tag">{dish.tag}</span>}
                        <h3 className="dish-name">{dish.name}</h3>
                        <p className="dish-desc">{dish.description}</p>
                      </div>
                    </div>
                  </div>
                  <div className="dish-footer">
                    <div>
                      <div className="dish-price">{formatPrice(dish.price)}</div>
                      <div className="dish-time">⏱ ~{dish.prepTime} min</div>
                    </div>
                    {qty > 0 ? (
                      <div className="qty-control">
                        <button className="qty-btn" onClick={() => changeQty(dish, -1)} aria-label="Quitar uno">
                          −
                        </button>
                        <span className="qty-val">{qty}</span>
                        <button className="qty-btn" onClick={() => changeQty(dish, 1)} aria-label="Agregar uno">
                          +
                        </button>
                      </div>
                    ) : (
                      <button className="btn btn-primary" onClick={() => changeQty(dish, 1)}>
                        + Agregar
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>
      </main>

      {cartCount > 0 && (
        <div className="cart-bar">
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>
              {cartCount} {cartCount === 1 ? 'platillo' : 'platillos'} en tu pedido
            </div>
            <div style={{ fontSize: '0.85rem', opacity: 0.85 }}>
              Total: {formatPrice(cartTotal)} • Mesa {tableNumber}
            </div>
          </div>
          <button className="btn btn-primary" onClick={() => setCartOpen(true)}>
            Ver Pedido →
          </button>
        </div>
      )}

      {cartOpen && (
        <div
          className="modal-backdrop open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCartOpen(false);
          }}
        >
          <div className="modal-sheet">
            <div className="modal-header">
              <div>
                <h3 style={{ fontWeight: 900, fontSize: '1.15rem' }}>Tu Pedido</h3>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Mesa {tableNumber}</div>
              </div>
              <button className="btn btn-secondary" style={{ padding: '6px 12px' }} onClick={() => setCartOpen(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              {cartEntries.length === 0 ? (
                <div className="empty-state">Tu pedido está vacío. Agrega platillos de la carta.</div>
              ) : (
                cartEntries.map((item) => (
                  <div key={item.dish.id} className="cart-item-row">
                    <div className="cart-item-top">
                      <div>
                        <strong>
                          {item.dish.emoji} {item.dish.name}
                        </strong>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                          {formatPrice(item.dish.price)} c/u · Subtotal {formatPrice(item.dish.price * item.quantity)}
                        </div>
                      </div>
                      <div className="qty-control">
                        <button className="qty-btn" onClick={() => changeQty(item.dish, -1)}>
                          −
                        </button>
                        <span className="qty-val">{item.quantity}</span>
                        <button className="qty-btn" onClick={() => changeQty(item.dish, 1)}>
                          +
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      className="note-input"
                      value={item.notes}
                      onChange={(e) => updateNote(item.dish.id, e.target.value)}
                      placeholder="Nota para cocina (ej. sin cebolla, poco picante)..."
                      maxLength={140}
                    />
                  </div>
                ))
              )}
            </div>
            <div className="modal-footer">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span style={{ fontWeight: 700, color: 'var(--text-muted)' }}>Total a pagar</span>
                <span style={{ fontSize: '1.3rem', fontWeight: 900 }}>{formatPrice(cartTotal)}</span>
              </div>
              <button
                className="btn btn-primary"
                style={{ width: '100%', padding: 13, fontSize: '1rem' }}
                disabled={submitting || cartEntries.length === 0}
                onClick={handleSubmitOrder}
              >
                {submitting ? 'Enviando a cocina...' : 'Enviar Pedido a Cocina 🚀'}
              </button>
            </div>
          </div>
        </div>
      )}

      {billOpen && (
        <div
          className="modal-backdrop open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBillOpen(false);
          }}
        >
          <div className="modal-sheet">
            <div className="modal-header">
              <div>
                <h3 style={{ fontWeight: 900, fontSize: '1.15rem' }}>🧾 Cuenta de la Mesa {tableNumber}</h3>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Resumen de todo lo consumido antes de pagar
                </div>
              </div>
              <button className="btn btn-secondary" style={{ padding: '6px 12px' }} onClick={() => setBillOpen(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              {tableOrders.map((order) => (
                <div key={order.id} className="cart-item-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>Orden #{order.orderNumber}</strong>
                    <span className={`status-pill status-${order.status}`}>
                      {STATUS_LABELS[order.status] || order.status}
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.88rem' }}>
                    {order.items.map((it, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <span>
                          {it.quantity}× {it.emoji} {it.name}
                        </span>
                        <span style={{ fontWeight: 700 }}>{formatPrice(it.price * it.quantity)}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed var(--border)', paddingTop: 6, fontSize: '0.84rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Subtotal orden</span>
                    <strong>{formatPrice(order.total)}</strong>
                  </div>
                </div>
              ))}
            </div>
            <div className="modal-footer">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontWeight: 800 }}>Total de la Mesa {tableNumber}</span>
                <span style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--primary)' }}>
                  {formatPrice(tableOrders.reduce((s, o) => s + Number(o.total || 0), 0))}
                </span>
              </div>
              {(() => {
                const paidOrder = tableOrders.find((o) => o.paymentStatus);
                if (paidOrder) {
                  return (
                    <div
                      style={{
                        background: 'var(--success-bg)',
                        color: 'var(--success)',
                        padding: '10px 12px',
                        borderRadius: 10,
                        fontSize: '0.84rem',
                        fontWeight: 700,
                        textAlign: 'center',
                      }}
                    >
                      ✅ Pago registrado ({paidOrder.paymentRef || paidOrder.paymentMethod}). El mesero confirmará y liberará la mesa.
                    </div>
                  );
                }
                return (
                  <button
                    className="btn btn-success"
                    style={{ width: '100%', padding: 12, fontSize: '0.98rem' }}
                    onClick={() => {
                      setBillOpen(false);
                      setPayOpen(true);
                    }}
                  >
                    💳 Pagar mi Cuenta Ahora
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      <PaymentModal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        tableNumber={tableNumber}
        total={tableOrders.reduce((s, o) => s + Number(o.total || 0), 0)}
        restaurantName={config.restaurantName}
        onConfirmPayment={async ({ method, refText }) => {
          await submitTablePayment({ tableNumber, method, refText });
          showToast(`✅ Pago enviado (${refText}). ¡Gracias!`);
        }}
      />

      <RestaurantChat
        restaurantName={config.restaurantName}
        tableCount={config.tableCount}
        tableNumber={tableNumber}
        menu={menu}
        tableOrders={tableOrders}
        apiKey={config.geminiApiKey}
        onCreateOrder={async ({ items, customerName: aiName }) => {
          const order = await createOrder({
            tableNumber,
            customerName: (aiName || customerName || '').trim(),
            items,
          });
          showToast(`✅ ¡Pedido #${order.orderNumber} creado por el asistente!`);
          return order;
        }}
      />

      <Toast message={toast.msg} isError={toast.isError} />
    </>
  );
}
