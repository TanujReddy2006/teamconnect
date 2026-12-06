import { useEffect, useState } from 'react';
import { apiRequest, getToken, setToken } from './api/client';
import AuthForm from './components/AuthForm';
import ChatWorkspace from './components/ChatWorkspace';

export default function App() {
  const [user, setUser] = useState(null);
  const [token, setAuthToken] = useState(() => getToken());
  const [checkingAuth, setCheckingAuth] = useState(Boolean(getToken()));

  useEffect(() => {
    if (!token) {
      setCheckingAuth(false);
      return;
    }

    apiRequest('/api/auth/me')
      .then((data) => {
        setUser(data.user);
      })
      .catch(() => {
        setToken(null);
        setAuthToken(null);
        setUser(null);
      })
      .finally(() => {
        setCheckingAuth(false);
      });
  }, [token]);

  function handleAuthSuccess(loggedInUser, newToken) {
    setUser(loggedInUser);
    setAuthToken(newToken);
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout
    }
    setToken(null);
    setAuthToken(null);
    setUser(null);
  }

  if (checkingAuth) {
    return (
      <div className="auth-container">
        <p>Loading TeamConnect...</p>
      </div>
    );
  }

  if (!user || !token) {
    return <AuthForm onAuthSuccess={handleAuthSuccess} />;
  }

  return <ChatWorkspace user={user} token={token} onLogout={handleLogout} />;
}
