import { NavLink } from 'react-router-dom';

export function Topbar({
  icon = '🍽️',
  title = 'La Mesa Digital',
  online,
  showLive = true,
  clientMode = false,
  rightExtra = null,
}) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <NavLink to="/" className="brand">
          <span className="brand-badge">{icon}</span>
          <span>{title}</span>
        </NavLink>

        <nav className="nav-links">
          <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            📱 Menú
          </NavLink>
          <NavLink to="/pantalla" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            📺 Pantalla
          </NavLink>
          {!clientMode && (
            <>
              <NavLink to="/cocina" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                👨‍🍳 Cocina
              </NavLink>
              <NavLink to="/mesas" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                🔗 QR Mesas
              </NavLink>
              <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                ⚙️ Admin
              </NavLink>
              <NavLink to="/dashboard" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                📊 Dashboard
              </NavLink>
            </>
          )}
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {rightExtra}
          {showLive && (
            <div className={`live-pill ${online ? 'online' : ''}`}>
              <span className="live-dot" />
              <span>{online ? 'En vivo' : 'Reconectando...'}</span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
