/**
 * Haptic Feedback Utility
 *
 * Provides tactile feedback for user interactions.
 * Falls back gracefully on devices that don't support vibration.
 */

export const haptics = {
  /**
   * Light tap - For simple interactions like tapping a button
   */
  light: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate(10);
    }
  },

  /**
   * Medium tap - For confirmations and meaningful actions
   */
  medium: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate(20);
    }
  },

  /**
   * Heavy tap - For important actions and warnings
   */
  heavy: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([20, 10, 20]);
    }
  },

  /**
   * Success pattern - For successful completions
   */
  success: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([10, 50, 10]);
    }
  },

  /**
   * Error pattern - For errors and failed actions
   */
  error: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([30, 50, 30]);
    }
  },

  /**
   * Notification pattern - For incoming notifications
   */
  notification: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([10, 20, 10, 20, 10]);
    }
  },

  /**
   * Selection tick - For scrolling through options (like radius slider)
   */
  tick: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate(5);
    }
  },

  /**
   * Radar ping - When a new user appears on the radar
   */
  radarPing: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([5, 30, 5]);
    }
  },

  /**
   * Subtle tap - Minimal feedback for minor interactions
   */
  subtle: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate(3);
    }
  },

  /**
   * Reveal unlock - Satisfying moment when identity is revealed
   */
  reveal: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([10, 20, 30]); // Ascending pattern
    }
  },

  /**
   * Connection made - When mutual interaction occurs
   */
  connection: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([20, 30, 20, 30, 40]);
    }
  },

  /**
   * Double tap confirmation - For important confirmations
   */
  doubleTap: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([8, 40, 8]);
    }
  },

  // ===========================================
  // Tag Battle Game Haptics
  // ===========================================

  /**
   * Tag attempt - Quick feedback when tapping to tag
   */
  tagAttempt: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate(8);
    }
  },

  /**
   * Tag hit - Satisfying feedback on successful tag
   */
  tagHit: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([15, 30, 15]);
    }
  },

  /**
   * Tag miss - Brief buzz on missed tag
   */
  tagMiss: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate(3);
    }
  },

  /**
   * Game countdown tick - Each 3-2-1 count
   */
  gameCountdown: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate(20);
    }
  },

  /**
   * Game win - Triumphant pattern
   */
  gameWin: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([30, 50, 30, 50, 60]);
    }
  },

  /**
   * Game lose - Somber pattern
   */
  gameLose: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([40, 100, 40]);
    }
  },

  /**
   * Got tagged - You were hit
   */
  gotTagged: () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([25, 20, 25]);
    }
  },
};

// Check if haptics are available
export const hapticsAvailable = 'vibrate' in navigator;
