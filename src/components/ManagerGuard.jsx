import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DEFAULT_CONFIG, subscribeConfig } from '../services/restaurantService';

const MANAGER_AUTH_KEY = 'restaurante_manager_unlocked';

export function useManagerSession() {
  const [unlocked, setUnlocked] = useState(
    () => sessionStorage.getItem(MANAGER_AUTH_KEY) === 'true'
  );
  const [config, setConfig] = useState(DEFAULT_CONFIG);

  useEffect(() => {
    const unsub = subscribeConfig(setConfig);
    return () => unsub();
  }, []);

  const login = (user, pass) => {
    const expectedUser = (config.managerUser || DEFAULT_CONFIG.managerUser).toLowerCase();
    const expectedPass = config.managerPass || DEFAULT_CONFIG.managerPass;
    if (String(user).trim().toLowerCase() === expectedUser && String(pass) === expectedPass) {
      sessionStorage.setItem(MANAGER_AUTH_KEY, 'true');
      setUnlocked(true);
      return true;
    }
    return false;
  };

  const logout = () => {
    sessionStorage.removeItem(MANAGER_AUTH_KEY);
    setUnlocked(false);
  };

  return { unlocked, login, logout, config };
}

export function ManagerGuard({ children }) {
  const { unlocked, login } = useManagerSession();
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');

  if (unlocked) {
    return children;
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!login(user, pass)) {
      setError('Usuario o contraseña incorrectos. Acceso exclusivo de Gerencia.');
      setPass('');
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
        background: '#0f172a',
        color: '#f8fafc',
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: 400,
          background: '#1e293b',
          border: '1px solid #334155',
          borderRadius: 18,
          padding: 26,
          boxShadow: '0 20px 48px rgba(0,0,0,0.4)',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <div style={{ fontSize: '2.5rem', marginBottom: 6 }}>👔</div>
          <h1 style={{ fontSize: '1.3rem', fontWeight: 900, marginBottom: 6 }}>
            Portal Exclusivo de Gerencia
          </h1>
          <p style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
            Inicia sesión con tu cuenta de gerente para ver ventas, ingresos y métricas.
            <br />
            <span style={{ fontSize: '0.78rem' }}>
              (Por defecto: <code>gerente@restaurante.pe</code> / <code>admin123</code>)
            </span>
          </p>
        </div>

        <div style={{ marginBottom: 12 }}>
          <label className="form-label" style={{ color: '#cbd5e1' }}>
            Correo o Usuario de Gerente
          </label>
          <input
            type="text"
            autoFocus
            required
            className="text-input"
            style={{ width: '100%', background: '#0f172a', color: '#f8fafc', borderColor: '#334155' }}
            placeholder="gerente@restaurante.pe"
            value={user}
            onChange={(e) => {
              setUser(e.target.value);
              setError('');
            }}
          />
        </div>

        <div style={{ marginBottom: 14 }}>
          <label className="form-label" style={{ color: '#cbd5e1' }}>
            Contraseña
          </label>
          <input
            type="password"
            required
            className="text-input"
            style={{ width: '100%', background: '#0f172a', color: '#f8fafc', borderColor: '#334155' }}
            placeholder="••••••••"
            value={pass}
            onChange={(e) => {
              setPass(e.target.value);
              setError('');
            }}
          />
        </div>

        {error && (
          <div style={{ color: '#f87171', fontSize: '0.85rem', fontWeight: 700, marginBottom: 12 }}>
            {error}
          </div>
        )}

        <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: 12 }}>
          Iniciar Sesión en Dashboard
        </button>

        <div style={{ marginTop: 16, textAlign: 'center' }}>
          <Link to="/" style={{ fontSize: '0.85rem', color: '#94a3b8', textDecoration: 'underline' }}>
            ← Volver al Menú
          </Link>
        </div>
      </form>
    </div>
  );
}
