// react-native-gesture-handler arrives with expo-router but the app does not use it, and its
// generated file paths are too long for the Android build on Windows. It is left out.
module.exports = {
  dependencies: {
    'react-native-gesture-handler': { platforms: { android: null, ios: null } },
  },
};
