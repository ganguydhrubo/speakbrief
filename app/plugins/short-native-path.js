// Windows cannot create the long folder paths the Android native build wants to use, even
// from a short project folder. This puts the native build folder at a very short path
// (C:/sb/x by default, or wherever SB_CXX_DIR points). It changes nothing on macOS or Linux
// unless SB_CXX_DIR is set.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// short-native-path';

module.exports = function shortNativePath(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.contents.includes(MARK)) return mod;
    mod.modResults.contents = mod.modResults.contents.replace(
      /^android \{/m,
      `android {
    ${MARK}
    def sbCxxDir = System.getenv("SB_CXX_DIR") ?: (org.gradle.internal.os.OperatingSystem.current().isWindows() ? "C:/sb/x" : null)
    if (sbCxxDir != null) {
        externalNativeBuild { cmake { buildStagingDirectory = file(sbCxxDir) } }
    }`,
    );
    return mod;
  });
};
