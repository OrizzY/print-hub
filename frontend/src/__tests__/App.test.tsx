import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { AuthProvider } from '../context/AuthContext';

describe('App', () => {
  it('menampilkan halaman beranda dan navigasi PrintHub', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByText(/Marketplace Percetakan Online Multi-Merchant/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Jelajahi Percetakan/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /PrintHub/i })).toBeInTheDocument();
  });
});
