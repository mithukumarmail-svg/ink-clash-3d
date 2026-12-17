// Native Android AdMob wrapper (safe no-op in regular web browsers)
// Replace these Google Test Ad Unit IDs with your real AdMob IDs before Play Store release!
const AD_IDS = {
  banner: 'ca-app-pub-3940256099942544/6300978111',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
};

class AdManager {
  constructor() {
    this.plugin = null;
    this.ready = false;
    this.interstitialReady = false;
    this.bannerVisible = false;
  }

  isNative() {
    return Boolean(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.AdMob);
  }

  async init() {
    if (!this.isNative() || this.ready) return;
    this.plugin = window.Capacitor.Plugins.AdMob;
    try {
      await this.plugin.initialize({
        initializeForTesting: true,
      });
      this.ready = true;
      await this.preloadInterstitial();
    } catch (err) {
      console.warn('AdMob init failed:', err);
    }
  }

  async showMenuBanner() {
    if (!this.ready || this.bannerVisible) return;
    try {
      await this.plugin.showBanner({
        adId: AD_IDS.banner,
        adSize: 'BANNER',
        position: 'BOTTOM_CENTER',
        margin: 0,
        isTesting: true,
      });
      this.bannerVisible = true;
    } catch {}
  }

  async hideMenuBanner() {
    if (!this.ready || !this.bannerVisible) return;
    try {
      await this.plugin.removeBanner();
      this.bannerVisible = false;
    } catch {}
  }

  async preloadInterstitial() {
    if (!this.ready) return;
    try {
      await this.plugin.prepareInterstitial({
        adId: AD_IDS.interstitial,
        isTesting: true,
      });
      this.interstitialReady = true;
    } catch {
      this.interstitialReady = false;
    }
  }

  async showInterstitialAfterMatch() {
    if (!this.ready || !this.interstitialReady) return;
    try {
      await this.plugin.showInterstitial();
      this.interstitialReady = false;
      this.preloadInterstitial();
    } catch {}
  }

  async showRewardedAd() {
    if (!this.ready) return false;
    try {
      await this.plugin.prepareRewardVideoAd({
        adId: AD_IDS.rewarded,
        isTesting: true,
      });
      const res = await this.plugin.showRewardVideoAd();
      return Boolean(res && (res.amount > 0 || res.type));
    } catch {
      return false;
    }
  }
}

export const ads = new AdManager();
