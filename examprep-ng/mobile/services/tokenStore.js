import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// SecureStore is a no-op stub on web, which silently breaks every API call
// there (the request interceptor throws reading the token). Use AsyncStorage
// on web and keep the keychain-backed store on native.
const isWeb = Platform.OS === 'web';

export const tokenStore = {
  get: async () => (isWeb ? AsyncStorage.getItem('token') : SecureStore.getItemAsync('token')),
  set: async (value) => {
    if (isWeb) await AsyncStorage.setItem('token', value);
    else await SecureStore.setItemAsync('token', value);
  },
  remove: async () => {
    if (isWeb) await AsyncStorage.removeItem('token');
    else await SecureStore.deleteItemAsync('token');
  },
};
