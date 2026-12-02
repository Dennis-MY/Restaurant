import { useState } from 'react';
import { Topbar } from '../components/Topbar';
import { Toast } from '../components/Toast';
import { useOrders } from '../hooks/useOrders';
import { useTicker } from '../hooks/useTicker';
import {
  elapsedMinutes,
  formatClock,
  formatElapsed,
  getAudioContext,
  playNewOrderChime,
} from '../utils/format';

function timerClass(isoDate) {
  const mins = elapsedMinutes(isoDate);
  if (mins >= 15) return 'danger';
  if (mins >= 10) return 'warn';
  return '';
}

export function CocinaPage() {
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [toast, setToast] = useState('');
  useTicker(1000);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const { orders, online, updateStatus, clearDelivered, seedDemoOrders } = useOrders({
    onOrderCreated: (order) => {
      if (soundEnabled) playNewOrderChime();
      showToast(`📥 Nuevo pedido #${order.orderNumber} — Mesa ${order.tableNumber}`);
    },
  });

  const pending = orders.filter((o) => o.status === 'pendiente');
  const cooking = orders.filter((o) => o.status === 'preparando');
  const completed = orders
    .filter((o) => o.status === 'lista' || o.status === 'entregada')
    .slice()
    .reverse();

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      getAudioContext();
      playNewOrderChime();
    }
  };

  const handleStatus = async (order, nextStatus) => {
    try {
      await updateStatus(order.id, nextStatus);
      if (nextStatus === 'lista') {
        showToast(`✅ Orden #${order.orderNumber} (Mesa ${order.tableNumber}) marcada como LISTA`);
      } else if (nextStatus === 'preparando') {
        showToast(`🔥 Orden #${order.orderNumber} en preparación`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleClear = async () => {
    await clearDelivered();
    showToast('🧹 Órdenes entregadas limpiadas');
  };

  const handleSeedDemo = async () => {
    await seedDemoOrders();
    showToast('✨ Órdenes de ejemplo cargadas');
  };

  const renderTicket = (order, isCooking) => {
    const mins = elapsedMinutes(order.createdAt);
    return (
      <article key={order.id} className={`ticket-card ${mins >= 15 ? 'late-alert' : ''}`}>
        <div className="ticket-head">
          <div>
            <div className="ticket-mesa">Mesa {order.tableNumber}</div>
            <div className="ticket-order-num">
              Orden #{order.orderNumber} · {order.customerName}
            </div>
          </div>
          <span className={`timer-badge ${timerClass(order.createdAt)}`}>
            {formatElapsed(order.createdAt)}
          </span>
        </div>

        <ul className="ticket-items">
          {order.items.map((it, idx) => (
            <li key={idx} className="ticket-item">
              <span>
                <strong>{it.quantity}×</strong> {it.emoji} {it.name}
              </span>
              {it.notes && <span className="ticket-item-note">📝 {it.notes}</span>}
            </li>
          ))}
        </ul>

        <div className="ticket-actions">
          {!isCooking && (
            <button className="btn btn-warning" onClick={() => handleStatus(order, 'preparando')}>
              🔥 Iniciar
            </button>
          )}
          <button className="btn btn-success" onClick={() => handleStatus(order, 'lista')}>
            {isCooking ? '✅ Pasar a Lista' : '✅ Lista'}
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="theme-dark" style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)' }}>
      <Topbar
        icon="👨‍🍳"
        title="Vista de Cocina (KDS)"
        online={online}
        rightExtra={
          <>
            <button
              className="btn btn-secondary"
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
              onClick={() => setHistoryOpen(true)}
            >
              📜 Listas / Historial
            </button>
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
          <h1 style={{ fontSize: '1.5rem', fontWeight: 900 }}>Comandas en Cocina</h1>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            Revisa las notas de cada platillo y pasa la orden a <strong>Lista</strong> cuando esté terminada.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {orders.length === 0 && (
            <button className="btn btn-secondary" onClick={handleSeedDemo} style={{ fontSize: '0.84rem' }}>
              ✨ Cargar órdenes de ejemplo
            </button>
          )}
          <div style={{ fontSize: '1.4rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
            {formatClock()}
          </div>
        </div>
      </section>

      <main className="board-columns">
        <section className="board-column">
          <div className="col-header">
            <h2 className="col-title" style={{ color: '#fbbf24' }}>📥 Pendientes</h2>
            <span className="col-count">{pending.length}</span>
          </div>
          <div className="cards-grid">
            {pending.length === 0 ? (
              <div className="empty-state" style={{ gridColumn: '1 / -1' }}>
                Sin órdenes pendientes. ¡Buen trabajo!
              </div>
            ) : (
              pending.map((o) => renderTicket(o, false))
            )}
          </div>
        </section>

        <section className="board-column">
          <div className="col-header">
            <h2 className="col-title" style={{ color: '#fb923c' }}>🔥 En Preparación</h2>
            <span className="col-count" style={{ background: 'rgba(234,88,12,0.2)', color: '#fb923c' }}>
              {cooking.length}
            </span>
          </div>
          <div className="cards-grid">
            {cooking.length === 0 ? (
              <div className="empty-state" style={{ gridColumn: '1 / -1' }}>
                Nada en preparación ahora mismo.
              </div>
            ) : (
              cooking.map((o) => renderTicket(o, true))
            )}
          </div>
        </section>
      </main>

      {historyOpen && (
        <div
          className="modal-backdrop open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryOpen(false);
          }}
        >
          <div className="modal-sheet" style={{ background: '#1e293b', color: '#f8fafc' }}>
            <div className="modal-header">
              <h3 style={{ fontWeight: 900 }}>Órdenes Listas y Entregadas</h3>
              <button className="btn btn-secondary" style={{ padding: '6px 12px' }} onClick={() => setHistoryOpen(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              {completed.length === 0 ? (
                <div className="empty-state">No hay órdenes listas o entregadas aún.</div>
              ) : (
                completed.map((o) => (
                  <div key={o.id} className="cart-item-row" style={{ borderColor: '#334155', background: '#273449' }}>
                    <div className="cart-item-top">
                      <div>
                        <strong>
                          Mesa {o.tableNumber} · Orden #{o.orderNumber}
                        </strong>
                        <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                          {o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                        </div>
                      </div>
                      <span className={`status-pill status-${o.status}`}>
                        {o.status === 'lista' ? 'Lista' : 'Entregada'}
                      </span>
                    </div>
                    {o.status === 'lista' && (
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: '0.82rem', padding: '6px 10px' }}
                        onClick={() => handleStatus(o, 'preparando')}
                      >
                        ↩ Regresar a cocina
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
            <div className="modal-footer" style={{ background: '#0f172a' }}>
              <button className="btn btn-secondary" style={{ width: '100%' }} onClick={handleClear}>
                🧹 Limpiar órdenes ya entregadas
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast message={toast} />
    </div>
  );
}
