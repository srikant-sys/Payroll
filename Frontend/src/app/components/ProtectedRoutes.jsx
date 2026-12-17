import { useEffect } from 'react';
import { Navigate, Routes, Route } from 'react-router-dom';
import { useApp } from '../providers/StoreProvider.jsx';
import { Login } from '../../modules/Start/pages/Start.jsx';
import { rule } from '../../shared/utils/params.js';
import AppLayout from './AppLayout.jsx';

// Login gate + idle sign-out. Every screen renders inside AppLayout at /:key.
export default function ProtectedRoutes() {
  const { db, mutate, notify } = useApp();
  const loggedIn = !!db.session.user;
  const idleMin = rule(db, 'idleMinutes');
  useEffect(() => {
    if (!loggedIn) return undefined;
    let last = Date.now();
    const touch = () => { last = Date.now(); };
    window.addEventListener('pointerdown', touch);
    window.addEventListener('keydown', touch);
    const t = setInterval(() => {
      // Sign out after the Security → idle minutes parameter.
      if (Date.now() - last > idleMin * 60000) {
        mutate((d) => { d.session.user = null; });
        notify(`Signed out after ${idleMin} minutes of inactivity`, 'w');
      }
    }, 30000);
    return () => { clearInterval(t); window.removeEventListener('pointerdown', touch); window.removeEventListener('keydown', touch); };
  }, [loggedIn, mutate, notify, idleMin]);
  if (!loggedIn) return <Login />;
  return (
    <Routes>
      <Route path="/:key" element={<AppLayout />} />
      <Route path="*" element={<Navigate to={db.session.role === 'ess' ? '/s-home' : '/dash'} replace />} />
    </Routes>
  );
}
