import { useEffect, useState } from 'react';
import { Topbar } from '../components/Topbar';
import { Toast } from '../components/Toast';
import {
  DEFAULT_CONFIG,
  deleteMenuItem,
  saveConfig,
  saveMenuItem,
  subscribeConfig,
  subscribeMenu,
} from '../services/restaurantService';
import { formatPrice } from '../utils/format';

const EMPTY_FORM = {
  id: null,
  name: '',
  category: 'Platos Fuertes',
  price: '',
  prepTime: '10',
  description: '',
  emoji: '🍽️',
  tag: '',
  imageUrl: '',
  available: true,
};

function compressImageToDataUrl(file, maxWidth = 400, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Archivo de imagen inválido.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function AdminPage() {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [restaurantName, setRestaurantName] = useState(DEFAULT_CONFIG.restaurantName);
  const [tableCount, setTableCount] = useState(String(DEFAULT_CONFIG.tableCount));
  const [staffPin, setStaffPin] = useState(DEFAULT_CONFIG.staffPin);
  const [savingConfig, setSavingConfig] = useState(false);

  const [menu, setMenu] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formOpen, setFormOpen] = useState(false);
  const [savingDish, setSavingDish] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [toast, setToast] = useState({ msg: '', isError: false });

  const showToast = (msg, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => setToast({ msg: '', isError: false }), 3000);
  };

  useEffect(() => {
    const unsubCfg = subscribeConfig((cfg) => {
      setConfig(cfg);
      setRestaurantName(cfg.restaurantName);
      setTableCount(String(cfg.tableCount));
      setStaffPin(cfg.staffPin || '1234');
    });
    const unsubMenu = subscribeMenu(setMenu);
    return () => {
      unsubCfg();
      unsubMenu();
    };
  }, []);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (staffPin.trim().length < 4) {
      showToast('El PIN de personal debe tener al menos 4 caracteres', true);
      return;
    }
    setSavingConfig(true);
    try {
      await saveConfig({ restaurantName, tableCount, staffPin });
      showToast('✅ Configuración guardada');
    } catch (err) {
      showToast(err.message || 'Error guardando configuración', true);
    } finally {
      setSavingConfig(false);
    }
  };

  const openNewDish = () => {
    setForm({ ...EMPTY_FORM, sortOrder: menu.length });
    setFormOpen(true);
  };

  const openEditDish = (dish) => {
    setForm({
      id: dish.id,
      name: dish.name || '',
      category: dish.category || 'Platos Fuertes',
      price: String(dish.price ?? ''),
      prepTime: String(dish.prepTime ?? 10),
      description: dish.description || '',
      emoji: dish.emoji || '🍽️',
      tag: dish.tag || '',
      imageUrl: dish.imageUrl || '',
      available: dish.available !== false,
      sortOrder: dish.sortOrder,
    });
    setFormOpen(true);
  };

  const handleImageFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setForm((prev) => ({ ...prev, imageUrl: dataUrl }));
      showToast('📸 Imagen lista para guardar');
    } catch (err) {
      showToast(err.message || 'Error procesando imagen', true);
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleSaveDish = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast('Escribe el nombre del platillo', true);
      return;
    }
    setSavingDish(true);
    try {
      await saveMenuItem(form);
      setFormOpen(false);
      showToast(form.id ? '✅ Platillo actualizado' : '✅ Platillo agregado al menú');
    } catch (err) {
      showToast(err.message || 'Error guardando platillo', true);
    } finally {
      setSavingDish(false);
    }
  };

  const handleToggleAvailable = async (dish) => {
    try {
      await saveMenuItem({ ...dish, available: dish.available === false });
      showToast(dish.available === false ? '🟢 Marcado como disponible' : '🔴 Marcado como agotado');
    } catch (err) {
      showToast('Error cambiando disponibilidad', true);
    }
  };

  const handleDeleteDish = async (dish) => {
    if (!window.confirm(`¿Eliminar "${dish.name}" del menú?`)) return;
    try {
      await deleteMenuItem(dish.id);
      showToast('🗑️ Platillo eliminado');
    } catch (err) {
      showToast('Error al eliminar platillo', true);
    }
  };

  return (
    <>
      <Topbar icon="⚙️" title={`${config.restaurantName} — Admin`} showLive={false} />

      <main className="container">
        {/* Configuración general y número de mesas */}
        <section className="hero-table-bar" style={{ alignItems: 'flex-end' }}>
          <div style={{ flex: '1 1 260px' }}>
            <h1 style={{ fontSize: '1.3rem', fontWeight: 900 }}>Panel del Gerente</h1>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Administra cuántas mesas tiene el restaurante, los platillos del menú y sus fotos en tiempo real.
            </p>
          </div>
          <form
            onSubmit={handleSaveConfig}
            style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                Nombre del restaurante
              </label>
              <input
                type="text"
                className="text-input"
                value={restaurantName}
                onChange={(e) => setRestaurantName(e.target.value)}
                maxLength={50}
                style={{ width: 200 }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                Cantidad de mesas (1–99)
              </label>
              <input
                type="number"
                min={1}
                max={99}
                className="text-input"
                value={tableCount}
                onChange={(e) => setTableCount(e.target.value)}
                style={{ width: 120 }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                PIN de personal (mín. 4)
              </label>
              <input
                type="text"
                minLength={4}
                maxLength={12}
                className="text-input"
                value={staffPin}
                onChange={(e) => setStaffPin(e.target.value)}
                style={{ width: 120 }}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={savingConfig}>
              {savingConfig ? 'Guardando...' : '💾 Guardar'}
            </button>
          </form>
        </section>

        {/* Encabezado de gestión del menú */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 14,
          }}
        >
          <h2 className="section-title" style={{ marginBottom: 0 }}>
            🍽️ Platillos en la Carta ({menu.length})
          </h2>
          <button className="btn btn-primary" onClick={openNewDish}>
            + Nuevo Platillo
          </button>
        </div>

        {/* Lista de platillos */}
        <section className="menu-grid">
          {menu.map((dish) => {
            const isAvailable = dish.available !== false;
            return (
              <article
                key={dish.id}
                className="dish-card"
                style={{ opacity: isAvailable ? 1 : 0.65 }}
              >
                <div>
                  {dish.imageUrl ? (
                    <img
                      src={dish.imageUrl}
                      alt={dish.name}
                      className="dish-photo"
                    />
                  ) : null}
                  <div className="dish-top">
                    {!dish.imageUrl && (
                      <div className="dish-emoji">{dish.emoji || '🍽️'}</div>
                    )}
                    <div className="dish-meta">
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                        <span className="dish-tag">{dish.category}</span>
                        {!isAvailable && (
                          <span
                            className="dish-tag"
                            style={{ background: '#fee2e2', color: '#b91c1c' }}
                          >
                            Agotado
                          </span>
                        )}
                      </div>
                      <h3 className="dish-name">{dish.name}</h3>
                      <p className="dish-desc">{dish.description}</p>
                    </div>
                  </div>
                </div>

                <div className="dish-footer" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <div className="dish-price">{formatPrice(dish.price)}</div>
                    <div className="dish-time">⏱ ~{dish.prepTime} min</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                      onClick={() => handleToggleAvailable(dish)}
                    >
                      {isAvailable ? '🔴 Agotar' : '🟢 Activar'}
                    </button>
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                      onClick={() => openEditDish(dish)}
                    >
                      ✏️ Editar
                    </button>
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '6px 10px', fontSize: '0.8rem', color: '#b91c1c' }}
                      onClick={() => handleDeleteDish(dish)}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </main>

      {/* Modal Agregar / Editar Platillo */}
      {formOpen && (
        <div
          className="modal-backdrop open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFormOpen(false);
          }}
        >
          <form className="modal-sheet" onSubmit={handleSaveDish}>
            <div className="modal-header">
              <h3 style={{ fontWeight: 900, fontSize: '1.15rem' }}>
                {form.id ? 'Editar Platillo' : 'Nuevo Platillo'}
              </h3>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '6px 12px' }}
                onClick={() => setFormOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              <div>
                <label className="form-label">Nombre del platillo *</label>
                <input
                  type="text"
                  required
                  className="text-input"
                  style={{ width: '100%' }}
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ej. Tacos de Rib Eye"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="form-label">Categoría</label>
                  <select
                    className="select-input"
                    style={{ width: '100%' }}
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  >
                    <option value="Entradas">Entradas</option>
                    <option value="Platos Fuertes">Platos Fuertes</option>
                    <option value="Bebidas">Bebidas</option>
                    <option value="Postres">Postres</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Precio (S/)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.5"
                    className="text-input"
                    style={{ width: '100%' }}
                    value={form.price}
                    onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                    placeholder="180"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div>
                  <label className="form-label">Tiempo (min)</label>
                  <input
                    type="number"
                    min={1}
                    className="text-input"
                    style={{ width: '100%' }}
                    value={form.prepTime}
                    onChange={(e) => setForm((p) => ({ ...p, prepTime: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Etiqueta</label>
                  <input
                    type="text"
                    className="text-input"
                    style={{ width: '100%' }}
                    value={form.tag}
                    onChange={(e) => setForm((p) => ({ ...p, tag: e.target.value }))}
                    placeholder="Popular"
                  />
                </div>
                <div>
                  <label className="form-label">Emoji</label>
                  <input
                    type="text"
                    className="text-input"
                    style={{ width: '100%' }}
                    value={form.emoji}
                    onChange={(e) => setForm((p) => ({ ...p, emoji: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Descripción</label>
                <textarea
                  rows={2}
                  className="text-input"
                  style={{ width: '100%', resize: 'vertical' }}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Ingredientes, porción, acompañamientos..."
                />
              </div>

              <div style={{ border: '1px dashed var(--border)', borderRadius: 12, padding: 12 }}>
                <label className="form-label">Foto del platillo (para que el cliente vea cómo es)</label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
                  <label className="btn btn-secondary" style={{ fontSize: '0.84rem' }}>
                    {uploadingImg ? 'Procesando...' : '📷 Subir foto desde dispositivo'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFile}
                      style={{ display: 'none' }}
                    />
                  </label>
                  {form.imageUrl && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: '0.82rem', color: '#b91c1c' }}
                      onClick={() => setForm((p) => ({ ...p, imageUrl: '' }))}
                    >
                      Quitar foto
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  className="text-input"
                  style={{ width: '100%', fontSize: '0.84rem' }}
                  value={form.imageUrl.startsWith('data:') ? '' : form.imageUrl}
                  onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder="O pega aquí una URL de imagen (https://...)"
                />
                {form.imageUrl && (
                  <img
                    src={form.imageUrl}
                    alt="Vista previa"
                    className="dish-photo"
                    style={{ marginTop: 10, marginBottom: 0 }}
                  />
                )}
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', padding: 12 }}
                disabled={savingDish || uploadingImg}
              >
                {savingDish ? 'Guardando...' : 'Guardar Platillo ✅'}
              </button>
            </div>
          </form>
        </div>
      )}

      <Toast message={toast.msg} isError={toast.isError} />
    </>
  );
}
