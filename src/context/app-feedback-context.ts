import { createContext, useContext } from 'react';

export interface AppFeedbackContextValue {
  showAlert: (message: string, title?: string) => void;
  showToast: (message: string) => void;
}

const DEFAULT_ALERT_TITLE = 'تنبيه';

const noopFeedback: AppFeedbackContextValue = {
  showAlert: (message, title) => {
    console.warn('[Awn Feedback] Provider missing for alert:', title ?? DEFAULT_ALERT_TITLE, message);
  },
  showToast: (message) => {
    console.warn('[Awn Feedback] Provider missing for toast:', message);
  },
};

export const AppFeedbackContext = createContext<AppFeedbackContextValue>(noopFeedback);

export function useAppFeedback(): AppFeedbackContextValue {
  return useContext(AppFeedbackContext);
}
