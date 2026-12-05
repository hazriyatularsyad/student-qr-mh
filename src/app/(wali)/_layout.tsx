import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { stackScreenOptions } from '@/lib/tabOptions';

export default function WaliLayout() {
  const { role, loading } = useAuth();
  if (!loading && role !== 'wali') return <Redirect href="/" />;
  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen name="wali" options={{ title: 'QR Saya' }} />
    </Stack>
  );
}
