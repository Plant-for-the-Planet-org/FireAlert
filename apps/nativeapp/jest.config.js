const path = require('path');

module.exports = {
  preset: '@react-native/jest-preset',
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!(react-native|@react-native|@rnmapbox|@react-navigation|@tanstack|@trpc|@turf|kdbush|supercluster|geokdbush|tinyqueue)/)',
  ],
  testMatch: [
    '**/__tests__/**/*.test.[jt]s?(x)',
    '**/?(*.)+(spec|test).[jt]s?(x)',
  ],
  collectCoverageFrom: [
    'app/**/*.{ts,tsx}',
    '!app/**/*.d.ts',
    '!app/**/index.{ts,tsx}',
    '!app/assets/**',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/app/$1',
    // One React for every package (see metro.config.js).
    '^react$': require.resolve('react'),
    '^react/(.*)$': path.dirname(require.resolve('react/package.json')) + '/$1',
  },
  testEnvironment: 'node',
};
