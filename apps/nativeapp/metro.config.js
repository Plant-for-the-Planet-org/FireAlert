const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');
const path = require('path');

const projectRoot = __dirname;
const repoRoot = path.resolve(__dirname, '../..'); // yarn workspace root

// The server workspace can pin a different React version. Yarn then nests
// that copy under shared packages such as @tanstack/react-query and
// @trpc/react-query. Always resolve React from the app itself so the bundle
// has exactly one React, matching react-native's renderer.
const appEntry = path.join(projectRoot, 'index.js');
const isReactRequest = name => name === 'react' || name.startsWith('react/');

const config = {
  transformer: {
    getTransformOptions: async () => ({
      transform: {experimentalImportSupport: false, inlineRequires: true},
    }),
  },
  watchFolders: [repoRoot, path.resolve(repoRoot, 'node_modules')],
  resolver: {
    unstable_enablePackageExports: true,
    // prefer single copies in repo root node_modules
    nodeModulesPaths: [
      path.resolve(projectRoot, 'node_modules'),
      path.resolve(repoRoot, 'node_modules'),
    ],
    extraNodeModules: new Proxy(
      {},
      {
        get: (_, name) => path.resolve(repoRoot, 'node_modules', name),
      },
    ),
    resolveRequest: (context, moduleName, platform) => {
      if (isReactRequest(moduleName)) {
        return context.resolveRequest(
          {...context, originModulePath: appEntry},
          moduleName,
          platform,
        );
      }
      return context.resolveRequest(context, moduleName, platform);
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(projectRoot), config);
