import antfu from '@antfu/eslint-config';

export default antfu({
  type: 'app',
  react: true,
  typescript: true,
  stylistic: { indent: 2, quotes: 'single', semi: true },
  ignores: [
    'dist/**',
    'src/backend/api/**', // binding generati da @icp-sdk/bindgen
  ],
});
