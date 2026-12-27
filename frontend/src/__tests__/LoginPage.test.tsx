import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { LoginPage } from '../pages/auth/LoginPage';

describe('LoginPage', () => {
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('mengirim kredensial ke /api/login dan menyimpan sesi di sessionStorage secara default', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 'success',
          message: 'Login berhasil.',
          data: {
            token: 'demo-jwt-token',
            user: {
              id: 1,
              name: 'Budi Santoso',
              email: 'budi@student.ac.id',
              phone: '081234567890',
              role: 'customer',
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: 'budi@student.ac.id' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Masuk/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/login',
        expect.objectContaining({ method: 'POST' })
      );
      expect(sessionStorage.getItem('printhub_token')).toBe('demo-jwt-token');
      expect(localStorage.getItem('printhub_token')).toBeNull();
    });
  });

  it('menyimpan sesi ke localStorage saat opsi ingat sesi dicentang', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 'success',
          message: 'Login berhasil.',
          data: {
            token: 'remembered-token',
            user: {
              id: 2,
              name: 'Admin PrintHub',
              email: 'admin@printhub.id',
              phone: null,
              role: 'admin',
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: 'admin@printhub.id' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Masuk/i }));

    await waitFor(() => {
      expect(localStorage.getItem('printhub_token')).toBe('remembered-token');
      expect(sessionStorage.getItem('printhub_token')).toBeNull();
    });
  });
});
