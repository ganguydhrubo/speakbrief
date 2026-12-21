// The website's two typefaces: Inter for everything, Instrument Serif italic for the one
// emphasised phrase in a headline. Each weight is its own file, so a weight is chosen by
// family name and never by asking Android to fake a bold.
export const FONT_FILES = {
  Inter_400Regular: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
  Inter_400Regular_Italic: require('@expo-google-fonts/inter/400Regular_Italic/Inter_400Regular_Italic.ttf'),
  Inter_500Medium: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
  Inter_600SemiBold: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
  Inter_700Bold: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
  InstrumentSerif_400Regular_Italic: require('@expo-google-fonts/instrument-serif/400Regular_Italic/InstrumentSerif_400Regular_Italic.ttf'),
};

export const SERIF = 'InstrumentSerif_400Regular_Italic';

export function interFor(weight: string | number | undefined, italic: boolean): string {
  if (italic) return 'Inter_400Regular_Italic';
  const w = weight === 'bold' ? 700 : Number(weight) || 400;
  return w >= 700 ? 'Inter_700Bold' : w >= 600 ? 'Inter_600SemiBold' : w >= 500 ? 'Inter_500Medium' : 'Inter_400Regular';
}
