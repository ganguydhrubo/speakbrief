const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// The skill model and the lessons live beside the app so the server and the tests share them.
config.watchFolders = [path.resolve(__dirname, '..', 'shared'), path.resolve(__dirname, '..', 'content')];

module.exports = config;
