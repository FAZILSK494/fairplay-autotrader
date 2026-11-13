import React from 'react';
import { Platform } from 'react-native';
import { RealtimeWebScreenProps, RealtimeWebScreen as NativeScreen } from './RealtimeWebScreen.native';
import { RealtimeWebScreen as WebScreen } from './RealtimeWebScreen.web';

export type { RealtimeWebScreenProps };

export const RealtimeWebScreen: React.FC<RealtimeWebScreenProps> = (props) => {
  if (Platform.OS === 'web') {
    return <WebScreen {...props} />;
  }
  return <NativeScreen {...props} />;
};

export default RealtimeWebScreen;
