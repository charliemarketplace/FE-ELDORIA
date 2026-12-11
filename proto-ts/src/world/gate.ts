/**
 * When the field takes input. Pure state, no Phaser: WorldScene asks it before it steps, saves, opens
 * the menu or runs what a square does (exit, battle trigger).
 *
 * - The menu never opens in the middle of a step. A request during a step waits for the step to end;
 *   the square's exit or trigger runs first and wins over it.
 * - A step that ends while the field is paused runs its exit or trigger when the field resumes.
 * - From a map change until the new map is drawn, the field stays paused: resume() does nothing and
 *   the position is not saved, so a late tap cannot write the old map back.
 */
export class FieldGate {
  paused: boolean;
  moving = false;
  /** A map change is under way (fade out, then the scene restarts). */
  changing = false;
  private wantMenu = false;
  private arrivalPending = false;

  /** overlayOpen: a window or dialogue is already over the field (true after a map change under a window). */
  constructor(overlayOpen: boolean) {
    this.paused = overlayOpen;
  }

  pause(): void {
    this.paused = true;
    this.wantMenu = false;
  }

  /** Returns 'arrive' when a step ended during the pause and its square still has to run. */
  resume(): 'arrive' | null {
    if (this.changing) return null;
    this.paused = false;
    if (this.arrivalPending && !this.moving) {
      this.arrivalPending = false;
      return 'arrive';
    }
    return null;
  }

  get live(): boolean {
    return !this.paused && !this.changing;
  }

  /** A new step may start now. */
  canStep(): boolean {
    return this.live && !this.moving && !this.wantMenu;
  }

  startStep(): void {
    this.moving = true;
  }

  /** The step's tween ended. 'run': run the square (exit, trigger, menu, talk). 'wait': paused, run it on resume. */
  arrive(): 'run' | 'wait' {
    this.moving = false;
    if (!this.live) {
      if (!this.changing) this.arrivalPending = true;
      return 'wait';
    }
    return 'run';
  }

  /** The menu key or button. 'open': open it now. 'later': the step ends first. */
  requestMenu(): 'open' | 'later' | 'no' {
    if (!this.live) return 'no';
    if (this.moving) {
      this.wantMenu = true;
      return 'later';
    }
    return 'open';
  }

  /** True once, after a step, when a menu request waited for it. */
  takeMenu(): boolean {
    if (!this.wantMenu || !this.live || this.moving) return false;
    this.wantMenu = false;
    return true;
  }

  beginChange(): void {
    this.pause();
    this.changing = true;
    this.arrivalPending = false;
  }

  canSave(): boolean {
    return !this.changing;
  }
}
