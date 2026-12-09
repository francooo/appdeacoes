// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    rules: {
      // useEffect(() => algo()) devolve o retorno de algo() ao React como "limpeza";
      // se não for função, o app quebra. Exige chaves.
      'no-restricted-syntax': [
        'error',
        {
          selector: 'CallExpression[callee.name=/^use(Layout|Insertion)?Effect$/] > ArrowFunctionExpression[expression=true]',
          message: 'Use chaves no efeito: useEffect(() => { ... }). O retorno vira função de limpeza do React.',
        },
      ],
    },
  },
  {
    ignores: ['dist/*'],
  },
]);
