import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AuthForm from './components/AuthForm';
import ChatWorkspace from './components/ChatWorkspace';

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => ({
    on: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn(),
  })),
}));

describe('TeamConnect Frontend Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('renders the login form by default', () => {
    render(<AuthForm onAuthSuccess={vi.fn()} />);
    expect(screen.getByText('TeamConnect')).toBeInTheDocument();
    expect(screen.getByLabelText('Email Address')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeInTheDocument();
  });

  it('validates registration form inputs before submitting', async () => {
    render(<AuthForm onAuthSuccess={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));

    fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Name must be at least 2 characters'
    );
  });

  it('renders chat interface with channels and message history', async () => {
    globalThis.fetch = vi.fn((url) => {
      if (url.includes('/api/channels/1/messages')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            messages: [
              {
                id: 10,
                sender_id: 2,
                sender_name: 'Alice',
                content: 'Welcome to General!',
                created_at: '2026-01-01T10:00:00.000Z',
              },
            ],
          }),
        });
      }
      if (url.includes('/api/channels')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            channels: [
              { id: 1, name: 'General', description: 'General chat', is_member: true },
              { id: 2, name: 'Development', description: 'Dev chat', is_member: false },
            ],
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ conversations: [] }),
      });
    });

    render(
      <ChatWorkspace
        user={{ id: 1, name: 'Bob', role: 'user' }}
        token="fake-jwt"
        onLogout={vi.fn()}
      />
    );

    expect(await screen.findByRole('heading', { name: '# General' })).toBeInTheDocument();
    expect(await screen.findByText('Welcome to General!')).toBeInTheDocument();
  });

  it('displays API error state when login fails', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: 'Invalid email or password' }),
    });

    render(<AuthForm onAuthSuccess={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'wrongpass' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
    });
  });
});
