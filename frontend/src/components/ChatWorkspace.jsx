import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { apiRequest } from '../api/client';
import AdminPanel from './AdminPanel';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

function createClientMessageId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function ChatWorkspace({ user, token, onLogout }) {
  const [channels, setChannels] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeTarget, setActiveTarget] = useState(null); // { type: 'channel' | 'conversation', item }
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [socketConnected, setSocketConnected] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState('');
  const [showAdmin, setShowAdmin] = useState(false);

  const socketRef = useRef(null);
  const activeTargetRef = useRef(activeTarget);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    activeTargetRef.current = activeTarget;
  }, [activeTarget]);

  useEffect(() => {
    if (messagesEndRef.current && typeof messagesEndRef.current.scrollIntoView === 'function') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  // Load initial channels and direct conversations
  useEffect(() => {
    async function loadSidebar() {
      try {
        const [chRes, convRes] = await Promise.all([
          apiRequest('/api/channels'),
          apiRequest('/api/conversations'),
        ]);
        const loadedChannels = chRes.channels || [];
        setChannels(loadedChannels);
        setConversations(convRes.conversations || []);

        const defaultChannel = loadedChannels.find((c) => c.is_member) || loadedChannels[0];
        if (defaultChannel) {
          setActiveTarget({ type: 'channel', item: defaultChannel });
        }
      } catch (err) {
        setError(err.message || 'Failed to load workspace data');
      }
    }
    loadSidebar();
  }, []);

  // Connect Socket.IO with JWT authentication & reconnection handling
  useEffect(() => {
    const socket = io(SOCKET_URL, {
      auth: { token },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      setError('');
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('connect_error', () => {
      setSocketConnected(false);
    });

    socket.on('presence:update', (payload) => {
      setOnlineUserIds(payload?.onlineUserIds || []);
    });

    socket.on('message:new', (msg) => {
      const current = activeTargetRef.current;
      if (!current) return;

      const matchesChannel = current.type === 'channel' && msg.channel_id === current.item.id;
      const matchesConv = current.type === 'conversation' && msg.conversation_id === current.item.id;

      if (matchesChannel || matchesConv) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token]);

  // Load message history when activeTarget changes
  useEffect(() => {
    if (!activeTarget) return;

    if (activeTarget.type === 'channel' && !activeTarget.item.is_member) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    async function loadHistory() {
      setLoadingMessages(true);
      setError('');
      try {
        const endpoint =
          activeTarget.type === 'channel'
            ? `/api/channels/${activeTarget.item.id}/messages`
            : `/api/conversations/${activeTarget.item.id}/messages`;
        const data = await apiRequest(endpoint);
        if (!cancelled) {
          setMessages(data.messages || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to load messages');
        }
      } finally {
        if (!cancelled) {
          setLoadingMessages(false);
        }
      }
    }
    loadHistory();

    return () => {
      cancelled = true;
    };
  }, [activeTarget]);

  // Search users for direct messaging
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const data = await apiRequest(`/api/conversations/users/search?q=${encodeURIComponent(searchQuery.trim())}`);
        setSearchResults(data.users || []);
      } catch {
        setSearchResults([]);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  async function handleJoinChannel(channel) {
    setError('');
    try {
      await apiRequest(`/api/channels/${channel.id}/join`, { method: 'POST' });
      const updated = { ...channel, is_member: true };
      setChannels((prev) => prev.map((c) => (c.id === channel.id ? updated : c)));
      setActiveTarget({ type: 'channel', item: updated });
      if (socketRef.current) {
        socketRef.current.emit('room:join', { type: 'channel', id: channel.id });
      }
    } catch (err) {
      setError(err.message || 'Failed to join channel');
    }
  }

  async function handleStartDirectMessage(targetUser) {
    setError('');
    try {
      const data = await apiRequest('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({ recipientId: targetUser.id }),
      });
      const conv = data.conversation;
      setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
      setSearchQuery('');
      setSearchResults([]);
      setShowAdmin(false);
      setActiveTarget({ type: 'conversation', item: conv });
      if (socketRef.current) {
        socketRef.current.emit('room:join', { type: 'conversation', id: conv.id });
      }
    } catch (err) {
      setError(err.message || 'Failed to start conversation');
    }
  }

  async function handleSendMessage(e) {
    e.preventDefault();
    const content = messageInput.trim();
    if (!content || !activeTarget) return;

    const clientMessageId = createClientMessageId();
    setMessageInput('');
    setError('');

    const payload =
      activeTarget.type === 'channel'
        ? { channelId: activeTarget.item.id, content, clientMessageId }
        : { conversationId: activeTarget.item.id, content, clientMessageId };

    if (socketRef.current && socketConnected) {
      socketRef.current.emit('message:send', payload, (ack) => {
        if (!ack?.ok) {
          setError(ack?.error || 'Failed to send message');
        }
      });
      return;
    }

    // Fallback to REST API if socket is temporarily disconnected
    try {
      const endpoint =
        activeTarget.type === 'channel'
          ? `/api/channels/${activeTarget.item.id}/messages`
          : `/api/conversations/${activeTarget.item.id}/messages`;
      const res = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify({ content, clientMessageId }),
      });
      if (res.message) {
        setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      }
    } catch (err) {
      setError(err.message || 'Failed to send message');
    }
  }

  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-header">
          <span className="brand">TeamConnect</span>
          <span className="status-badge">
            <span className={`dot ${socketConnected ? 'dot-online' : 'dot-offline'}`} />
            {socketConnected ? 'Online' : 'Reconnecting'}
          </span>
        </div>

        <div className="sidebar-scroll">
          <div className="section-label">Channels</div>
          {channels.map((ch) => (
            <button
              key={ch.id}
              type="button"
              className={`nav-item ${
                !showAdmin && activeTarget?.type === 'channel' && activeTarget.item.id === ch.id ? 'active' : ''
              }`}
              onClick={() => {
                setShowAdmin(false);
                setActiveTarget({ type: 'channel', item: ch });
              }}
            >
              <span># {ch.name}</span>
              {!ch.is_member && <span style={{ fontSize: '0.72rem', opacity: 0.75 }}>Join</span>}
            </button>
          ))}

          <div className="section-label">Direct Messages</div>
          <input
            type="text"
            className="search-box"
            placeholder="Search teammates..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          {searchResults.map((u) => (
            <button
              key={u.id}
              type="button"
              className="nav-item"
              onClick={() => handleStartDirectMessage(u)}
            >
              <span>+ {u.name}</span>
              <span className={`dot ${onlineUserIds.includes(u.id) ? 'dot-online' : 'dot-offline'}`} />
            </button>
          ))}

          {conversations.map((conv) => {
            const isOnline = onlineUserIds.includes(conv.peer_id);
            return (
              <button
                key={conv.id}
                type="button"
                className={`nav-item ${
                  !showAdmin && activeTarget?.type === 'conversation' && activeTarget.item.id === conv.id
                    ? 'active'
                    : ''
                }`}
                onClick={() => {
                  setShowAdmin(false);
                  setActiveTarget({ type: 'conversation', item: conv });
                }}
              >
                <span>{conv.peer_name}</span>
                <span className={`dot ${isOnline ? 'dot-online' : 'dot-offline'}`} title={isOnline ? 'Online' : 'Offline'} />
              </button>
            );
          })}

          {user.role === 'admin' && (
            <>
              <div className="section-label">Administration</div>
              <button
                type="button"
                className={`nav-item ${showAdmin ? 'active' : ''}`}
                onClick={() => setShowAdmin(true)}
              >
                Admin Dashboard
              </button>
            </>
          )}
        </div>

        <div className="sidebar-footer">
          <div className="user-meta">
            <div className="user-name">{user.name}</div>
            <div className="user-role">{user.role}</div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onLogout}>
            Logout
          </button>
        </div>
      </aside>

      {showAdmin ? (
        <AdminPanel currentUser={user} onClose={() => setShowAdmin(false)} />
      ) : (
        <main className="main-panel">
          {!socketConnected && (
            <div className="alert-warning">
              Real-time connection lost. Attempting to reconnect...
            </div>
          )}

          {activeTarget ? (
            <>
              <div className="chat-header">
                <div>
                  <h2>
                    {activeTarget.type === 'channel'
                      ? `# ${activeTarget.item.name}`
                      : activeTarget.item.peer_name}
                  </h2>
                  <p>
                    {activeTarget.type === 'channel'
                      ? activeTarget.item.description
                      : onlineUserIds.includes(activeTarget.item.peer_id)
                      ? 'Online'
                      : 'Offline'}
                  </p>
                </div>
              </div>

              {error && (
                <div className="alert-error" style={{ margin: '0.75rem 1.25rem 0' }} role="alert">
                  {error}
                </div>
              )}

              {activeTarget.type === 'channel' && !activeTarget.item.is_member ? (
                <div className="empty-state">
                  <p style={{ marginBottom: '1rem' }}>
                    You are not a member of <strong>#{activeTarget.item.name}</strong> yet.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleJoinChannel(activeTarget.item)}
                  >
                    Join #{activeTarget.item.name}
                  </button>
                </div>
              ) : (
                <>
                  <div className="messages-area">
                    {loadingMessages ? (
                      <div className="empty-state">Loading messages...</div>
                    ) : messages.length === 0 ? (
                      <div className="empty-state">No messages yet. Start the conversation!</div>
                    ) : (
                      messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`message-item ${msg.sender_id === user.id ? 'own' : ''}`}
                        >
                          <div className="message-meta">
                            <span className="message-sender">{msg.sender_name}</span>
                            <span className="message-time">
                              {new Date(msg.created_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <div className="message-content">{msg.content}</div>
                        </div>
                      ))
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  <form className="chat-input-bar" onSubmit={handleSendMessage}>
                    <input
                      type="text"
                      placeholder={
                        activeTarget.type === 'channel'
                          ? `Message #${activeTarget.item.name}`
                          : `Message ${activeTarget.item.peer_name}`
                      }
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                    />
                    <button type="submit" className="btn btn-primary" disabled={!messageInput.trim()}>
                      Send
                    </button>
                  </form>
                </>
              )}
            </>
          ) : (
            <div className="empty-state">Select a channel or teammate to start chatting.</div>
          )}
        </main>
      )}
    </div>
  );
}
