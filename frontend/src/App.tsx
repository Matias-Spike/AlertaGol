import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AuthProvider } from './context/AuthContext';
import { LiveProvider } from './context/LiveContext';
import { AdminPage } from './pages/AdminPage';
import { AlertsPage } from './pages/AlertsPage';
import { AuthPage } from './pages/AuthPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { LivePage } from './pages/LivePage';
import { MatchDetailPage } from './pages/MatchDetailPage';
import { ProfilePage } from './pages/ProfilePage';
import { StandingsPage } from './pages/StandingsPage';
import { TeamPage } from './pages/TeamPage';
import { UpcomingPage } from './pages/UpcomingPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <AuthProvider>
      <LiveProvider>
        <BrowserRouter>
          <ScrollToTop />
          <AppShell>
            <Routes>
              <Route path="/" element={<LivePage />} />
              <Route path="/upcoming" element={<UpcomingPage />} />
              <Route path="/favorites" element={<FavoritesPage />} />
              <Route path="/alerts" element={<AlertsPage />} />
              <Route path="/standings" element={<StandingsPage />} />
              <Route path="/team/:id" element={<TeamPage />} />
              <Route path="/match/:id" element={<MatchDetailPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppShell>
        </BrowserRouter>
      </LiveProvider>
    </AuthProvider>
  );
}
