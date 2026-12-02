import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DEFAULT_CONFIG, subscribeConfig } from '../services/restaurantService';

const STAFF_AUTH_KEY = 'restaurante_staff_unlocked';

export function useStaffSession() {
  const [unlocked, setUnlocked] = useState(
    () => sessionStorage.getItem(STAFF_AUTH_KEY) === 'true'
  );
  const [config, setConfig] = useState(DEFAULT_CONFIG);

  useEffect(() => {
    const unsub = subscribeConfig(setConfig);
    return () => unsub();
  }, []);

  const unlockWithPin = (pin) => {
    if (String(pin).trim() === String(config.staffPin || '1234')) {
      sessionStorage.setItem(STAFF_AUTH_KEY, 'true');
      setUnlocked(true);
      return true;
    }
    return false;
  };

  const lock = () => {
    sessionStorage.removeItem(STAFF_AUTH_KEY);
    setUnlocked(false);
  };

  return { unlocked, unlockWithPin, lock, expectedPin: config.staffPin };
}

export function StaffGuard({ title = 'Área Restringida del Personal', children }) {
  const { unlocked, unlockWithPin } = useStaffSession();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  if (unlocked) {
    return children;
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!unlockWithPin(pin)) {
      setError('PIN incorrecto. Solo personal autorizado.');
      setPin('');
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
        background: 'var(--bg)',
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: 380,
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 18,
          padding: 24,
          boxShadow: 'var(--shadow)',
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: '2.4rem', marginBottom: 8 }}>🔐</div>
        <h1 style={{ fontSize: '1.25rem', fontWeight: 900, marginBottom: 6 }}>{title}</h1>
        <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: 16 }}>
          Ingresa el PIN de personal para acceder (por defecto: <code>1234</code>, cámbialo en Admin).
        </p>

        <input
          type="password"
          inputMode="numeric"
          autoFocus
          className="text-input"
          placeholder="PIN de acceso"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setError('');
          }}
          style={{ width: '100%', textAlign: 'center', fontSize: '1.2rem', letterSpacing: '0.25em', marginBottom: 10 }}
        />

        {error && (
          <div style={{ color: '#b91c1c', fontSize: '0.85rem', fontWeight: 700, marginBottom: 10 }}>
            {error}
          </div>
        )}

        <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: 11 }}>
          Desbloquear Acceso
        </button>

        <div style={{ marginTop: 14 }}>
          <Link to="/" style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textDecoration: 'underline' }}>
            ← Volver al Menú de Clientes
          </Link>
        </div>
      </form>
    </div>
  );
}
