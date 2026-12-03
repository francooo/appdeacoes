import * as LocalAuthentication from "expo-local-authentication";
import { Platform } from "react-native";

/**
 * Desbloqueio por biometria (digital ou rosto). Não guarda nada biométrico:
 * o sistema do aparelho confere e só devolve "ok" ou "falhou". Com ok, o app
 * usa o token já salvo no armazenamento seguro.
 */

/** Aparelho tem leitor e o usuário já cadastrou digital ou rosto. */
export async function biometricAvailable() {
  try {
    return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
  } catch {
    return false;
  }
}

/** Nome mostrado nos textos: "Face ID", "digital", "rosto" ou "biometria". */
export async function biometricLabel() {
  try {
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    const finger = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
    if (face && Platform.OS === "ios") return "Face ID";
    if (finger) return "digital";
    if (face) return "rosto";
  } catch {
    // sem informação: rótulo genérico
  }
  return "biometria";
}

export async function authenticate() {
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: "Desbloquear Análise de Ações",
      cancelLabel: "Cancelar",
      // Permite o PIN/padrão do aparelho se a biometria falhar várias vezes.
      disableDeviceFallback: false,
    });
    return r.success;
  } catch {
    return false;
  }
}
