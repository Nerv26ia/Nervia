import { API_URL } from './api';

function errorMessageFromResponseBody(data: unknown): string {
  if (!data || typeof data !== 'object') return 'Request failed';
  const detail = (data as { detail?: unknown }).detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    const parts = detail
      .map((e) => (e && typeof e === 'object' && 'msg' in e ? String((e as { msg: string }).msg) : null))
      .filter(Boolean);
    if (parts.length) return parts.join(' ');
  }
  const message = (data as { message?: string }).message;
  if (typeof message === 'string') return message;
  return 'Request failed';
}

export interface RegisterOwnerResponse {
  user: {
    id: string;
    email: string;
    full_name: string;
    role: string;
    tenant_id: string;
    [key: string]: unknown;
  };
  tenant: { id: string; name: string; slug: string; [key: string]: unknown };
  tokens: {
    access_token: string;
    refresh_token: string;
    token_type: string;
  };
}

export const registerOwner = async (payload: {
  email: string;
  full_name: string;
  password: string;
  tenant_name: string;
  tenant_slug: string;
}): Promise<RegisterOwnerResponse> => {
  try {
    const response = await fetch(`${API_URL}/auth/register-owner`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorMessageFromResponseBody(errorData));
    }

    return (await response.json()) as RegisterOwnerResponse;
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'TypeError' && error.message === 'Failed to fetch') {
      throw new Error('Network error. Please check your connection or the server status.');
    }
    throw error;
  }
};

export interface LoginResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  /**
   * Convenience alias so existing code can keep using `response.token`
   * while the backend returns `access_token`.
   */
  token: string;
  user?: {
    id: string;
    email: string;
    name?: string;
    [key: string]: any;
  };
}

export const login = async (email: string, password: string): Promise<LoginResponse> => {
  try {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorMessageFromResponseBody(errorData) || 'Invalid email or password');
    }

    const data = (await response.json()) as {
      access_token: string;
      refresh_token: string;
      token_type: string;
      token?: string;
      user?: {
        id: string;
        email: string;
        name?: string;
        [key: string]: any;
      };
    };

    const token = data.token ?? data.access_token;

    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      token_type: data.token_type,
      token,
      user: data.user,
    };
  } catch (error: any) {
    if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
      throw new Error('Network error. Please check your connection or the server status.');
    }
    throw error;
  }
};

/** Clear auth tokens from storage. Call before setIsAuthenticated(false) for full logout. */
export const logout = (): void => {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('token');
  localStorage.removeItem('user');
};
