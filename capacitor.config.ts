import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.resqnow1.app',
  appName: 'ResQNow',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // No server.cleartext: shipped builds are HTTPS-only (scripts/android-network-policy.mjs).
    // Keep backend callback navigation scoped to the current production host.
    allowNavigation: ['resqnowbackend-production-c392.up.railway.app']
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 3000,
      launchAutoHide: false,
      // The launch picture is the first frame of the opening (SplashWrapper), so it goes without a fade.
      launchFadeOutDuration: 0,
      backgroundColor: "#ffffffff",
      androidSplashResourceName: "launch_screen",
      androidScaleType: "FIT_XY",
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
  },
};

export default config;
