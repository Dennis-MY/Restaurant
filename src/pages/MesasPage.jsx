import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import { Topbar } from '../components/Topbar';
import { Toast } from '../components/Toast';
import { DEFAULT_CONFIG, subscribeConfig } from '../services/restaurantService';

function TableQrCard({ tableNumber, origin, onCopy }) {
  const url = `${origin}/?mesa=${tableNumber}`;
  const [qrSrc, setQrSrc] = useState('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      width: 220,
      margin: 2,
      color: { dark: '#1c1917', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (active) setQrSrc(dataUrl);
      })
      .catch(console.error);
    return () => {
      active = false;
    };
  }, [url]);

  return (
    <article className="qr-card">
      <h2 style={{ fontSize: '1.1rem', fontWeight: 900 }}>Mesa {tableNumber}</h2>
      {qrSrc ? (
        <img
          src={qrSrc}
          alt={`Código QR Mesa ${tableNumber}`}
          style={{
            width: 170,
            height: 170,
            borderRadius: 10,
            border: '1px solid var(--border)',
            background: '#fff',
          }}
        />
      ) : (
        <div
          style={{
            width: 170,
            height: 170,
            display: 'grid',
            placeItems: 'center',
            color: 'var(--text-muted)',
            fontSize: '0.85rem',
          }}
        >
          Generando QR...
        </div>
      )}
      <code style={{ fontSize: '0.74rem', color: 'var(--text-muted)', wordBreak: 'break-all' }}>
        {url}
      </code>
      <div style={{ display: 'flex', gap: 6, width: '100%', marginTop: 4, flexWrap: 'wrap' }}>
        <Link to={`/?mesa=${tableNumber}`} className="btn btn-primary" style={{ flex: 1, fontSize: '0.82rem', padding: 8 }}>
          Abrir
        </Link>
        <button
          className="btn btn-secondary"
          style={{ flex: 1, fontSize: '0.82rem', padding: 8 }}
          onClick={() => onCopy(url)}
        >
          Copiar
        </button>
        {qrSrc && (
          <a
            href={qrSrc}
            download={`QR-Mesa-${tableNumber}.png`}
            className="btn btn-secondary"
            style={{ width: '100%', fontSize: '0.82rem', padding: 7 }}
          >
            ⬇️ Descargar QR
          </a>
        )}
      </div>
    </article>
  );
}

export function MesasPage() {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [toast, setToast] = useState('');
  const origin = window.location.origin;

  useEffect(() => {
    const unsub = subscribeConfig(setConfig);
    return () => unsub();
  }, []);

  const handleCopy = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      setToast('📋 Enlace copiado al portapapeles');
    } catch {
      setToast(`Copia manualmente: ${url}`);
    }
    setTimeout(() => setToast(''), 2500);
  };

  return (
    <>
      <Topbar icon="🔗" title={`${config.restaurantName} — QR Mesas`} showLive={false} />

      <main className="container">
        <section className="hero-table-bar">
          <div>
            <h1 style={{ fontSize: '1.3rem', fontWeight: 900 }}>
              Códigos QR por mesa ({config.tableCount} mesas)
            </h1>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Escanea o descarga el QR de cada mesa. Al escanearlo desde un celular, se abre la carta asignada automáticamente a esa mesa. Puedes cambiar la cantidad de mesas en{' '}
              <Link to="/admin" style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}>
                ⚙️ Admin
              </Link>.
            </p>
          </div>
        </section>

        <section className="qr-grid">
          {Array.from({ length: config.tableCount }, (_, i) => i + 1).map((n) => (
            <TableQrCard key={n} tableNumber={n} origin={origin} onCopy={handleCopy} />
          ))}
        </section>
      </main>

      <Toast message={toast} />
    </>
  );
}
