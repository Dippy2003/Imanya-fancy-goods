import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../../types';

vi.mock('../../services/endpoints', () => ({
  authApi: {
    login: vi.fn(),
  },
}));

import { authApi } from '../../services/endpoints';
import { AuthProvider, useAuth } from './AuthContext';

const user: User = {
  id: 'user-id',
  role_id: 1,
  role_name: 'Super Administrator',
  username: 'admin-user',
  email: 'admin@example.test',
  first_name: 'Admin',
  last_name: 'User',
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
};

const AuthControls = () => {
  const auth = useAuth();
  return (
    <>
      <p role="status">{`${auth.user?.username ?? 'guest'}:${auth.token ?? 'no-token'}`}</p>
      <button onClick={() => void auth.login('admin@example.test', 'test-password')}>Sign in</button>
      <button onClick={auth.logout}>Sign out</button>
    </>
  );
};

describe('AuthProvider session compatibility', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(authApi.login).mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('persists the existing bearer-token session format after login', async () => {
    const userEventDriver = userEvent.setup();
    vi.mocked(authApi.login).mockResolvedValue({
      success: true,
      data: { token: 'test-token', user },
    });

    render(
      <AuthProvider>
        <AuthControls />
      </AuthProvider>,
    );

    await userEventDriver.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('admin-user:test-token');
    });
    expect(localStorage.getItem('token')).toBe('test-token');
    expect(JSON.parse(localStorage.getItem('user') ?? 'null')).toEqual(user);
  });

  it('restores a persisted session and clears it on logout', () => {
    localStorage.setItem('token', 'persisted-token');
    localStorage.setItem('user', JSON.stringify(user));

    render(
      <AuthProvider>
        <AuthControls />
      </AuthProvider>,
    );

    expect(screen.getByRole('status').textContent).toBe('admin-user:persisted-token');
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('status').textContent).toBe('guest:no-token');
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });
});
