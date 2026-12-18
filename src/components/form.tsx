import { createElement, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { colors, fonts, glass, hairline, primaryButton, radius } from '@/theme';

export const Field = ({ icon, ...p }: TextInputProps & { icon?: IconName }) => (
  <View>
    {icon && <View style={s.fieldIcon} pointerEvents="none"><Icon name={icon} size={20} color={colors.muted} /></View>}
    <TextInput placeholderTextColor={colors.muted} {...p} style={[s.input, icon && { paddingLeft: 44 }, p.style]} />
  </View>
);

export const Btn = ({ label, onPress, tone, disabled, icon }: { label: string; onPress: () => void; tone?: string; disabled?: boolean; icon?: IconName }) => {
  const fg = tone === colors.line ? colors.ink : colors.onBright; // dark text is unreadable on the dim "line" tone
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[s.btn, tone ? { backgroundColor: tone } : primaryButton, { opacity: disabled ? 0.5 : 1 }]}>
      {icon && <Icon name={icon} size={20} color={fg} />}
      <Text style={[s.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

export type Option = { label: string; value: string };

// Tap to open, tap an option to pick. The list floats over what is below it (no layout shift); a parent
// holding a Select needs a zIndex above the content that follows it, or that content paints over the list.
export function Select({ label, value, options, onChange }: { label: string; value: string; options: Option[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value)?.label ?? label;
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${current}`} onPress={() => setOpen(!open)} style={[s.input, s.select]}>
        <Text style={s.selectText}>{current}</Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
      </Pressable>
      {open && (
        <View testID="select-menu" style={s.menu}>
          {options.map((o) => (
            <Pressable key={o.value} accessibilityRole="menuitem" onPress={() => { onChange(o.value); setOpen(false); }}
              style={[s.option, o.value === value && { backgroundColor: colors.line }]}>
              <Text style={s.selectText}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

// Browser: the native date picker. Phones: typed YYYY-MM-DD (no date picker dependency installed).
export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  if (Platform.OS === 'web') {
    return (
      <View style={{ gap: 4 }}>
        <Text style={s.dateLabel}>{label}</Text>
        {createElement('input', {
          type: 'date', value, 'aria-label': label,
          onChange: (e: { target: { value: string } }) => onChange(e.target.value),
          style: { minHeight: 50, background: colors.surface, color: colors.ink, border: `1px solid ${colors.line}`, borderRadius: 12, padding: '0 14px', fontSize: 16, colorScheme: 'dark', fontFamily: 'inherit' },
        })}
      </View>
    );
  }
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.dateLabel}>{label}</Text>
      <Field placeholder="YYYY-MM-DD" value={value} onChangeText={onChange} accessibilityLabel={label} />
    </View>
  );
}

export const Panel = ({ children, style }: { children: ReactNode; style?: ViewStyle }) => (
  <View style={[s.panel, style]}>{children}</View>
);

export const Heading = ({ children }: { children: ReactNode }) => <Text style={s.heading}>{children}</Text>;

export const Separator = () => <View style={s.sep} />;

const s = StyleSheet.create({
  panel: { ...glass, borderRadius: radius, padding: 16, gap: 10 },
  heading: { fontFamily: fonts.display, fontSize: 28, fontWeight: '800', letterSpacing: -0.6, color: colors.ink },
  fieldIcon: { position: 'absolute', left: 14, top: 0, bottom: 0, justifyContent: 'center', zIndex: 1 },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: hairline },
  input: { minHeight: 50, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
  btn: { minHeight: 52, borderRadius: radius, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnText: { color: colors.onBright, fontSize: 17, fontWeight: '700' },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { fontSize: 16, color: colors.ink },
  menu: { position: 'absolute', top: 54, left: 0, right: 0, zIndex: 100, elevation: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 12, overflow: 'hidden' },
  option: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' },
  dateLabel: { fontSize: 13, fontWeight: '700', color: colors.muted },
});
