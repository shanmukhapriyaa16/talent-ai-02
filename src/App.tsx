import { useState } from 'react';
import { HomePage } from './pages/HomePage.tsx';
import { CandidateAuthPage } from './pages/CandidateAuthPage.tsx';
import { HrAuthPage } from './pages/HrAuthPage.tsx';
import { CandidateDashboard } from './pages/CandidateDashboard.tsx';
import { HrDashboard } from './pages/HrDashboard.tsx';
import type { AppRoute, AuthUser } from './types.ts';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home');
  // Store auth token strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  const handleNavigate = (nextRoute: AppRoute) => {
    if (nextRoute === 'candidate-dashboard') {
      if (!token || user?.role !== 'candidate') {
        setRoute('candidate-login');
        return;
      }
    }
    if (nextRoute === 'hr-dashboard') {
      if (!token || user?.role !== 'hr_admin') {
        setRoute('hr-login');
        return;
      }
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthSuccess = (nextToken: string, nextUser: AuthUser) => {
    setToken(nextToken);
    setUser(nextUser);
    if (nextUser.role === 'candidate') {
      setRoute('candidate-dashboard');
    } else {
      setRoute('hr-dashboard');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    const previousRole = user?.role;
    const activeToken = token;
    if (activeToken) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${activeToken}` },
      }).catch(() => {});
    }
    setToken(null);
    setUser(null);
    setRoute(previousRole === 'hr_admin' ? 'hr-login' : 'candidate-login');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (route === 'candidate-login') {
    return (
      <CandidateAuthPage
        onNavigate={handleNavigate}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  if (route === 'hr-login') {
    return (
      <HrAuthPage
        onNavigate={handleNavigate}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  if (route === 'candidate-dashboard' && token && user?.role === 'candidate') {
    return (
      <CandidateDashboard
        user={user}
        token={token}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      />
    );
  }

  if (route === 'hr-dashboard' && token && user?.role === 'hr_admin') {
    return (
      <HrDashboard
        user={user}
        token={token}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      />
    );
  }

  return <HomePage onNavigate={handleNavigate} currentUser={user} />;
}
