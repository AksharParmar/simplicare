const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

config.transformer = {
  ...config.transformer,
  babelTransformerPath: require.resolve("react-native-svg-transformer/expo"),
};
config.resolver = {
  ...config.resolver,
  assetExts: config.resolver.assetExts.filter((ext) => ext !== "svg"),
  sourceExts: [...config.resolver.sourceExts, "svg"],
  // lucide-react-native 1.x uses relative .mjs imports that Metro's package-exports
  // resolution rejects. Turn it off — restores Metro's pre-SDK-53 behavior.
  unstable_enablePackageExports: false,
};

module.exports = config;
