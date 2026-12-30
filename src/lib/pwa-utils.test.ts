import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  detectManualInstallPlatform,
  isRelatedAppInstalled,
  MANIFEST_URL,
  parseQueryFlags,
  resolveInstallButtonStatus,
  shouldShowSplashIntro,
  shouldShowWelcomeOnboarding,
  stripQueryParams,
} from './pwa-utils';

describe('pwa-utils', () => {
  describe('parseQueryFlags & stripQueryParams', () => {
    it('parses splash, welcome, and autostart flags', () => {
      assert.deepEqual(parseQueryFlags('?splash=1&welcome=1'), {
        splash: true,
        welcome: true,
        autostart: false,
      });
      assert.deepEqual(parseQueryFlags('?autostart=1'), {
        splash: false,
        welcome: false,
        autostart: true,
      });
      assert.deepEqual(parseQueryFlags(''), {
        splash: false,
        welcome: false,
        autostart: false,
      });
    });

    it('strips only requested query params while preserving others', () => {
      assert.equal(stripQueryParams('?splash=1&foo=bar&welcome=1', ['splash', 'welcome']), '?foo=bar');
      assert.equal(stripQueryParams('?splash=1', ['splash']), '');
      assert.equal(stripQueryParams('?foo=bar', ['splash']), '?foo=bar');
    });
  });

  describe('shouldShowSplashIntro', () => {
    it('shows automatically in standalone mode once per session', () => {
      assert.equal(
        shouldShowSplashIntro({ standalone: true, isReload: false, alreadyShownInSession: false, search: '' }),
        true
      );
      assert.equal(
        shouldShowSplashIntro({ standalone: true, isReload: false, alreadyShownInSession: true, search: '' }),
        false
      );
    });

    it('does not show on normal web browsing unless ?splash=1 is provided', () => {
      assert.equal(
        shouldShowSplashIntro({ standalone: false, isReload: false, alreadyShownInSession: false, search: '' }),
        false
      );
      assert.equal(
        shouldShowSplashIntro({
          standalone: false,
          isReload: false,
          alreadyShownInSession: true,
          search: '?splash=1',
        }),
        true
      );
    });

    it('never shows on reload or with ?autostart=1', () => {
      assert.equal(
        shouldShowSplashIntro({ standalone: true, isReload: true, alreadyShownInSession: false, search: '?splash=1' }),
        false
      );
      assert.equal(
        shouldShowSplashIntro({ standalone: true, isReload: false, alreadyShownInSession: false, search: '?autostart=1' }),
        false
      );
    });
  });

  describe('shouldShowWelcomeOnboarding', () => {
    it('shows automatically only in standalone when unseen and logged out', () => {
      assert.equal(
        shouldShowWelcomeOnboarding({ standalone: true, hasSeenWelcome: false, isLoggedIn: false, search: '' }),
        true
      );
      assert.equal(
        shouldShowWelcomeOnboarding({ standalone: true, hasSeenWelcome: true, isLoggedIn: false, search: '' }),
        false
      );
      assert.equal(
        shouldShowWelcomeOnboarding({ standalone: true, hasSeenWelcome: false, isLoggedIn: true, search: '' }),
        false
      );
      assert.equal(
        shouldShowWelcomeOnboarding({ standalone: false, hasSeenWelcome: false, isLoggedIn: false, search: '' }),
        false
      );
    });

    it('supports ?welcome=1 preview and ?autostart=1 bypass', () => {
      assert.equal(
        shouldShowWelcomeOnboarding({
          standalone: false,
          hasSeenWelcome: true,
          isLoggedIn: true,
          search: '?welcome=1',
        }),
        true
      );
      assert.equal(
        shouldShowWelcomeOnboarding({
          standalone: true,
          hasSeenWelcome: false,
          isLoggedIn: false,
          search: '?autostart=1&welcome=1',
        }),
        false
      );
    });
  });

  describe('resolveInstallButtonStatus', () => {
    it('returns hidden in standalone regardless of other flags', () => {
      assert.equal(resolveInstallButtonStatus({ standalone: true, installed: false, hasDeferredPrompt: true }), 'hidden');
      assert.equal(resolveInstallButtonStatus({ standalone: true, installed: true, hasDeferredPrompt: false }), 'hidden');
    });

    it('resolves installed, prompt, and guide accurately in web mode', () => {
      assert.equal(resolveInstallButtonStatus({ standalone: false, installed: true, hasDeferredPrompt: true }), 'installed');
      assert.equal(resolveInstallButtonStatus({ standalone: false, installed: false, hasDeferredPrompt: true }), 'prompt');
      assert.equal(resolveInstallButtonStatus({ standalone: false, installed: false, hasDeferredPrompt: false }), 'guide');
    });
  });

  describe('isRelatedAppInstalled', () => {
    it('matches manifest URL or root webapp id', () => {
      assert.equal(isRelatedAppInstalled([]), false);
      assert.equal(isRelatedAppInstalled([{ platform: 'webapp', url: MANIFEST_URL }]), true);
      assert.equal(
        isRelatedAppInstalled([{ platform: 'webapp', url: 'https://ilham-gpt.vercel.app/manifest.webmanifest/' }]),
        true
      );
      assert.equal(isRelatedAppInstalled([{ platform: 'webapp', id: '/' }]), true);
      assert.equal(isRelatedAppInstalled([{ platform: 'webapp', url: 'https://other.example/manifest.json' }]), false);
    });
  });

  describe('detectManualInstallPlatform', () => {
    it('identifies inapp, ios, chromium, and other browsers', () => {
      assert.equal(detectManualInstallPlatform('Mozilla/5.0 Instagram 300.0'), 'inapp');
      assert.equal(
        detectManualInstallPlatform(
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'
        ),
        'ios'
      );
      assert.equal(
        detectManualInstallPlatform('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/128.0.0.0 Mobile Safari/537.36'),
        'chromium'
      );
      assert.equal(detectManualInstallPlatform('Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0'), 'other');
    });
  });
});
