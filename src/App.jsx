import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MenuPage } from './pages/MenuPage';
import { PantallaPage } from './pages/PantallaPage';
import { CocinaPage } from './pages/CocinaPage';
import { MesasPage } from './pages/MesasPage';
import { AdminPage } from './pages/AdminPage';
import { DashboardPage } from './pages/DashboardPage';
import { StaffGuard } from './components/StaffGuard';
import { ManagerGuard } from './components/ManagerGuard';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MenuPage />} />
        <Route path="/pantalla" element={<PantallaPage />} />
        <Route
          path="/cocina"
          element={
            <StaffGuard title="Acceso a Cocina (KDS)">
              <CocinaPage />
            </StaffGuard>
          }
        />
        <Route
          path="/mesas"
          element={
            <StaffGuard title="Acceso a Enlaces de Mesas">
              <MesasPage />
            </StaffGuard>
          }
        />
        <Route
          path="/admin"
          element={
            <StaffGuard title="Acceso de Gerente / Admin">
              <AdminPage />
            </StaffGuard>
          }
        />
        <Route
          path="/dashboard"
          element={
            <ManagerGuard>
              <DashboardPage />
            </ManagerGuard>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
