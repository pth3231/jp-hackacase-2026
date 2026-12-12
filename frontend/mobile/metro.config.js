const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);
// Allow importing frontend/shared (design tokens) from outside the app root.
config.watchFolders = [path.resolve(__dirname, "../shared")];
module.exports = config;
