/**
 * Sharp canvas on high-density screens.
 *
 * Phaser 3.90 draws one canvas pixel per game pixel, and the scenes lay out in game pixels that are about one CSS
 * pixel each. On a phone with 3 device pixels per CSS pixel the browser then stretches the canvas three times, so
 * text, figures, buttons and lines were soft (the "blurry" look the player saw).
 *
 * This keeps every scene in game pixels and gives the canvas more real pixels under them:
 * - the canvas reports the game size (canvas.width / height), but its drawing buffer is the game size times R;
 * - the WebGL context scales gl.viewport and gl.scissor by R while the screen (not an off-screen target) is bound,
 *   and reports the drawing buffer height divided by R, so Phaser's own scissor maths stays in game pixels;
 * - R = device pixels per CSS pixel times CSS pixels per game pixel (the FIT scale), so one canvas pixel is one
 *   device pixel. It is worked out again after every resize.
 * - Text is drawn at a higher resolution (see textResolution) and pixel-art textures use nearest filtering
 *   (see crispTexture), because both are bitmaps that WebGL would otherwise stretch.
 *
 * With the Canvas renderer (no WebGL) R stays 1 and nothing changes.
 */
import Phaser from 'phaser';

const MAX_R = 3;
/** The largest drawing buffer we ask for (about a 4K screen), so big desktop windows stay fast. */
const MAX_PIXELS = 8_300_000;

let R = 1;

/** Text bitmap resolution: enough for the canvas scale times a camera zoom of about 1.5. */
export function textResolution(): number {
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  return Math.min(3, Math.max(2, Math.ceil(dpr * 1.5)));
}

/** Nearest-neighbour filtering for a pixel-art texture, so its pixels stay square when scaled up. */
export function crispTexture(scene: Phaser.Scene, key: string): void {
  const tex = scene.textures.exists(key) ? scene.textures.get(key) : null;
  if (tex && !(tex as unknown as { __crisp?: boolean }).__crisp) {
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    (tex as unknown as { __crisp?: boolean }).__crisp = true;
  }
}

/**
 * Loaded pixel art that is drawn larger than its source (figure sheets, battle sprites, map tile atlases).
 * Their textures get nearest-neighbour filtering as soon as they load. Painted portraits are left smooth.
 */
export const CRISP_PREFIXES = ['sheet-', 'spr-', 'tiles'];

/** The canvas scale now in use (1 until the game has booted with WebGL). */
export function canvasScale(): number {
  return R;
}

/**
 * Make the canvas the game draws on. Pass it as `canvas` in the Phaser config and call attach(game) after
 * `new Phaser.Game`.
 */
export function hiDpiCanvas(): { canvas: HTMLCanvasElement; attach: (game: Phaser.Game) => void } {
  const canvas = document.createElement('canvas');
  const proto = HTMLCanvasElement.prototype;
  const wDesc = Object.getOwnPropertyDescriptor(proto, 'width')!;
  const hDesc = Object.getOwnPropertyDescriptor(proto, 'height')!;
  let logicalW = 300;
  let logicalH = 150;
  let webgl = false;
  let enabled = true;
  let screenBound = true;

  const applySize = (): void => {
    wDesc.set!.call(canvas, Math.max(1, Math.round(logicalW * R)));
    hDesc.set!.call(canvas, Math.max(1, Math.round(logicalH * R)));
  };
  Object.defineProperty(canvas, 'width', {
    configurable: true,
    get: () => logicalW,
    set: (v: number) => {
      logicalW = Number(v) || 0;
      applySize();
    },
  });
  Object.defineProperty(canvas, 'height', {
    configurable: true,
    get: () => logicalH,
    set: (v: number) => {
      logicalH = Number(v) || 0;
      applySize();
    },
  });

  const getContext = proto.getContext;
  canvas.getContext = function (this: HTMLCanvasElement, type: string, attrs?: unknown) {
    const ctx = (getContext as (t: string, a?: unknown) => RenderingContext | null).call(canvas, type, attrs);
    if (!ctx) return ctx;
    if (type === '2d') {
      enabled = false;
      R = 1;
      applySize();
      return ctx;
    }
    if ((type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') && !webgl) {
      webgl = true;
      const gl = ctx as WebGLRenderingContext;
      const viewport = gl.viewport.bind(gl);
      const scissor = gl.scissor.bind(gl);
      const bind = gl.bindFramebuffer.bind(gl);
      const r = (n: number): number => Math.round(n * R);
      gl.bindFramebuffer = (target: number, fb: WebGLFramebuffer | null) => {
        if (target === gl.FRAMEBUFFER) screenBound = fb === null;
        bind(target, fb);
      };
      gl.viewport = (x: number, y: number, w: number, h: number) => (screenBound ? viewport(r(x), r(y), r(w), r(h)) : viewport(x, y, w, h));
      gl.scissor = (x: number, y: number, w: number, h: number) => (screenBound ? scissor(r(x), r(y), r(w), r(h)) : scissor(x, y, w, h));
      const realH = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(gl), 'drawingBufferHeight');
      const realW = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(gl), 'drawingBufferWidth');
      if (realH?.get && realW?.get) {
        Object.defineProperty(gl, 'drawingBufferHeight', { configurable: true, get: () => Math.round((realH.get!.call(gl) as number) / R) });
        Object.defineProperty(gl, 'drawingBufferWidth', { configurable: true, get: () => Math.round((realW.get!.call(gl) as number) / R) });
      }
    }
    return ctx;
  } as typeof canvas.getContext;

  const attach = (game: Phaser.Game): void => {
    game.textures.on(Phaser.Textures.Events.ADD, (key: string, tex: Phaser.Textures.Texture) => {
      if (CRISP_PREFIXES.some((p) => key.startsWith(p))) tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    });
    const update = (): void => {
      if (!enabled || !webgl) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !logicalW || !logicalH) return;
      const dpr = window.devicePixelRatio || 1;
      let next = Math.min(MAX_R, Math.max(1, (dpr * rect.width) / logicalW));
      const room = Math.sqrt(MAX_PIXELS / (logicalW * logicalH));
      next = Math.max(1, Math.min(next, room));
      next = Math.round(next * 100) / 100;
      if (Math.abs(next - R) < 0.01) return;
      R = next;
      applySize();
      const renderer = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
      if (renderer && 'resize' in renderer) renderer.resize(logicalW, logicalH);
    };
    game.scale.on(Phaser.Scale.Events.RESIZE, () => requestAnimationFrame(update));
    game.events.once(Phaser.Core.Events.READY, update);
    window.addEventListener('resize', () => requestAnimationFrame(update));
    window.matchMedia?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`).addEventListener?.('change', update);
  };

  // Text: draw every text bitmap at textResolution() or more (the factory default is 1).
  const factory = Phaser.GameObjects.GameObjectFactory.prototype as unknown as {
    text: (x: number, y: number, t: string | string[], style?: Phaser.Types.GameObjects.Text.TextStyle) => Phaser.GameObjects.Text;
    __hidpi?: boolean;
  };
  if (!factory.__hidpi) {
    factory.__hidpi = true;
    const text = factory.text;
    factory.text = function (this: unknown, x, y, t, style) {
      const res = Math.max(style?.resolution ?? 0, textResolution());
      return text.call(this, x, y, t, { ...(style ?? {}), resolution: res });
    };
  }

  return { canvas, attach };
}
