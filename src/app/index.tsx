import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { isAdmin, useAuth } from '@/lib/auth';

export default function Index() {
  const { session, role, loading } = useAuth();
  if (loading) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>;
  if (!session || !role) return <Redirect href="/login" />;
  return <Redirect href={isAdmin(role) ? '/home' : role === 'wali' ? '/wali' : '/scan'} />;
}
