#!/usr/bin/env node
/**
 * @rnmapbox/maps 10.3.19 does not build with React Native 0.89. This script
 * fixes its sources in node_modules. It runs on `yarn install` (postinstall)
 * and from the iOS Podfile. Every change is safe to run more than once.
 *
 * Remove this script once a @rnmapbox/maps release supports RN 0.89.
 */
const fs = require('fs');
const path = require('path');

const root = path.dirname(
  require.resolve('@rnmapbox/maps/package.json', {paths: [__dirname]}),
);

const patches = [
  {
    // iOS: RN 0.89 made RCTEventEmitter.constantsToExport non-null.
    file: 'ios/RNMBX/Offline/RNMBXOfflineModule.swift',
    from: 'public func constantsToExport() -> [AnyHashable: Any]! {',
    to: 'public func constantsToExport() -> [AnyHashable: Any] {',
  },
  {
    // Android: <cxxreact/ReactNativeVersion.h> now emits a #warning, and the
    // codegen build uses -Werror. <React/Utils.h> gives the same macros.
    file: 'cpp/react/renderer/components/rnmapbox_maps_specs/RNMBXMarkerViewContentShadowNode.h',
    from: '#include <cxxreact/ReactNativeVersion.h>\n',
    to:
      '#if __has_include(<React/Utils.h>)\n' +
      '#include <React/Utils.h>\n' +
      '#else\n' +
      '#include <cxxreact/ReactNativeVersion.h>\n' +
      '#endif\n',
  },
];

for (const {file, from, to} of patches) {
  const target = path.join(root, file);
  if (!fs.existsSync(target)) {
    continue;
  }
  const source = fs.readFileSync(target, 'utf8');
  if (source.includes(to) || !source.includes(from)) {
    continue;
  }
  fs.writeFileSync(target, source.replace(from, to));
  console.log(`patch-rnmapbox: patched ${file}`);
}
