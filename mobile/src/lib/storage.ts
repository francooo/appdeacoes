import * as SecureStore from "expo-secure-store";

/** Armazenamento do token: Keychain (iOS) / Keystore (Android). */
export const storage = {
  get: (key: string) => SecureStore.getItemAsync(key),
  set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  remove: (key: string) => SecureStore.deleteItemAsync(key),
};
