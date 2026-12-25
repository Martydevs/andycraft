import typescriptConfig from '@playcanvas/eslint-config/typescript';

export default [
    { ignores: ['.claude', '.agents', 'public/ammo'] },
    ...typescriptConfig,
    { files: ['public/sw.js'], languageOptions: { globals: { self: 'readonly' } } }
];
