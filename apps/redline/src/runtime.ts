// The subset of the staged kit runtime used by Redline's entry point.
export interface Logger {
  debug(...args: unknown[]): void;
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

export type SettingValue = string | number | boolean | Record<string, unknown>;

export interface Settings {
  values: Record<string, SettingValue>;
  get(
    key:
      | 'peakHold'
      | 'labMinTorque'
      | 'shiftBefore'
      | 'warmOil'
      | 'redline'
      | 'minShift'
      | 'shiftBand'
      | 'speedRate'
      | 'rpmScale',
  ): number;
  get(key: 'hud' | 'engine' | 'hudTorqueUnit' | 'hudTempUnit' | 'speedUnit' | 'theme'): string;
  get(key: string): SettingValue;
  set(key: string, value: SettingValue): void;
  item(key: string): { steps?: number[] } | undefined;
  onChange(callback: (key: string, value: SettingValue) => void): void;
}

export interface AppContext {
  app?: { startReason?: string };
  dataDir: string;
  signals: Signals;
  settings: Settings;
  log: Logger;
  ui: {
    isVisible(name: string): boolean;
    onVisible(fn: (name: string, visible: boolean) => void): void;
    onClick(name: string, fn: () => void): void;
    image(name: string, frame: unknown): Promise<void>;
  };
  display: { active(): boolean };
  theme(): Theme;
  canvas(width: number, height: number): ScreenCanvas;
  loop(name: string, fps: number, render: () => Promise<void>): void;
  onTab(fn: (index: number) => void): void;
  hideButton(name: string): void;
  settingsRow?(row: { label: string; value: string; open: () => unknown }): void;
}

export interface CarSample {
  rpm: number | null;
  speed: number | null;
  gear: number | null;
  stage?: string;
  gearFrom?: string;
  gearGuessed?: boolean;
  condition?: number;
  conditionKnown?: boolean;
  oil: number | null;
  coolant: number | null;
  demo: boolean;
}

export interface CarReader {
  data(): CarSample;
  gearSource: () => number | null;
  onSample(read: (sample: CarSample, time: number) => void, reset: () => void): void;
  setRedline(rpm: number): void;
}

export type Colour = string | number[];

export interface Theme {
  accent: string;
  bg: string;
  cold: string;
  crit: string;
  dim: string;
  text: string;
  tick: string;
  track: string;
  warn: string;
  hang?: string;
  sel?: string;
  ramp: string[];
  hotRamp?: string[];
}

export interface TextStyle {
  align?: string;
  font?: string;
  spacing?: number;
  literal?: boolean;
}

export interface ScreenCanvas {
  w: number;
  h: number;
  textScale: number;
  extra: number;
  clear(background: Colour): this;
  text(value: string, x: number, y: number, size: number, colour: Colour, opts?: TextStyle): number;
  textWidth(value: string, size: number, opts?: TextStyle): number;
  fillRect(x: number, y: number, w: number, h: number, colour: Colour): void;
  roundRect(x: number, y: number, w: number, h: number, radius: number, colour: Colour): void;
  strokeRoundRect(x: number, y: number, w: number, h: number, radius: number, width: number, colour: Colour): void;
  gradientRect(x: number, y: number, w: number, h: number, stops: [number, Colour][]): void;
  circle(x: number, y: number, radius: number, colour: Colour): void;
  arc(x: number, y: number, inner: number, outer: number, start: number, end: number, colour: Colour): void;
  line(x0: number, y0: number, x1: number, y1: number, width: number, colour: Colour): void;
  quad(points: number[][], colour: Colour): void;
  polyline(points: number[][], width: number, colour: Colour): void;
  blit(layer: ScreenLayer, x: number, y: number): void;
  target(x: number, y: number, w: number, h: number, run: () => unknown, key: string, radius?: number): void;
}

interface ScreenLayer {
  layerId: number;
  w: number;
  h: number;
}

interface ButtonOptions {
  key: string;
  primary?: boolean;
  busy?: boolean;
  confirm?: boolean;
  color?: Colour;
}

export interface Gauges {
  BOTTOM: number;
  isNum(value: unknown): value is number;
  clamp(value: number, min: number, max: number): number;
  hold(key: string, value: number | null, ms: number): number | null;
  fmt(value: number | null, decimals: number): string;
  layer(
    key: string,
    width: number,
    height: number,
    draw: (canvas: ScreenCanvas) => void,
    textScale?: number,
  ): ScreenLayer;
  panel(
    cv: ScreenCanvas,
    t: Theme,
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
  ): { x: number; y: number; w: number; h: number };
  button(
    cv: ScreenCanvas,
    t: Theme,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    run: () => unknown,
    opts: ButtonOptions,
  ): number;
  segment(
    cv: ScreenCanvas,
    t: Theme,
    x: number,
    y: number,
    w: number,
    h: number,
    items: (ButtonOptions & { label: string; on: boolean; run: () => unknown })[],
  ): void;
  chart(
    cv: ScreenCanvas,
    t: Theme,
    x: number,
    y: number,
    w: number,
    h: number,
    options: {
      xMin: number;
      xMax: number;
      xStep: number;
      xFmt: (v: number) => string;
      xUnit: string;
      yMin: number;
      yMax: number;
      yStep?: number;
      yUnit: string;
      padTop: number;
      series: { pts: number[][]; color: Colour; width: number }[];
      empty: string;
    },
  ): void;
  frame(cv: ScreenCanvas, t: Theme, tabs: string[], page: number, badges: (false | { text: string })[]): void;
  nameCase(name: string): string;
  onColour(colour: Colour): string;
}

interface SignalSubscription {
  available: boolean;
  error?: unknown;
  timer?: ReturnType<typeof setInterval>;
  shutdown(): void;
}

export interface Signals {
  watch(
    iface: string,
    instance: string,
    handlers: Record<string, (value: unknown) => void>,
    options: null,
  ): Promise<SignalSubscription>;
  proxy?: (iface: string, instance: string) => Promise<unknown>;
  call?: (proxy: unknown, method: string, query: unknown, timeout: number) => Promise<unknown>;
}
