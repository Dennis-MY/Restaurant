import { useEffect, useMemo, useState } from 'react';
import { Topbar } from '../components/Topbar';
import { Toast } from '../components/Toast';
import { useManagerSession } from '../components/ManagerGuard';
import { useOrders } from '../hooks/useOrders';
import { saveConfig, subscribeMenu } from '../services/restaurantService';
import { formatPrice } from '../utils/format';

export function DashboardPage() {
  const { config, logout } = useManagerSession();
  const { orders, online } = useOrders();
  const [menu, setMenu] = useState([]);
  const [range, setRange] = useState('all'); // 'today' | '7d' | 'all'
  const [credsOpen, setCredsOpen] = useState(false);
  const [newUser, setNewUser] = useState('');
  const [newPass, setNewPass] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    const unsub = subscribeMenu(setMenu);
    return () => unsub();
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const categoryByDishId = useMemo(() => {
    const map = new Map();
    for (const d of menu) map.set(d.id, d.category || 'Otros');
    return map;
  }, [menu]);

  const filteredOrders = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;

    return orders
      .filter((o) => {
        const ts = new Date(o.createdAt).getTime();
        if (range === 'today') return ts >= startOfToday;
        if (range === '7d') return ts >= sevenDaysAgo;
        return true;
      })
      .slice()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [orders, range]);

  const metrics = useMemo(() => {
    let totalSales = 0;
    let collectedSales = 0;
    let openBillSales = 0;
    let prepTimeSum = 0;
    let prepTimeCount = 0;

    const dishStats = new Map();
    const catStats = new Map();
    const payStats = {
      tarjeta: 0,
      yape: 0,
      efectivo: 0,
      pendiente: 0,
    };

    for (const o of filteredOrders) {
      const amt = Number(o.total || 0);
      totalSales += amt;
      if (o.billClosed) collectedSales += amt;
      else openBillSales += amt;

      if (o.paymentMethod === 'tarjeta') payStats.tarjeta += amt;
      else if (o.paymentMethod === 'yape') payStats.yape += amt;
      else if (o.paymentMethod === 'efectivo') payStats.efectivo += amt;
      else payStats.pendiente += amt;

      if (o.readyAt && o.createdAt) {
        const mins = (new Date(o.readyAt) - new Date(o.createdAt)) / 60000;
        if (mins >= 0 && mins < 180) {
          prepTimeSum += mins;
          prepTimeCount += 1;
        }
      }

      for (const it of o.items || []) {
        const qty = Number(it.quantity || 0);
        const rev = Number(it.price || 0) * qty;
        const prev = dishStats.get(it.id) || {
          id: it.id,
          name: it.name,
          emoji: it.emoji || '🍽️',
          qty: 0,
          revenue: 0,
        };
        prev.qty += qty;
        prev.revenue += rev;
        dishStats.set(it.id, prev);

        const cat = categoryByDishId.get(it.id) || 'Otros';
        const cPrev = catStats.get(cat) || { category: cat, revenue: 0, qty: 0 };
        cPrev.revenue += rev;
        cPrev.qty += qty;
        catStats.set(cat, cPrev);
      }
    }

    const topDishes = Array.from(dishStats.values())
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 6);

    const categories = Array.from(catStats.values()).sort((a, b) => b.revenue - a.revenue);

    return {
      totalSales,
      collectedSales,
      openBillSales,
      orderCount: filteredOrders.length,
      avgTicket: filteredOrders.length > 0 ? totalSales / filteredOrders.length : 0,
      avgPrepMins: prepTimeCount > 0 ? prepTimeSum / prepTimeCount : null,
      topDishes,
      categories,
      payStats,
    };
  }, [filteredOrders, categoryByDishId]);

  const openTablesMap = useMemo(() => {
    const map = new Map();
    for (const o of orders) {
      if (o.billClosed === true) continue;
      const t = Number(o.tableNumber);
      const prev = map.get(t) || { total: 0, count: 0 };
      prev.total += Number(o.total || 0);
      prev.count += 1;
      map.set(t, prev);
    }
    return map;
  }, [orders]);

  const occupiedCount = openTablesMap.size;
  const maxDishQty = metrics.topDishes[0]?.qty || 1;
  const maxCatRev = metrics.categories[0]?.revenue || 1;

  const handleExportCsv = () => {
    const header = ['Orden', 'Mesa', 'Cliente', 'Estado', 'Cuenta', 'Fecha', 'Total (S/)', 'Platillos'];
    const rows = filteredOrders.map((o) => [
      `#${o.orderNumber}`,
      `Mesa ${o.tableNumber}`,
      `"${(o.customerName || '').replace(/"/g, '""')}"`,
      o.status,
      o.billClosed ? 'Cobrada' : 'Abierta',
      new Date(o.createdAt).toLocaleString('es-PE'),
      Number(o.total || 0).toFixed(2),
      `"${(o.items || []).map((i) => `${i.quantity}x ${i.name}`).join('; ').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte-ventas-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('📊 Reporte CSV descargado');
  };

  const openCredsModal = () => {
    setNewUser(config.managerUser || 'gerente@restaurante.pe');
    setNewPass('');
    setCredsOpen(true);
  };

  const handleSaveCreds = async (e) => {
    e.preventDefault();
    if (newUser.trim().length < 3 || newPass.trim().length < 4) {
      showToast('Usuario mín. 3 caracteres y contraseña mín. 4');
      return;
    }
    setSavingCreds(true);
    try {
      await saveConfig({ managerUser: newUser, managerPass: newPass });
      setCredsOpen(false);
      showToast('🔑 Credenciales de Gerente actualizadas');
    } catch (err) {
      showToast(err.message || 'Error guardando credenciales');
    } finally {
      setSavingCreds(false);
    }
  };

  return (
    <div className="theme-dark" style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)' }}>
      <Topbar
        icon="📊"
        title="Dashboard Gerencial"
        online={online}
        rightExtra={
          <>
            <button
              className="btn btn-secondary"
              style={{ padding: '6px 11px', fontSize: '0.8rem' }}
              onClick={openCredsModal}
            >
              🔑 Cuenta Gerente
            </button>
            <button
              className="btn btn-secondary"
              style={{ padding: '6px 11px', fontSize: '0.8rem' }}
              onClick={logout}
            >
              🔒 Salir
            </button>
          </>
        }
      />

      <main className="container" style={{ maxWidth: 1360, paddingBottom: 48 }}>
        {/* Barra superior de filtros */}
        <section className="board-header" style={{ padding: '8px 0 18px' }}>
          <div>
            <h1 style={{ fontSize: '1.55rem', fontWeight: 900 }}>
              Resumen de Ventas — {config.restaurantName}
            </h1>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Panel exclusivo de gerencia en tiempo real
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {[
              { id: 'today', label: 'Hoy' },
              { id: '7d', label: 'Últimos 7 días' },
              { id: 'all', label: 'Todo' },
            ].map((opt) => (
              <button
                key={opt.id}
                className={`btn ${range === opt.id ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '7px 14px', fontSize: '0.84rem' }}
                onClick={() => setRange(opt.id)}
              >
                {opt.label}
              </button>
            ))}
            <button
              className="btn btn-success"
              style={{ padding: '7px 14px', fontSize: '0.84rem' }}
              onClick={handleExportCsv}
            >
              ⬇️ Exportar CSV
            </button>
          </div>
        </section>

        {/* Tarjetas KPI */}
        <section className="kpi-grid">
          <article className="kpi-card">
            <div className="kpi-label">💰 Ventas Totales</div>
            <div className="kpi-value" style={{ color: '#4ade80' }}>
              {formatPrice(metrics.totalSales)}
            </div>
            <div className="kpi-sub">
              Cobrado: {formatPrice(metrics.collectedSales)} · Por cobrar: {formatPrice(metrics.openBillSales)}
            </div>
          </article>

          <article className="kpi-card">
            <div className="kpi-label">🧾 Órdenes</div>
            <div className="kpi-value">{metrics.orderCount}</div>
            <div className="kpi-sub">Ticket promedio: {formatPrice(metrics.avgTicket)}</div>
          </article>

          <article className="kpi-card">
            <div className="kpi-label">🪑 Ocupación Actual</div>
            <div className="kpi-value" style={{ color: '#fbbf24' }}>
              {occupiedCount} / {config.tableCount}
            </div>
            <div className="kpi-sub">
              {Math.round((occupiedCount / Math.max(1, config.tableCount)) * 100)}% mesas con cuenta abierta
            </div>
          </article>

          <article className="kpi-card">
            <div className="kpi-label">⏱️ Tiempo Prom. Cocina</div>
            <div className="kpi-value" style={{ color: '#38bdf8' }}>
              {metrics.avgPrepMins != null ? `${metrics.avgPrepMins.toFixed(1)} min` : '—'}
            </div>
            <div className="kpi-sub">Desde pedido hasta orden lista</div>
          </article>
        </section>

        {/* Gráficos de barras: Top Platillos y Categorías */}
        <section className="dash-two-col">
          <div className="board-column" style={{ minHeight: 'auto' }}>
            <div className="col-header">
              <h2 className="col-title" style={{ fontSize: '1.1rem' }}>🏆 Platillos Más Vendidos</h2>
            </div>
            {metrics.topDishes.length === 0 ? (
              <div className="empty-state">Aún no hay ventas registradas en este período.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {metrics.topDishes.map((d) => (
                  <div key={d.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', marginBottom: 4 }}>
                      <span>
                        {d.emoji} <strong>{d.name}</strong>
                      </span>
                      <span style={{ color: '#4ade80', fontWeight: 700 }}>
                        {d.qty} u. · {formatPrice(d.revenue)}
                      </span>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${Math.round((d.qty / maxDishQty) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="board-column" style={{ minHeight: 'auto' }}>
            <div className="col-header">
              <h2 className="col-title" style={{ fontSize: '1.1rem' }}>📂 Ventas por Categoría</h2>
            </div>
            {metrics.categories.length === 0 ? (
              <div className="empty-state">Sin datos por categoría en este período.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {metrics.categories.map((c) => {
                  const pct =
                    metrics.totalSales > 0 ? Math.round((c.revenue / metrics.totalSales) * 100) : 0;
                  return (
                    <div key={c.category}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', marginBottom: 4 }}>
                        <strong>{c.category}</strong>
                        <span style={{ color: '#38bdf8', fontWeight: 700 }}>
                          {formatPrice(c.revenue)} ({pct}%)
                        </span>
                      </div>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{
                            width: `${Math.round((c.revenue / maxCatRev) * 100)}%`,
                            background: '#38bdf8',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Desglose por método de pago */}
        <section className="kpi-grid" style={{ marginBottom: 20 }}>
          <article className="kpi-card">
            <div className="kpi-label">💳 Tarjeta</div>
            <div className="kpi-value" style={{ fontSize: '1.35rem', color: '#38bdf8' }}>
              {formatPrice(metrics.payStats.tarjeta)}
            </div>
          </article>
          <article className="kpi-card">
            <div className="kpi-label">📱 Yape / Plin</div>
            <div className="kpi-value" style={{ fontSize: '1.35rem', color: '#c084fc' }}>
              {formatPrice(metrics.payStats.yape)}
            </div>
          </article>
          <article className="kpi-card">
            <div className="kpi-label">💵 Efectivo</div>
            <div className="kpi-value" style={{ fontSize: '1.35rem', color: '#4ade80' }}>
              {formatPrice(metrics.payStats.efectivo)}
            </div>
          </article>
          <article className="kpi-card">
            <div className="kpi-label">⏳ Sin método registrado</div>
            <div className="kpi-value" style={{ fontSize: '1.35rem', color: '#94a3b8' }}>
              {formatPrice(metrics.payStats.pendiente)}
            </div>
          </article>
        </section>

        {/* Mapa de Mesas en Vivo */}
        <section className="board-column" style={{ minHeight: 'auto', marginBottom: 20 }}>
          <div className="col-header">
            <h2 className="col-title" style={{ fontSize: '1.1rem' }}>🪑 Estado de Mesas en Vivo</h2>
          </div>
          <div className="table-map-grid">
            {Array.from({ length: config.tableCount }, (_, i) => i + 1).map((n) => {
              const info = openTablesMap.get(n);
              return (
                <div key={n} className={`table-map-tile ${info ? 'occupied' : 'free'}`}>
                  <div style={{ fontWeight: 900, fontSize: '1rem' }}>Mesa {n}</div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    {info ? `Ocupada · ${formatPrice(info.total)}` : 'Libre'}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Tabla de últimas órdenes */}
        <section className="board-column" style={{ minHeight: 'auto' }}>
          <div className="col-header">
            <h2 className="col-title" style={{ fontSize: '1.1rem' }}>
              🧾 Historial de Órdenes ({filteredOrders.length})
            </h2>
          </div>
          {filteredOrders.length === 0 ? (
            <div className="empty-state">No hay órdenes en este período.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Orden</th>
                    <th>Mesa</th>
                    <th>Cliente</th>
                    <th>Detalle</th>
                    <th>Cocina</th>
                    <th>Cuenta</th>
                    <th>Hora</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.slice(0, 30).map((o) => (
                    <tr key={o.id}>
                      <td><strong>#{o.orderNumber}</strong></td>
                      <td>Mesa {o.tableNumber}</td>
                      <td>{o.customerName}</td>
                      <td style={{ maxWidth: 280, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {(o.items || []).map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                      </td>
                      <td>
                        <span className={`status-pill status-${o.status}`}>{o.status}</span>
                      </td>
                      <td>
                        <span
                          className="status-pill"
                          style={{
                            background: o.billClosed ? 'rgba(34,197,94,0.2)' : 'rgba(245,158,11,0.2)',
                            color: o.billClosed ? '#4ade80' : '#fbbf24',
                          }}
                        >
                          {o.billClosed ? 'Cobrada' : 'Abierta'}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {new Date(o.createdAt).toLocaleTimeString('es-PE', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 800 }}>
                        {formatPrice(o.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {credsOpen && (
        <div
          className="modal-backdrop open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCredsOpen(false);
          }}
        >
          <form className="modal-sheet" style={{ maxWidth: 380, background: '#1e293b', color: '#f8fafc' }} onSubmit={handleSaveCreds}>
            <div className="modal-header">
              <h3 style={{ fontWeight: 900 }}>🔑 Credenciales de Gerente</h3>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '6px 12px' }}
                onClick={() => setCredsOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div>
                <label className="form-label" style={{ color: '#cbd5e1' }}>
                  Correo o Usuario
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  className="text-input"
                  style={{ width: '100%', background: '#0f172a', color: '#f8fafc', borderColor: '#334155' }}
                  value={newUser}
                  onChange={(e) => setNewUser(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" style={{ color: '#cbd5e1' }}>
                  Nueva Contraseña (mín. 4)
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  className="text-input"
                  style={{ width: '100%', background: '#0f172a', color: '#f8fafc', borderColor: '#334155' }}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
            </div>
            <div className="modal-footer" style={{ background: '#0f172a' }}>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={savingCreds}>
                {savingCreds ? 'Guardando...' : 'Actualizar Cuenta'}
              </button>
            </div>
          </form>
        </div>
      )}

      <Toast message={toast} />
    </div>
  );
}
