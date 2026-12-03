// Metro com acesso ao código compartilhado da web (web/src/lib), sem copiar arquivos.
// Só entram os módulos puros importados por src/lib/shared.ts (format, glossary, market, types).
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, "../web/src/lib")];

module.exports = config;
