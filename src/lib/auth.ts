// Sistem Autentikasi Sesi Admin Aruna Cafe (Terverifikasi Server via HttpOnly Cookie)

export interface AdminSession {
  username: string;
  role: 'owner' | 'admin' | 'kasir';
  shift?: 'Shift Pagi' | 'Shift Malam' | 'Admin Owner';
  name: string;
  loginAt: string;
  expiresAt: number;
}

const STORAGE_KEY_ADMIN_AUTH = 'aruna_admin_auth_session';

export const AdminAuth = {
  isAuthenticated(): boolean {
    return this.getSession() !== null;
  },

  getSession(): AdminSession | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY_ADMIN_AUTH);
      if (!raw) return null;
      const session: AdminSession = JSON.parse(raw);
      if (!session || typeof session.expiresAt !== 'number' || Date.now() > session.expiresAt) {
        localStorage.removeItem(STORAGE_KEY_ADMIN_AUTH);
        return null;
      }
      return session;
    } catch {
      return null;
    }
  },

  async verifyServerSession(): Promise<AdminSession | null> {
    if (typeof window === 'undefined') return null;
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!res.ok) {
        localStorage.removeItem(STORAGE_KEY_ADMIN_AUTH);
        window.dispatchEvent(new Event('aruna_admin_auth_changed'));
        return null;
      }
      const data = await res.json();
      if (data?.authenticated && data?.session) {
        localStorage.setItem(STORAGE_KEY_ADMIN_AUTH, JSON.stringify(data.session));
        return data.session as AdminSession;
      }
    } catch {
      // fallback ke cache lokal sementara jika jaringan terputus
      return this.getSession();
    }
    localStorage.removeItem(STORAGE_KEY_ADMIN_AUTH);
    return null;
  },

  async login(
    usernameInput: string,
    passwordInput: string,
    shiftChoice?: 'Shift Pagi' | 'Shift Malam' | 'Admin Owner'
  ): Promise<{ success: boolean; error?: string; session?: AdminSession }> {
    if (typeof window === 'undefined') {
      return { success: false, error: 'Lingkungan browser tidak tersedia' };
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput,
          password: passwordInput,
          shiftChoice,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.session) {
        return { success: false, error: data?.error || 'Autentikasi gagal' };
      }
      localStorage.setItem(STORAGE_KEY_ADMIN_AUTH, JSON.stringify(data.session));
      window.dispatchEvent(new Event('aruna_admin_auth_changed'));
      return { success: true, session: data.session };
    } catch {
      return { success: false, error: 'Gagal menghubungi server autentikasi' };
    }
  },

  async updateShift(
    newShift: 'Shift Pagi' | 'Shift Malam' | 'Admin Owner',
    ownerPassword?: string
  ): Promise<{ success: boolean; requiresPassword?: boolean; error?: string }> {
    if (typeof window === 'undefined') return { success: false };
    try {
      const res = await fetch('/api/auth/switch-shift', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shift: newShift, password: ownerPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.session) {
        return {
          success: false,
          requiresPassword: res.status === 403,
          error: data?.error || 'Gagal mengganti shift',
        };
      }
      localStorage.setItem(STORAGE_KEY_ADMIN_AUTH, JSON.stringify(data.session));
      window.dispatchEvent(new Event('aruna_admin_auth_changed'));
      return { success: true };
    } catch {
      return { success: false, error: 'Koneksi ke server gagal' };
    }
  },

  async logout(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(STORAGE_KEY_ADMIN_AUTH);
      window.dispatchEvent(new Event('aruna_admin_auth_changed'));
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {
      console.error('Logout error:', e);
    }
  },

  changePassword(_currentPassword: string, _newPassword: string): { success: boolean; error?: string } {
    return {
      success: false,
      error: 'Untuk keamanan, ubah kredensial melalui Environment Variables server (ADMIN_OWNER_PASSWORD / KASIR_PIN).',
    };
  },
};
