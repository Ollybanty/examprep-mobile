import React, { useEffect, useState } from 'react';
import { Alert, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useScreenTheme } from '../theme';

// Our own styled dialog, the same look as the confirm box on the web app.
// Alert.alert is pointed at it below, so every message and confirm in the app uses it
// on Android, iPhone and the web build. Phones would otherwise show the plain system box,
// and the web build would show the browser's.

let queue = [];
let notify = null;

export function showDialog(title, message, buttons, options) {
  queue.push({
    title: title || '',
    message: message || '',
    buttons: buttons && buttons.length ? buttons : [{ text: 'OK' }],
    cancelable: options?.cancelable,
  });
  if (notify) notify();
}

Alert.alert = showDialog;

export default function AppDialogHost() {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [current, setCurrent] = useState(null);

  useEffect(() => {
    // show the next one when nothing is open
    notify = () => setCurrent((open) => open || queue.shift() || null);
    notify();
    return () => { notify = null; };
  }, []);

  if (!current) return null;

  const cancelButton = current.buttons.find((b) => b.style === 'cancel');
  const others = current.buttons.filter((b) => b !== cancelButton);
  const stacked = current.buttons.length > 2;
  // side by side: Cancel on the left, the main action on the right like the web.
  // Stacked: the actions in order with Cancel at the bottom.
  const ordered = stacked
    ? [...others, ...(cancelButton ? [cancelButton] : [])]
    : [...(cancelButton ? [cancelButton] : []), ...others];

  const close = (button) => {
    setCurrent(null);
    // run it after this one closes, so a second dialog can open from it
    setTimeout(() => {
      button?.onPress?.();
      if (notify) notify();
    }, 0);
  };

  // the back button counts as Cancel when there is one
  const onBack = () => {
    if (cancelButton) close(cancelButton);
    else if (current.buttons.length === 1) close(current.buttons[0]);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onBack} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.box} accessibilityRole="alert" testID="app-dialog">
          {current.title ? <Text style={styles.title} testID="app-dialog-title">{current.title}</Text> : null}
          {current.message ? <Text style={styles.message} testID="app-dialog-message">{current.message}</Text> : null}
          <View style={stacked ? styles.actionsStacked : styles.actions}>
            {ordered.map((button, index) => {
              const isCancel = button === cancelButton;
              const isDanger = button.style === 'destructive';
              const kind = isCancel ? styles.btnOutline : isDanger ? styles.btnDanger : styles.btnBlue;
              return (
                <TouchableOpacity
                  key={`${button.text}-${index}`}
                  style={[styles.btn, kind, stacked && styles.btnStacked]}
                  onPress={() => close(button)}
                  activeOpacity={0.85}
                  testID={isCancel ? 'app-dialog-cancel' : `app-dialog-button-${index}`}
                >
                  <Text style={[styles.btnText, isCancel ? { color: colors.text } : styles.btnTextLight]} numberOfLines={1}>
                    {button.text || 'OK'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 21, 75, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  box: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 24,
    ...Platform.select({
      web: { boxShadow: '0 20px 50px rgba(3, 21, 75, 0.3)' },
      default: { elevation: 12, shadowColor: '#031D57', shadowOpacity: 0.3, shadowRadius: 25, shadowOffset: { width: 0, height: 20 } },
    }),
  },
  title: { color: colors.text, fontSize: 19, fontWeight: '800', marginBottom: 8 },
  message: { color: colors.textBody, fontSize: 15, lineHeight: 22, marginBottom: 22 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  actionsStacked: { gap: 10 },
  btn: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 999, alignItems: 'center', justifyContent: 'center', minWidth: 96 },
  btnStacked: { width: '100%' },
  btnOutline: { borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.surface },
  btnBlue: { backgroundColor: colors.brand },
  btnDanger: { backgroundColor: colors.danger },
  btnText: { fontSize: 15, fontWeight: '700' },
  btnTextLight: { color: '#FFFFFF' },
});
