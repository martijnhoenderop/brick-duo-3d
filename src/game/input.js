/**
 * Dual Xbox Controller (Web Gamepad API) + Dual Keyboard Input Manager.
 * Supports simultaneous 2-player gameplay, independent character-select cursors,
 * menu navigation, and dual-rumble haptic feedback on Xbox controllers.
 */

const DEADZONE = 0.2;
const NAV_THRESHOLD = 0.55;
const NAV_REPEAT_INITIAL = 0.28;
const NAV_REPEAT_RATE = 0.14;

export class InputManager {
  constructor() {
    this.keys = new Set();
    this.prevKeys = new Set();
    this.swappedPads = false;
    this.onControllerChange = null;
    this.onAnyUserGesture = null;

    this.players = [this._createSlotState(), this._createSlotState()];
    this.connectedPads = [];

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      this.onAnyUserGesture?.();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });

    window.addEventListener('gamepadconnected', () => {
      this._refreshPadList();
      this.onAnyUserGesture?.();
    });
    window.addEventListener('gamepaddisconnected', () => {
      this._refreshPadList();
    });
  }

  _createSlotState() {
    return {
      moveX: 0,
      moveZ: 0,
      jump: false,
      dash: false,
      special: false,
      action: false,
      pause: false,
      back: false,
      justPressed: {
        jump: false,
        dash: false,
        special: false,
        action: false,
        pause: false,
        back: false,
        navLeft: false,
        navRight: false,
        navUp: false,
        navDown: false,
      },
      _prev: {
        jump: false,
        dash: false,
        special: false,
        action: false,
        pause: false,
        back: false,
      },
      _navDirX: 0,
      _navDirY: 0,
      _navTimerX: 0,
      _navTimerY: 0,
      gamepadIndex: null,
      gamepadId: null,
      hasGamepad: false,
    };
  }

  _getLiveGamepads() {
    if (!navigator.getGamepads) return [];
    const raw = navigator.getGamepads();
    const list = [];
    for (let i = 0; i < raw.length; i++) {
      const gp = raw[i];
      if (gp && gp.connected) list.push(gp);
    }
    return list;
  }

  _refreshPadList() {
    const pads = this._getLiveGamepads();
    const sig = pads.map((p) => `${p.index}:${p.id}`).join('|');
    const prevSig = this.connectedPads.map((p) => `${p.index}:${p.id}`).join('|');
    this.connectedPads = pads;
    if (sig !== prevSig) {
      this.onControllerChange?.(this.getControllerSummary());
    }
  }

  swapControllers() {
    this.swappedPads = !this.swappedPads;
    this.onControllerChange?.(this.getControllerSummary());
  }

  getControllerSummary() {
    const pads = this._getLiveGamepads();
    const ordered = this.swappedPads && pads.length >= 2 ? [pads[1], pads[0]] : pads;
    return [0, 1].map((slot) => {
      const gp = ordered[slot] || null;
      return {
        slot,
        connected: Boolean(gp),
        name: gp ? this._formatPadName(gp.id) : null,
        rawId: gp ? gp.id : null,
        index: gp ? gp.index : null,
      };
    });
  }

  _formatPadName(id = '') {
    const lower = id.toLowerCase();
    if (lower.includes('xbox') || lower.includes('xinput') || lower.includes('045e')) {
      return 'Xbox Controller';
    }
    if (lower.includes('dualsense') || lower.includes('dualshock') || lower.includes('054c')) {
      return 'PlayStation Controller';
    }
    if (lower.includes('pro controller') || lower.includes('nintendo')) {
      return 'Nintendo Controller';
    }
    return id.length > 22 ? `${id.slice(0, 20)}…` : id || 'Controller';
  }

  rumble(playerIndex, strong = 0.45, weak = 0.35, duration = 120) {
    const slot = this.players[playerIndex];
    if (!slot || slot.gamepadIndex === null || !navigator.getGamepads) return;
    const gp = navigator.getGamepads()[slot.gamepadIndex];
    if (!gp) return;
    try {
      const actuator = gp.vibrationActuator || (gp.hapticActuators && gp.hapticActuators[0]);
      if (actuator && typeof actuator.playEffect === 'function') {
        actuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration,
          weakMagnitude: Math.min(1, Math.max(0, weak)),
          strongMagnitude: Math.min(1, Math.max(0, strong)),
        });
      }
    } catch {
      // Ignore browsers that block rumble without recent gesture
    }
  }

  _readPadButton(gp, idx) {
    if (!gp || !gp.buttons || !gp.buttons[idx]) return false;
    const b = gp.buttons[idx];
    return Boolean(b.pressed || b.value > 0.45);
  }

  update(dt) {
    this._refreshPadList();
    const pads = this.connectedPads;
    const ordered = this.swappedPads && pads.length >= 2 ? [pads[1], pads[0]] : pads;

    for (let i = 0; i < 2; i++) {
      const slot = this.players[i];
      const gp = ordered[i] || null;
      slot.hasGamepad = Boolean(gp);
      slot.gamepadIndex = gp ? gp.index : null;
      slot.gamepadId = gp ? this._formatPadName(gp.id) : null;

      // Keyboard input for slot i
      let kx = 0;
      let kz = 0;
      let kJump = false;
      let kDash = false;
      let kSpecial = false;
      let kAction = false;
      let kPause = false;
      let kBack = false;

      if (i === 0) {
        if (this.keys.has('KeyA')) kx -= 1;
        if (this.keys.has('KeyD')) kx += 1;
        if (this.keys.has('KeyW')) kz -= 1;
        if (this.keys.has('KeyS')) kz += 1;
        kJump = this.keys.has('Space');
        kDash = this.keys.has('ShiftLeft') || this.keys.has('KeyE');
        kSpecial = this.keys.has('KeyF') || this.keys.has('KeyQ');
        kAction = this.keys.has('KeyR') || this.keys.has('KeyC');
        kPause = this.keys.has('Escape') || this.keys.has('KeyP');
        kBack = this.keys.has('Backspace') || this.keys.has('KeyB');
      } else {
        if (this.keys.has('ArrowLeft')) kx -= 1;
        if (this.keys.has('ArrowRight')) kx += 1;
        if (this.keys.has('ArrowUp')) kz -= 1;
        if (this.keys.has('ArrowDown')) kz += 1;
        kJump = this.keys.has('Enter') || this.keys.has('Numpad0');
        kDash = this.keys.has('ShiftRight') || this.keys.has('Slash') || this.keys.has('Numpad1');
        kSpecial = this.keys.has('Period') || this.keys.has('KeyM') || this.keys.has('Numpad2');
        kAction = this.keys.has('Comma') || this.keys.has('KeyN') || this.keys.has('Numpad3');
        kPause = this.keys.has('NumpadEnter');
        kBack = this.keys.has('Delete') || this.keys.has('Minus');
      }

      // Gamepad input (standard Xbox mapping: 0=A, 1=B, 2=X, 3=Y, 4=LB, 5=RB, 6=LT, 7=RT, 8=View, 9=Menu, 12-15=DPad)
      let gx = 0;
      let gz = 0;
      let gJump = false;
      let gDash = false;
      let gSpecial = false;
      let gAction = false;
      let gPause = false;
      let gBack = false;

      if (gp) {
        const ax0 = gp.axes[0] || 0;
        const ax1 = gp.axes[1] || 0;
        const mag = Math.hypot(ax0, ax1);
        if (mag > DEADZONE) {
          const scaled = Math.min(1, (mag - DEADZONE) / (1 - DEADZONE));
          gx = (ax0 / mag) * scaled;
          gz = (ax1 / mag) * scaled;
        }
        // D-Pad override
        if (this._readPadButton(gp, 14)) gx = -1;
        if (this._readPadButton(gp, 15)) gx = 1;
        if (this._readPadButton(gp, 12)) gz = -1;
        if (this._readPadButton(gp, 13)) gz = 1;

        gJump = this._readPadButton(gp, 0); // Xbox A
        gDash = this._readPadButton(gp, 1) || this._readPadButton(gp, 6); // Xbox B or LT
        gSpecial =
          this._readPadButton(gp, 2) ||
          this._readPadButton(gp, 5) ||
          this._readPadButton(gp, 7); // Xbox X / RB / RT
        gAction = this._readPadButton(gp, 3) || this._readPadButton(gp, 4); // Xbox Y / LB
        gPause = this._readPadButton(gp, 9); // Xbox Menu / Start
        gBack = this._readPadButton(gp, 1) || this._readPadButton(gp, 8); // Xbox B / View

        if (gJump || gDash || gSpecial || gAction || gPause || Math.abs(gx) > 0.5 || Math.abs(gz) > 0.5) {
          this.onAnyUserGesture?.();
        }
      }

      // Combine gamepad & keyboard
      let mx = Math.abs(gx) > 0.05 ? gx : kx;
      let mz = Math.abs(gz) > 0.05 ? gz : kz;
      const len = Math.hypot(mx, mz);
      if (len > 1) {
        mx /= len;
        mz /= len;
      }

      slot.moveX = mx;
      slot.moveZ = mz;

      const cur = {
        jump: kJump || gJump,
        dash: kDash || gDash,
        special: kSpecial || gSpecial,
        action: kAction || gAction,
        pause: kPause || gPause,
        back: kBack || gBack,
      };

      for (const k of Object.keys(cur)) {
        slot.justPressed[k] = cur[k] && !slot._prev[k];
        slot[k] = cur[k];
        slot._prev[k] = cur[k];
      }

      // Menu navigation discrete repeat
      const dirX = mx < -NAV_THRESHOLD ? -1 : mx > NAV_THRESHOLD ? 1 : 0;
      const dirY = mz < -NAV_THRESHOLD ? -1 : mz > NAV_THRESHOLD ? 1 : 0;

      slot.justPressed.navLeft = false;
      slot.justPressed.navRight = false;
      if (dirX !== 0) {
        if (dirX !== slot._navDirX) {
          slot.justPressed[dirX < 0 ? 'navLeft' : 'navRight'] = true;
          slot._navTimerX = NAV_REPEAT_INITIAL;
        } else {
          slot._navTimerX -= dt;
          if (slot._navTimerX <= 0) {
            slot.justPressed[dirX < 0 ? 'navLeft' : 'navRight'] = true;
            slot._navTimerX = NAV_REPEAT_RATE;
          }
        }
      } else {
        slot._navTimerX = 0;
      }
      slot._navDirX = dirX;

      slot.justPressed.navUp = false;
      slot.justPressed.navDown = false;
      if (dirY !== 0) {
        if (dirY !== slot._navDirY) {
          slot.justPressed[dirY < 0 ? 'navUp' : 'navDown'] = true;
          slot._navTimerY = NAV_REPEAT_INITIAL;
        } else {
          slot._navTimerY -= dt;
          if (slot._navTimerY <= 0) {
            slot.justPressed[dirY < 0 ? 'navUp' : 'navDown'] = true;
            slot._navTimerY = NAV_REPEAT_RATE;
          }
        }
      } else {
        slot._navTimerY = 0;
      }
      slot._navDirY = dirY;
    }

    this.prevKeys = new Set(this.keys);
  }
}
