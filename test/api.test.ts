import { beforeEach, describe, expect, it } from '@jest/globals';
import { API_URL, api, getAccessToken, resolveApiUrl, setAccessToken } from '../src/lib/api';

describe('api client', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    setAccessToken(null);
  });

  it('falls back to the local backend when no endpoint was injected', () => {
    expect(API_URL).toBe('http://localhost:3000/api/v1');
  });

  it('reads the endpoint injected by the layout', () => {
    const meta = document.createElement('meta');
    meta.name = 'api-url';
    meta.content = 'https://api.example.com/api/v1';
    document.head.appendChild(meta);

    try {
      expect(resolveApiUrl()).toBe('https://api.example.com/api/v1');
    } finally {
      meta.remove();
    }
  });

  it('persists and restores the access token', () => {
    setAccessToken('token-123');

    expect(localStorage.getItem('subq_access_token')).toBe('token-123');
    expect(getAccessToken()).toBe('token-123');
  });

  it('keeps the token in the session when not remembered', () => {
    setAccessToken('token-456', false);

    expect(localStorage.getItem('subq_access_token')).toBeNull();
    expect(sessionStorage.getItem('subq_access_token')).toBe('token-456');
    expect(getAccessToken()).toBe('token-456');
  });

  it('clears the access token', () => {
    setAccessToken('token-123');
    setAccessToken(null);

    expect(localStorage.getItem('subq_access_token')).toBeNull();
    expect(sessionStorage.getItem('subq_access_token')).toBeNull();
    expect(getAccessToken()).toBeNull();
  });

  it('points GitHub sign-in at the backend', () => {
    expect(api.githubAuthUrl()).toBe(`${API_URL}/auth/oauth/github`);
  });
});
