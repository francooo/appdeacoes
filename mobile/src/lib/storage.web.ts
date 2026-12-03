/**
 * Versão web, usada só para pré-visualizar o app no navegador (não é publicada).
 * sessionStorage: o token some ao fechar a aba.
 */
export const storage = {
  get: async (key: string) => sessionStorage.getItem(key),
  set: async (key: string, value: string) => sessionStorage.setItem(key, value),
  remove: async (key: string) => sessionStorage.removeItem(key),
};
