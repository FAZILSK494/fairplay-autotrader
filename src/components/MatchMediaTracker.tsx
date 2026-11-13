import React from 'react';
import { Platform } from 'react-native';
import { MatchMediaTrackerProps, MatchMediaTracker as NativeTracker } from './MatchMediaTracker.native';
import { MatchMediaTracker as WebTracker } from './MatchMediaTracker.web';

export type { MatchMediaTrackerProps };

export const MatchMediaTracker: React.FC<MatchMediaTrackerProps> = (props) => {
  if (Platform.OS === 'web') {
    return <WebTracker {...props} />;
  }
  return <NativeTracker {...props} />;
};

export default MatchMediaTracker;

