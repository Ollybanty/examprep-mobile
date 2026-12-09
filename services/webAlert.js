// React Native Web ships Alert.alert as an empty function, so on the web build no message or confirm ever showed.
// This fills it in with the browser's own dialogs. Phones keep the native Alert.
import { Alert, Platform } from 'react-native';

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  Alert.alert = (title, message, buttons) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    const list = buttons?.length ? buttons : [{ text: 'OK' }];
    if (list.length === 1) {
      window.alert(text);
      list[0].onPress?.();
      return;
    }
    // Two or more choices: OK runs the main action, Cancel runs the cancel one
    const cancel = list.find((b) => b.style === 'cancel');
    const main = [...list].reverse().find((b) => b !== cancel);
    if (window.confirm(text)) main?.onPress?.();
    else cancel?.onPress?.();
  };
}
