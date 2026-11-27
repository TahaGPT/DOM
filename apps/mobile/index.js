// App entry. Runs before anything else so the known-warning filter is in place before libraries load.
import './src/lib/knownWarnings';
import 'expo-router/entry';
