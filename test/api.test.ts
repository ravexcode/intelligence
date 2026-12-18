import { beforeEach, describe, expect, it } from '@jest/globals';
import { API_URL, getAccessToken, setAccessToken } from '../src/lib/api';

describe('api client', () => {
  beforeEach(() => {
    localStorage.clear();
    setAccessToken(null);
  });

  it('falls back to the local backend when PUBLIC_API_URL is not defined', () => {
    expect(API_URL).toBe('http://localhost:3000/api/v1');
  });

  it('persists and restores the access token', () => {
    setAccessToken('token-123');

    expect(localStorage.getItem('subq_access_token')).toBe('token-123');
    expect(getAccessToken()).toBe('token-123');
  });

  it('clears the access token', () => {
    setAccessToken('token-123');
    setAccessToken(null);

    expect(localStorage.getItem('subq_access_token')).toBeNull();
    expect(getAccessToken()).toBeNull();
  });
});
