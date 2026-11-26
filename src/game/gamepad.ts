import { InputState } from './types';

export type GamepadProfile = 'playstation' | 'xbox' | 'generic';

export interface ConnectedGamepadInfo {
  index: number;
  id: string;
  profile: GamepadProfile;
  label: string;
}

export interface GamepadMenuActions {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  confirm: boolean;
  back: boolean;
  pause: boolean;
}

export interface GamepadPollResult {
  connected: ConnectedGamepadInfo | null;
  gameplayInput: InputState;
  pausePressed: boolean;
  menuActions: GamepadMenuActions;
}

const STICK_DEADZONE = 0.28;
const MENU_REPEAT_INITIAL = 0.34;
const MENU_REPEAT_INTERVAL = 0.14;

export function detectGamepadProfile(id: string): GamepadProfile {
  const lower = id.toLowerCase();
  if (
    lower.includes('xbox') ||
    lower.includes('xinput') ||
    lower.includes('microsoft') ||
    lower.includes('045e')
  ) {
    return 'xbox';
  }
  if (
    lower.includes('dualshock') ||
    lower.includes('dualsense') ||
    lower.includes('playstation') ||
    lower.includes('sony') ||
    lower.includes('054c') ||
    lower.includes('wireless controller')
  ) {
    return 'playstation';
  }
  return 'generic';
}

export function formatGamepadLabel(id: string, profile: GamepadProfile): string {
  const lower = id.toLowerCase();
  if (profile === 'playstation') {
    if (lower.includes('dualsense')) return 'PS5 DualSense';
    if (lower.includes('dualshock') || lower.includes('054c') || lower.includes('wireless controller')) {
      return 'PS4 DualShock 4';
    }
    return 'Controle PlayStation';
  }
  if (profile === 'xbox') {
    return 'Controle Xbox';
  }
  return 'Controle Bluetooth / USB';
}

function isBtnPressed(pad: Gamepad, idx: number): boolean {
  const btn = pad.buttons?.[idx];
  if (!btn) return false;
  return Boolean(btn.pressed) || (typeof btn.value === 'number' && btn.value > 0.45);
}

function readAxisDpad(pad: Gamepad): { up: boolean; down: boolean; left: boolean; right: boolean } {
  const ax = pad.axes?.[0] ?? 0;
  const ay = pad.axes?.[1] ?? 0;

  let up = ay < -STICK_DEADZONE || isBtnPressed(pad, 12);
  let down = ay > STICK_DEADZONE || isBtnPressed(pad, 13);
  let left = ax < -STICK_DEADZONE || isBtnPressed(pad, 14);
  let right = ax > STICK_DEADZONE || isBtnPressed(pad, 15);

  // Fallback for non-standard DualShock 4 Bluetooth drivers that map D-pad onto axes[9]
  if (pad.mapping !== 'standard' && typeof pad.axes?.[9] === 'number') {
    const hat = pad.axes[9];
    if (hat >= -1.05 && hat <= 1.05) {
      if (hat <= -0.75 || hat >= 0.85) up = true;
      if (hat >= -0.65 && hat <= -0.15) right = true;
      if (hat >= -0.1 && hat <= 0.4) down = true;
      if (hat >= 0.45 && hat <= 0.9) left = true;
    }
  }

  return { up, down, left, right };
}

export function getFirstConnectedGamepad(): Gamepad | null {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return null;
  }
  const pads = navigator.getGamepads();
  if (!pads) return null;
  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    if (pad && pad.connected) return pad;
  }
  return null;
}

export const EMPTY_GAMEPAD_INPUT: InputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
  attackPressed: false,
  dashPressed: false,
  focusHeld: false,
  castPressed: false,
};

export const EMPTY_MENU_ACTIONS: GamepadMenuActions = {
  up: false,
  down: false,
  left: false,
  right: false,
  confirm: false,
  back: false,
  pause: false,
};

export class GamepadPoller {
  private prevButtons: boolean[] = [];
  private prevDir = { up: false, down: false, left: false, right: false };
  private dirTimers = { up: 0, down: 0, left: 0, right: 0 };

  public reset() {
    this.prevButtons = [];
    this.prevDir = { up: false, down: false, left: false, right: false };
    this.dirTimers = { up: 0, down: 0, left: 0, right: 0 };
  }

  public poll(dt: number, padOverride?: Gamepad | null): GamepadPollResult {
    const pad = padOverride === undefined ? getFirstConnectedGamepad() : padOverride;
    if (!pad) {
      this.reset();
      return {
        connected: null,
        gameplayInput: EMPTY_GAMEPAD_INPUT,
        pausePressed: false,
        menuActions: EMPTY_MENU_ACTIONS,
      };
    }

    const profile = detectGamepadProfile(pad.id || '');
    const connected: ConnectedGamepadInfo = {
      index: pad.index,
      id: pad.id || 'Gamepad',
      profile,
      label: formatGamepadLabel(pad.id || '', profile),
    };

    const maxButtons = Math.max(16, pad.buttons?.length ?? 0);
    const curButtons: boolean[] = new Array(maxButtons).fill(false);
    const edgeButtons: boolean[] = new Array(maxButtons).fill(false);

    for (let i = 0; i < maxButtons; i++) {
      const down = isBtnPressed(pad, i);
      curButtons[i] = down;
      edgeButtons[i] = down && !this.prevButtons[i];
    }
    this.prevButtons = curButtons;

    const dirs = readAxisDpad(pad);

    // Gameplay input mapping (DualShock 4 / Standard layout):
    // X / Cross (0) = Jump, Square (2) / R1 (5) = Nail Slash,
    // R2 (7) / L1 (4) = Dash, Circle (1) = Focus Heal, Triangle (3) / L2 (6) = Vengeful Spirit
    const gameplayInput: InputState = {
      left: dirs.left,
      right: dirs.right,
      up: dirs.up,
      down: dirs.down,
      jumpHeld: curButtons[0],
      jumpPressed: edgeButtons[0],
      attackPressed: edgeButtons[2] || edgeButtons[5],
      dashPressed: edgeButtons[7] || edgeButtons[4],
      focusHeld: curButtons[1],
      castPressed: edgeButtons[3] || edgeButtons[6],
    };

    const pausePressed = edgeButtons[9] || edgeButtons[8];

    // Menu directional repeat
    const stepDir = (key: 'up' | 'down' | 'left' | 'right', held: boolean): boolean => {
      if (!held) {
        this.prevDir[key] = false;
        this.dirTimers[key] = 0;
        return false;
      }
      if (!this.prevDir[key]) {
        this.prevDir[key] = true;
        this.dirTimers[key] = MENU_REPEAT_INITIAL;
        return true;
      }
      this.dirTimers[key] -= dt;
      if (this.dirTimers[key] <= 0) {
        this.dirTimers[key] = MENU_REPEAT_INTERVAL;
        return true;
      }
      return false;
    };

    const menuActions: GamepadMenuActions = {
      up: stepDir('up', dirs.up),
      down: stepDir('down', dirs.down),
      left: stepDir('left', dirs.left),
      right: stepDir('right', dirs.right),
      confirm: edgeButtons[0],
      back: edgeButtons[1],
      pause: pausePressed,
    };

    return {
      connected,
      gameplayInput,
      pausePressed,
      menuActions,
    };
  }
}
