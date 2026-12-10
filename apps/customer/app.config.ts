import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json plus settings that come from the environment. Android builds show the live-tracking map with Google
 * Maps, which needs an API key: set GOOGLE_MAPS_ANDROID_API_KEY (an EAS environment variable, or in the shell for a
 * local build). iOS uses Apple Maps and needs no key; Expo Go works without one.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  plugins: [
    ...(config.plugins ?? []),
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY }],
  ],
});
