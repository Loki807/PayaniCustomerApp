import Constants from 'expo-constants';

/**
 * The API gateway. Set EXPO_PUBLIC_API_URL (for example https://api.payani.lk); in development the default is
 * port 5100 on the computer running `expo start`, which is where the backend runs.
 */
export function resolveApiUrl(explicit: string | undefined, hostUri: string | undefined): string {
  if (explicit !== undefined && explicit.trim() !== '') {
    return explicit.trim().replace(/\/+$/, '');
  }

  const host = hostUri?.split(':')[0];
  return `http://${host !== undefined && host !== '' ? host : 'localhost'}:5100`;
}

export const apiUrl = resolveApiUrl(process.env.EXPO_PUBLIC_API_URL, Constants.expoConfig?.hostUri);
