import { SafeAreaView } from 'react-native-safe-area-context';
import { withUniwind } from 'uniwind';

/** SafeAreaView that accepts Tailwind classes (Uniwind only styles core components by default). */
export const SafeArea = withUniwind(SafeAreaView);
