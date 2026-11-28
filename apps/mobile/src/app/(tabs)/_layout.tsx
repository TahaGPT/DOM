/** Five-tab navigation shell (F1.6): Home · Rides · RIDE · Nearby · You, with custom blurred TabBar. */
import { Tabs } from 'expo-router';
import { TabBar } from '@/design/components';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="rides" />
      <Tabs.Screen name="ride" />
      <Tabs.Screen name="nearby" />
      <Tabs.Screen name="you" />
    </Tabs>
  );
}

