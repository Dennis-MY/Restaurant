import { useEffect, useMemo, useState } from 'react';
import { Topbar } from '../components/Topbar';
import { Toast } from '../components/Toast';
import { useStaffSession } from '../components/StaffGuard';
import { useOrders } from '../hooks/useOrders';
import { useTicker } from '../hooks/useTicker';
import { DEFAULT_CONFIG, subscribeConfig } from '../services/restaurantService';
import { formatClock, formatElapsed, formatPrice, getAudioContext, playReadyChime } from '../utils/format';

export function PantallaPage() {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [tableFilter, setTableFilter] = useState('all'); // 'all' | 'ready' | 'cooking' | 'occupied' | 'free'
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [toast, setToast] = useState('');
  const { unlocked: waiterUnlocked, unlockWithPin, lock } = useStaffSession();
  useTicker(1000);

  useEffect(() => {
    const unsub = subscribeConfig(setConfig);
    return () => unsub();
  }, []);

  const { orders, online, updateStatus, closeTableBill } = useOrders({
    openBillOnly: true,
    onOrderUpdated: (order) => {
      if (order.status === 'lista' && soundEnabled) {
        playReadyChime();
      }
    },
  });

  const preparing = orders.filter((o) => o.status === 'pendiente' || o.status === 'preparando');
  const ready = orders.filter((o) => o.status === 'lista');

  const openTables = useMemo(() => {
    const map = new Map();
    for (const o of orders) {
      const t = Number(o.tableNumber);
      if (!map.has(t)) {
        map.set(t, {
          tableNumber: t,
          orders: [],
          total: 0,
          hasPending: false,
          paymentStatus: null,
          paymentRef: '',
        });
      }
      const entry = map.get(t);
      entry.orders.push(o);
      entry.total += Number(o.total || 0);
      if (o.status !== 'entregada') entry.hasPending = true;
      if (o.paymentStatus) {
        entry.paymentStatus = o.paymentStatus;
        entry.paymentRef = o.paymentRef || o.paymentMethod || '';
      }
    }
    return Array.from(map.values()).sort((a, b) => a.tableNumber - b.tableNumber);
  }, [orders]);

  const allTables = useMemo(() => {
    const byNum = new Map(openTables.map((t) => [t.tableNumber, t]));
    return Array.from({ length: config.tableCount }, (_, i) => {
      const n = i + 1;
      const info = byNum.get(n);
      if (!info) {
        return {
          tableNumber: n,
          state: 'free',
          orders: [],
          readyOrders: [],
          cookingCount: 0,
          total: 0,
          paymentStatus: null,
          paymentRef: '',
        };
      }
      const readyOrders = info.orders.filter((o) => o.status === 'lista');
      const cookingCount = info.orders.filter(
        (o) => o.status === 'pendiente' || o.status === 'preparando'
      ).length;
      let state = 'occupied';
      if (readyOrders.length > 0) state = 'ready';
      else if (cookingCount > 0) state = 'cooking';

      return {
        ...info,
        state,
        readyOrders,
        cookingCount,
      };
    });
  }, [openTables, config.tableCount]);

  const tableCounts = useMemo(() => {
    const counts = { all: allTables.length, ready: 0, cooking: 0, occupied: 0, free: 0 };
    for (const t of allTables) counts[t.state] += 1;
    return counts;
  }, [allTables]);

  const visibleTables = useMemo(() => {
    if (tableFilter === 'all') return allTables;
    return allTables.filter((t) => t.state === tableFilter);
  }, [allTables, tableFilter]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      getAudioContext();
      playReadyChime();
    }
  };

  const handleDeliver = async (id) => {
    try {
      await updateStatus(id, 'entregada');
      setToast('🍽️ Orden entregada a la mesa');
      setTimeout(() => setToast(''), 3000);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCloseBill = async (tableNum, total) => {
    if (!window.confirm(`¿Cobrar ${formatPrice(total)} y liberar la Mesa ${tableNum}?`)) return;
    try {
      await closeTableBill(tableNum);
      setToast(`✅ Mesa ${tableNum} cobrada y liberada`);
      setTimeout(() => setToast(''), 3000);
    } catch (err) {
      console.error(err);
    }
  };

  const handleUnlockWaiter = (e) => {
    e.preventDefault();
    if (unlockWithPin(pinInput)) {
      setPinModalOpen(false);
      setPinInput('');
      setPinError('');
      setToast('🔓 Modo Mesero activado');
      setTimeout(() => setToast(''), 2500);
    } else {
      setPinError('PIN incorrecto');
    }
  };

  return (
    <div className="theme-dark" style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)' }}>
      <Topbar
        icon="📺"
        title="Pantalla de Órdenes"
        online={online}
        clientMode={!waiterUnlocked}
        rightExtra={
          <>
            {waiterUnlocked ? (
              <button
                className="btn btn-secondary"
                style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                onClick={lock}
              >
                🔒 Bloquear Mesero
              </button>
            ) : (
              <button
                className="btn btn-secondary"
                style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                onClick={() => setPinModalOpen(true)}
              >
                🔑 Modo Mesero
              </button>
            )}
            <button
              className={`btn ${soundEnabled ? 'btn-success' : 'btn-secondary'}`}
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
              onClick={toggleSound}
            >
              {soundEnabled ? '🔔 Sonido activo' : '🔕 Activar sonido'}
            </button>
          </>
        }
      />

      <section className="board-header">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 900 }}>Estado de Pedidos por Mesa</h1>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            Clientes: revisa el estado de tu mesa · Meseros: recoge las órdenes listas en barra
          </p>
        </div>
        <div style={{ fontSize: '1.4rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
          {formatClock()}
        </div>
      </section>

      <main className="board-columns">
        <section className="board-column">
          <div className="col-header">
            <h2 className="col-title" style={{ color: '#fbbf24' }}>⏳ En Preparación</h2>
            <span className="col-count">{preparing.length}</span>
          </div>
          <div className="cards-grid">
            {preparing.length === 0 ? (
              <div className="empty-state" style={{ gridColumn: '1 / -1' }}>
                No hay órdenes en preparación en este momento.
              </div>
            ) : (
              preparing.map((order) => (
                <article key={order.id} className="ticket-card">
                  <div className="ticket-head">
                    <div>
                      <div className="ticket-mesa">Mesa {order.tableNumber}</div>
                      <div className="ticket-order-num">Orden #{order.orderNumber}</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                      <span className={`status-pill status-${order.status}`}>
                        {order.status === 'preparando' ? '🔥 Cocinando' : '⏳ En cola'}
                      </span>
                      <span className="timer-badge">{formatElapsed(order.createdAt)}</span>
                    </div>
                  </div>
                  <ul className="ticket-items">
                    {order.items.map((it, idx) => (
                      <li key={idx} className="ticket-item">
                        <span>
                          <strong>{it.quantity}×</strong> {it.emoji} {it.name}
                        </span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))
            )}
          </div>
        </section>

        <section className="board-column">
          <div className="col-header">
            <h2 className="col-title" style={{ color: '#4ade80' }}>✅ ¡Listas para Entregar!</h2>
            <span className="col-count" style={{ background: 'rgba(34,197,94,0.2)', color: '#4ade80' }}>
              {ready.length}
            </span>
          </div>
          <div className="cards-grid">
            {ready.length === 0 ? (
              <div className="empty-state" style={{ gridColumn: '1 / -1' }}>
                Aún no hay órdenes listas para recoger.
              </div>
            ) : (
              ready.map((order) => (
                <article key={order.id} className="ticket-card ready-highlight">
                  <div className="ticket-head">
                    <div>
                      <div className="ticket-mesa" style={{ color: '#4ade80' }}>
                        Mesa {order.tableNumber}
                      </div>
                      <div className="ticket-order-num">
                        Orden #{order.orderNumber} · {order.customerName}
                      </div>
                    </div>
                    <span className="status-pill status-lista">✅ ¡LISTA!</span>
                  </div>
                  <ul className="ticket-items">
                    {order.items.map((it, idx) => (
                      <li key={idx} className="ticket-item">
                        <span>
                          <strong>{it.quantity}×</strong> {it.emoji} {it.name}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {waiterUnlocked && (
                    <div className="ticket-actions">
                      <button className="btn btn-success" onClick={() => handleDeliver(order.id)}>
                        🍽️ Marcar Entregada (Mesero)
                      </button>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </section>
      </main>

      {waiterUnlocked && (
        <section style={{ maxWidth: 1440, margin: '0 auto', padding: '0 20px 36px' }}>
          <div className="board-column" style={{ minHeight: 'auto' }}>
            <div className="col-header" style={{ flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 className="col-title" style={{ color: '#38bdf8' }}>
                  🧑‍💼 Control de Mesas para Mozos ({config.tableCount} mesas)
                </h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Visualiza mesas libres, pedidos en cocina, listos para llevar y cuentas por cobrar
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[
                  { id: 'all', label: `Todas (${tableCounts.all})` },
                  { id: 'ready', label: `✅ Listas (${tableCounts.ready})` },
                  { id: 'cooking', label: `🔥 En cocina (${tableCounts.cooking})` },
                  { id: 'occupied', label: `💳 Por cobrar (${tableCounts.occupied})` },
                  { id: 'free', label: `🟢 Libres (${tableCounts.free})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    className={`btn ${tableFilter === f.id ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ padding: '6px 11px', fontSize: '0.8rem' }}
                    onClick={() => setTableFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleTables.length === 0 ? (
              <div className="empty-state">No hay mesas en este estado.</div>
            ) : (
              <div className="waiter-tables-grid">
                {visibleTables.map((t) => {
                  const badgeMap = {
                    ready: { text: '✅ ¡LISTA PARA SERVIR!', cls: 'status-lista' },
                    cooking: { text: `🔥 En cocina (${t.cookingCount})`, cls: 'status-preparando' },
                    occupied: { text: '🍽️ Comiendo / Por cobrar', cls: 'status-pendiente' },
                    free: { text: '🟢 Mesa Libre', cls: 'status-entregada' },
                  };
                  const badge = badgeMap[t.state];

                  return (
                    <article key={t.tableNumber} className={`ticket-card waiter-card-${t.state}`}>
                      <div className="ticket-head">
                        <div>
                          <div className="ticket-mesa">Mesa {t.tableNumber}</div>
                          <div className="ticket-order-num">
                            {t.orders.length === 0
                              ? 'Disponible para clientes'
                              : `${t.orders.length} ${t.orders.length === 1 ? 'orden' : 'órdenes'}`}
                          </div>
                        </div>
                        <span className={`status-pill ${badge.cls}`}>{badge.text}</span>
                      </div>

                      {t.orders.length > 0 && (
                        <>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Cuenta acumulada:</span>
                            <strong style={{ fontSize: '1.15rem', color: '#4ade80' }}>
                              {formatPrice(t.total)}
                            </strong>
                          </div>

                          {t.paymentStatus && (
                            <div
                              style={{
                                padding: '6px 10px',
                                borderRadius: 8,
                                fontSize: '0.78rem',
                                fontWeight: 800,
                                background:
                                  t.paymentStatus === 'pagado_simulado'
                                    ? 'rgba(34,197,94,0.2)'
                                    : 'rgba(56,189,248,0.2)',
                                color: t.paymentStatus === 'pagado_simulado' ? '#4ade80' : '#38bdf8',
                              }}
                            >
                              {t.paymentStatus === 'pagado_simulado'
                                ? `💳 Pagado (${t.paymentRef})`
                                : `📲 Pago reportado: ${t.paymentRef}`}
                            </div>
                          )}

                          <ul className="ticket-items" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                            {t.orders.map((o) => (
                              <li key={o.id}>
                                • #{o.orderNumber} ({o.status}) — {formatPrice(o.total)}
                              </li>
                            ))}
                          </ul>

                          <div className="ticket-actions">
                            {t.readyOrders.length > 0 && (
                              <button
                                className="btn btn-success"
                                style={{ fontSize: '0.82rem', padding: '8px 10px' }}
                                onClick={() => handleDeliver(t.readyOrders[0].id)}
                              >
                                🍽️ Entregar #{t.readyOrders[0].orderNumber}
                              </button>
                            )}
                            <button
                              className="btn btn-primary"
                              style={{ fontSize: '0.82rem', padding: '8px 10px' }}
                              onClick={() => handleCloseBill(t.tableNumber, t.total)}
                            >
                              ✅ Cobrar y Liberar
                            </button>
                          </div>
                        </>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {pinModalOpen && (
        <div
          className="modal-backdrop open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPinModalOpen(false);
          }}
        >
          <form className="modal-sheet" style={{ maxWidth: 360 }} onSubmit={handleUnlockWaiter}>
            <div className="modal-header">
              <h3 style={{ fontWeight: 900 }}>🔑 Acceso de Mesero</h3>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '6px 12px' }}
                onClick={() => setPinModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                Ingresa el PIN de personal para habilitar el botón de entrega en pantalla.
              </p>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                className="text-input"
                placeholder="PIN"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError('');
                }}
                style={{ textAlign: 'center', fontSize: '1.2rem', letterSpacing: '0.25em' }}
              />
              {pinError && <div style={{ color: '#ef4444', fontSize: '0.85rem', fontWeight: 700 }}>{pinError}</div>}
            </div>
            <div className="modal-footer">
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Activar Modo Mesero
              </button>
            </div>
          </form>
        </div>
      )}

      <Toast message={toast} />
    </div>
  );
}
