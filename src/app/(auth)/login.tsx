import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/Icon';
import { useAuth } from '@/lib/auth';
import { useWide } from '@/lib/layout';
import { colors, fonts, glass, primaryButton, radius } from '@/theme';

const LOGO = require('../../../assets/images/logo-mh.png');

export default function Login() {
  const { signIn } = useAuth();
  const router = useRouter();
  const wide = useWide();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [focused, setFocused] = useState<'email' | 'password' | null>(null);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const err = await signIn(email.trim(), password);
    setError(err);
    setBusy(false);
    if (!err) router.replace('/');
  };

  return (
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[s.wrap, wide && s.wrapWide]}>
          <View style={[s.intro, wide && s.introWide]}>
            <View style={s.logoCard}>
              <Image
                source={LOGO}
                style={s.logoImg}
                resizeMode="contain"
                accessibilityLabel="Logo Mutiara Hati Islamic School Payakumbuh"
              />
            </View>
            <Text style={s.title}>Sistem Penjemputan{'\n'}Murid</Text>
            <Text style={s.sub}>
              Verifikasi kartu QR wali di gerbang sekolah dengan pengumuman suara otomatis dan pencatatan waktu real-time.
            </Text>
          </View>

          <View style={[s.form, wide && s.formWide]}>
            <View style={s.formHead}>
              <Text style={s.formTitle}>Masuk Akun</Text>
              <Text style={s.formSub}>Petugas dan admin masuk dengan email. Wali murid masuk dengan NIS anak dan PIN.</Text>
            </View>

            <View style={s.fieldGroup}>
              <Text style={s.label}>Email atau NIS</Text>
              <View style={[s.inputWrap, focused === 'email' && s.inputFocused]}>
                <Icon name="mail-outline" size={19} color={focused === 'email' ? colors.gold : colors.muted} />
                <TextInput
                  style={s.input}
                  autoCapitalize="none"
                  autoComplete="username"
                  autoCorrect={false}
                  returnKeyType="next"
                  value={email}
                  onChangeText={setEmail}
                  onFocus={() => setFocused('email')}
                  onBlur={() => setFocused((cur) => (cur === 'email' ? null : cur))}
                  accessibilityLabel="Email atau NIS"
                  placeholder="Email atau NIS"
                  placeholderTextColor={colors.muted}
                />
              </View>
            </View>

            <View style={s.fieldGroup}>
              <Text style={s.label}>Kata sandi atau PIN</Text>
              <View style={[s.inputWrap, focused === 'password' && s.inputFocused]}>
                <Icon name="lock-closed-outline" size={19} color={focused === 'password' ? colors.gold : colors.muted} />
                <TextInput
                  style={[s.input, { paddingRight: 40 }]}
                  secureTextEntry={!showPw}
                  autoComplete="password"
                  value={password}
                  onChangeText={setPassword}
                  onFocus={() => setFocused('password')}
                  onBlur={() => setFocused((cur) => (cur === 'password' ? null : cur))}
                  onSubmitEditing={submit}
                  returnKeyType="go"
                  accessibilityLabel="Kata sandi atau PIN"
                  placeholder="Kata sandi atau PIN"
                  placeholderTextColor={colors.muted}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  hitSlop={6}
                  style={s.eye}
                  onPress={() => setShowPw(!showPw)}
                >
                  <Icon name={showPw ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.muted} />
                </Pressable>
              </View>
            </View>

            {error && (
              <View style={s.errorBox} accessibilityRole="alert">
                <Icon name="alert-circle-outline" size={18} color={colors.danger} />
                <Text style={s.errorText}>{error}</Text>
              </View>
            )}

            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [s.btn, pressed && !busy && s.btnPressed, busy && s.btnBusy]}
              disabled={busy}
              onPress={submit}
            >
              {busy ? (
                <ActivityIndicator color={colors.onBright} />
              ) : (
                <>
                  <Text style={s.btnText}>Masuk</Text>
                  <Icon name="arrow-forward" size={19} color={colors.onBright} />
                </>
              )}
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  wrap: { width: '100%', maxWidth: 460, alignSelf: 'center', gap: 24 },
  wrapWide: { flexDirection: 'row', alignItems: 'center', maxWidth: 960, gap: 48 },
  intro: { gap: 14 },
  introWide: { flex: 1 },
  logoCard: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: radius,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  logoImg: { width: 224, height: 72 },
  title: {
    fontFamily: fonts.display,
    fontSize: 38,
    lineHeight: 42,
    fontWeight: '800',
    letterSpacing: -0.9,
    color: colors.ink,
  },
  sub: { fontSize: 16, lineHeight: 24, color: colors.muted, maxWidth: 420 },
  form: { ...glass, borderRadius: 20, padding: 24, gap: 16 },
  formWide: { width: 400 },
  formHead: { gap: 4 },
  formTitle: { fontFamily: fonts.display, fontSize: 22, fontWeight: '800', color: colors.ink, letterSpacing: -0.4 },
  formSub: { fontSize: 14, color: colors.muted },
  fieldGroup: { gap: 6 },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink },
  inputWrap: {
    minHeight: 52,
    backgroundColor: colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inputFocused: { borderColor: colors.gold },
  input: { flex: 1, minHeight: 50, fontSize: 16, color: colors.ink },
  eye: { position: 'absolute', right: 4, top: 0, bottom: 0, width: 44, alignItems: 'center', justifyContent: 'center' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 94, 126, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 94, 126, 0.35)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: { flex: 1, color: colors.danger, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  btn: {
    minHeight: 54,
    ...primaryButton,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  btnPressed: { opacity: 0.9 },
  btnBusy: { opacity: 0.75 },
  btnText: { color: colors.onBright, fontSize: 17, fontWeight: '800' },
});
