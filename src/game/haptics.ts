const HAPTICS_SETTING_KEY = 'cavaleiro_abismo_vibracao_v1';

interface DualRumbleActuator {
  type?: string;
  effects?: readonly string[];
  playEffect?: (
    type: string,
    params: {
      startDelay: number;
      duration: number;
      weakMagnitude: number;
      strongMagnitude: number;
    }
  ) => Promise<unknown>;
  reset?: () => Promise<unknown>;
}

interface LegacyHapticActuator {
  pulse?: (value: number, duration: number) => Promise<boolean> | boolean;
}

type RumbleGamepad = Gamepad & {
  vibrationActuator?: DualRumbleActuator;
  hapticActuators?: readonly LegacyHapticActuator[];
};

export function loadHapticsSetting(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return true;
  try {
    const saved = window.localStorage.getItem(HAPTICS_SETTING_KEY);
    if (saved === 'false') return false;
    if (saved === 'true') return true;
  } catch {
    // Ignore storage errors
  }
  return true;
}

export function saveHapticsSetting(enabled: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(HAPTICS_SETTING_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

function getConnectedRumbleGamepads(): RumbleGamepad[] {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return [];
  }
  const pads = navigator.getGamepads();
  if (!pads) return [];
  const connected: RumbleGamepad[] = [];
  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i] as RumbleGamepad | null | undefined;
    if (pad && pad.connected) {
      connected.push(pad);
    }
  }
  return connected;
}

function supportsGamepadRumble(pad: RumbleGamepad): boolean {
  if (pad.vibrationActuator && typeof pad.vibrationActuator.playEffect === 'function') {
    return true;
  }
  if (Array.isArray(pad.hapticActuators) && pad.hapticActuators.length > 0) {
    return pad.hapticActuators.some((act) => typeof act?.pulse === 'function');
  }
  return false;
}

class HapticsEngine {
  private enabled = loadHapticsSetting();
  private lockUntil = 0;
  private currentPriority = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    saveHapticsSetting(enabled);
    if (!enabled) {
      this.stop();
    }
  }

  public isSupported(): boolean {
    if (typeof navigator === 'undefined') return false;
    const hasVibrate = typeof navigator.vibrate === 'function';
    const hasPadRumble = getConnectedRumbleGamepads().some(supportsGamepadRumble);
    return hasVibrate || hasPadRumble;
  }

  public stop(): void {
    this.lockUntil = 0;
    this.currentPriority = 0;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore browser restrictions before user gesture
      }
    }
    for (const pad of getConnectedRumbleGamepads()) {
      try {
        if (pad.vibrationActuator) {
          if (typeof pad.vibrationActuator.reset === 'function') {
            void pad.vibrationActuator.reset().catch(() => {});
          } else if (typeof pad.vibrationActuator.playEffect === 'function') {
            void pad.vibrationActuator
              .playEffect('dual-rumble', {
                startDelay: 0,
                duration: 0,
                weakMagnitude: 0,
                strongMagnitude: 0,
              })
              .catch(() => {});
          }
        }
        if (Array.isArray(pad.hapticActuators)) {
          for (const act of pad.hapticActuators) {
            if (typeof act?.pulse === 'function') {
              void Promise.resolve(act.pulse(0, 0)).catch(() => {});
            }
          }
        }
      } catch {
        // Ignore unsupported gamepad reset
      }
    }
  }

  private triggerGamepadRumble(duration: number, weak: number, strong: number): void {
    const safeDuration = Math.max(20, Math.round(duration));
    const safeWeak = Math.max(0, Math.min(1, weak));
    const safeStrong = Math.max(0, Math.min(1, strong));
    const legacyStrength = Math.max(safeStrong, safeWeak * 0.85);

    for (const pad of getConnectedRumbleGamepads()) {
      try {
        const actuator = pad.vibrationActuator;
        if (actuator && typeof actuator.playEffect === 'function') {
          const canDualRumble =
            !Array.isArray(actuator.effects) ||
            actuator.effects.length === 0 ||
            actuator.effects.includes('dual-rumble');
          if (canDualRumble) {
            void actuator
              .playEffect('dual-rumble', {
                startDelay: 0,
                duration: safeDuration,
                weakMagnitude: safeWeak,
                strongMagnitude: safeStrong,
              })
              .catch(() => {});
            continue;
          }
        }
        if (Array.isArray(pad.hapticActuators)) {
          for (const act of pad.hapticActuators) {
            if (typeof act?.pulse === 'function') {
              void Promise.resolve(act.pulse(legacyStrength, safeDuration)).catch(() => {});
            }
          }
        }
      } catch {
        // Ignore unsupported gamepad actuator
      }
    }
  }

  private trigger(
    pattern: number | number[],
    priority: number,
    lockMs: number,
    rumble: { duration: number; weak: number; strong: number }
  ): void {
    if (!this.enabled || typeof navigator === 'undefined') return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now < this.lockUntil && priority < this.currentPriority) {
      return;
    }

    this.currentPriority = priority;
    this.lockUntil = now + lockMs;

    if (typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore if blocked before user interaction
      }
    }

    // DualShock 4 / DualSense / Xbox / Generic Gamepad dual-rumble & legacy pulse
    this.triggerGamepadRumble(rumble.duration, rumble.weak, rumble.strong);
  }

  public playAttack(): void {
    // Crisp high-frequency motor snap calibrated for DualShock 4 spin-up
    this.trigger(18, 1, 32, { duration: 68, weak: 0.45, strong: 0.18 });
  }

  public playAttackHit(heavy = false): void {
    if (heavy) {
      this.trigger([32, 12, 24], 2, 65, { duration: 130, weak: 0.88, strong: 0.68 });
    } else {
      this.trigger(28, 2, 48, { duration: 95, weak: 0.7, strong: 0.45 });
    }
  }

  public playDash(): void {
    this.trigger([22, 12, 20], 2, 60, { duration: 110, weak: 0.68, strong: 0.36 });
  }

  public playCast(): void {
    this.trigger([24, 10, 20], 2, 70, { duration: 115, weak: 0.72, strong: 0.48 });
  }

  public playHeal(): void {
    this.trigger([20, 16, 26], 2, 85, { duration: 120, weak: 0.55, strong: 0.3 });
  }

  public playBossSlam(): void {
    this.trigger([45, 16, 40], 3, 120, { duration: 175, weak: 0.65, strong: 0.88 });
  }

  public playDamage(): void {
    this.trigger([65, 24, 95], 4, 190, { duration: 245, weak: 1.0, strong: 0.95 });
  }

  public playTestPulse(): void {
    this.trigger([28, 16, 36], 4, 100, { duration: 145, weak: 0.75, strong: 0.55 });
  }
}

export const haptics = new HapticsEngine();
