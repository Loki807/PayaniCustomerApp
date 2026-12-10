import { Alert } from 'react-native';

/** A yes/no question before a step that is hard to take back, such as ending a trip. */
export function confirm(title: string, message: string, yes: string, no: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: no, style: 'cancel', onPress: () => resolve(false) },
      { text: yes, style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}
