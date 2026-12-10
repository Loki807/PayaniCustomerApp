import { resolveApiUrl } from '@payani/core';
import Constants from 'expo-constants';

export { resolveApiUrl };

/** The API gateway: EXPO_PUBLIC_API_URL, or port 5100 on the computer running `expo start`. */
export const apiUrl = resolveApiUrl(process.env.EXPO_PUBLIC_API_URL, Constants.expoConfig?.hostUri);
