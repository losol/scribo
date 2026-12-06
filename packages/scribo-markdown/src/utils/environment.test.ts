import { afterEach, describe, expect, it, vi } from 'vitest';
import { isApplePlatform } from './environment.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('isApplePlatform', () => {
  it('is false without a navigator, as on a server', () => {
    vi.stubGlobal('navigator', undefined);

    expect(isApplePlatform()).toBe(false);
  });

  it.each([
    [{ platform: 'MacIntel', userAgent: '' }, true],
    [{ platform: 'iPhone', userAgent: '' }, true],
    [{ platform: 'iPad', userAgent: '' }, true],
    [{ platform: 'Win32', userAgent: '' }, false],
    [{ platform: 'Linux x86_64', userAgent: '' }, false],
    [{ userAgentData: { platform: 'macOS' }, platform: '', userAgent: '' }, true],
    [{ userAgentData: { platform: 'Windows' }, platform: 'MacIntel', userAgent: '' }, false],
    [{ platform: '', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }, true],
    [{ platform: '', userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' }, false],
  ])('reads the platform from %j', (navigator, expected) => {
    vi.stubGlobal('navigator', navigator);

    expect(isApplePlatform()).toBe(expected);
  });
});
