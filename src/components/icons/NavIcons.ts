// Navigation icons drawn in the Wootility-like outline style: 24 px grid, 1.6 px round strokes.
// These are original drawings with the same visual language, not copies of Wootility assets.
import { defineComponent, h, type VNode } from 'vue';

const icon = (name: string, draw: () => VNode[]) => defineComponent({
  name,
  inheritAttrs: false,
  props: {
    size: { type: [Number, String], default: 24 },
    strokeWidth: { type: [Number, String], default: 1.6 },
  },
  setup(props, { attrs }) {
    return () => h('svg', {
      xmlns: 'http://www.w3.org/2000/svg',
      viewBox: '0 0 24 24',
      width: props.size,
      height: props.size,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': props.strokeWidth,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      ...attrs,
    }, draw());
  },
});

const cap = (x: number, y: number, w: number, ht: number, r = 0.7) =>
  h('rect', { x, y, width: w, height: ht, rx: r, fill: 'currentColor', stroke: 'none' });

export const NavQuick = icon('NavQuick', () => [
  h('rect', { x: 2.8, y: 5.8, width: 18.4, height: 12.4, rx: 2.5 }),
  cap(5.8, 8.3, 2.9, 2.2),
  cap(10.55, 8.3, 2.9, 2.2),
  cap(15.3, 8.3, 2.9, 2.2),
  cap(5.8, 13.3, 6.8, 2.2),
  cap(15.3, 13.3, 2.9, 2.2),
]);

export const NavProfiles = icon('NavProfiles', () => [
  h('rect', { x: 3.5, y: 3.5, width: 7, height: 7, rx: 1.8 }),
  h('rect', { x: 13.5, y: 3.5, width: 7, height: 7, rx: 1.8 }),
  h('rect', { x: 3.5, y: 13.5, width: 7, height: 7, rx: 1.8 }),
  h('path', { d: 'M17 13.5v7M13.5 17h7' }),
]);

export const NavActuation = icon('NavActuation', () => [
  h('path', { d: 'M4 4.2h16M4 19.8h16' }),
  h('path', { d: 'M12 6.8v10.4' }),
  h('path', { d: 'M9.3 9.3 12 6.8l2.7 2.5M9.3 14.7 12 17.2l2.7-2.5' }),
]);

export const NavRapid = icon('NavRapid', () => [
  h('path', { d: 'M8 17.5V9.5c0-1.2.9-2.2 2-2.2s2 1 2 2.2v8c0 1.2.9 2.2 2 2.2s2-1 2-2.2V8' }),
  h('path', { d: 'M6 20.5h12' }),
]);

export const NavRgb = icon('NavRgb', () => [
  h('circle', { cx: 12, cy: 12.2, r: 2.3 }),
  h('path', { d: 'M12 3.5v2.1M5.7 6.2l1.5 1.5M18.3 6.2l-1.5 1.5M3.5 12.2h2.1M18.4 12.2h2.1M6.2 18.7h11.6' }),
]);

export const NavRemap = icon('NavRemap', () => [
  h('path', { d: 'M6.5 4.8h11l3.2 4.2v9.5a2.3 2.3 0 0 1-2.3 2.3H5.6a2.3 2.3 0 0 1-2.3-2.3V9Z' }),
  h('path', { d: 'M5.4 9h14.6M9 13.2h6' }),
]);

export const NavAdvanced = icon('NavAdvanced', () => [
  h('rect', { x: 3.6, y: 3.6, width: 16.8, height: 16.8, rx: 3.2 }),
  h('path', { d: 'M13.1 7.4 9.3 12.5h2.8l-1.2 4.1 3.8-5.1h-2.8Z', fill: 'currentColor', stroke: 'none' }),
]);

export const NavGamepad = icon('NavGamepad', () => [
  h('path', { d: 'M7.8 7.8h8.4a4.6 4.6 0 0 1 4.5 3.7l.7 3.4a2.9 2.9 0 0 1-5 2.5l-1.4-1.4H8.9l-1.4 1.4a2.9 2.9 0 0 1-5-2.5l.7-3.4a4.6 4.6 0 0 1 4.6-3.7Z' }),
  h('path', { d: 'M7.6 10.8v2.8M6.2 12.2H9' }),
  h('circle', { cx: 15.6, cy: 11.4, r: 0.7, fill: 'currentColor', stroke: 'none' }),
  h('circle', { cx: 17.8, cy: 13.4, r: 0.7, fill: 'currentColor', stroke: 'none' }),
]);

export const NavCalibration = icon('NavCalibration', () => [
  h('circle', { cx: 12, cy: 12, r: 7.4 }),
  h('circle', { cx: 12, cy: 12, r: 1.5, fill: 'currentColor', stroke: 'none' }),
  h('path', { d: 'M12 2.6v3.4M12 18v3.4M2.6 12h3.4M18 12h3.4' }),
]);

export const NavTest = icon('NavTest', () => [
  h('path', { d: 'M3 12h3.6l2.3-6.2 5.2 12.4 2.3-6.2H21' }),
]);

export const NavMacro = icon('NavMacro', () => [
  h('path', { d: 'M9 6h11M9 12h11M9 18h11' }),
  h('circle', { cx: 4.6, cy: 6, r: 1.1, fill: 'currentColor', stroke: 'none' }),
  h('circle', { cx: 4.6, cy: 12, r: 1.1, fill: 'currentColor', stroke: 'none' }),
  h('circle', { cx: 4.6, cy: 18, r: 1.1, fill: 'currentColor', stroke: 'none' }),
]);

export const NavTyping = icon('NavTyping', () => [
  h('path', { d: 'M9 4H7.6A1.6 1.6 0 0 0 6 5.6v12.8A1.6 1.6 0 0 0 7.6 20H9M15 4h1.4A1.6 1.6 0 0 1 18 5.6v12.8a1.6 1.6 0 0 1-1.6 1.6H15M10 12h4' }),
]);

export const NavFirmware = icon('NavFirmware', () => [
  h('rect', { x: 7, y: 7, width: 10, height: 10, rx: 2 }),
  h('path', { d: 'M9.4 3.4v3.6M14.6 3.4v3.6M9.4 17v3.6M14.6 17v3.6M3.4 9.4h3.6M3.4 14.6h3.6M17 9.4h3.6M17 14.6h3.6' }),
  h('rect', { x: 10, y: 10, width: 4, height: 4, rx: 1, fill: 'currentColor', stroke: 'none' }),
]);

export const NavDiagnostics = icon('NavDiagnostics', () => [
  h('circle', { cx: 12, cy: 12, r: 8.3 }),
  h('path', { d: 'M7.2 12h2.8l1.4-3.2 2.4 6.4 1.4-3.2h1.6' }),
]);

export const NavSwitch = icon('NavSwitch', () => [
  h('path', { d: 'M7.6 3.6h8.8l1.8 2.8v12.8a2.2 2.2 0 0 1-2.2 2.2H8a2.2 2.2 0 0 1-2.2-2.2V6.4Z' }),
  h('path', { d: 'M7.6 6.4h8.8' }),
  h('rect', { x: 9.8, y: 10, width: 4.4, height: 6.4, rx: 1 }),
]);

// Advanced Keys feature icons: the same outline family, one pictogram per binding type.
export const AdvDks = icon('AdvDks', () => [
  h('path', { d: 'M7.5 3.5h9M7.5 20.5h9' }),
  h('path', { d: 'M12 6v12' }),
  h('circle', { cx: 12, cy: 7.5, r: 1.3, fill: 'currentColor', stroke: 'none' }),
  h('circle', { cx: 12, cy: 11, r: 1.3 }),
  h('circle', { cx: 12, cy: 14.5, r: 1.3, fill: 'currentColor', stroke: 'none' }),
  h('circle', { cx: 12, cy: 18, r: 1.3 }),
]);

export const AdvMpt = icon('AdvMpt', () => [
  h('rect', { x: 4.5, y: 3.5, width: 15, height: 17, rx: 3 }),
  h('path', { d: 'M8 8.5h8M8 12h8M8 15.5h8' }),
]);

export const AdvSocd = icon('AdvSocd', () => [
  h('rect', { x: 3, y: 6.5, width: 6, height: 11, rx: 1.8 }),
  h('rect', { x: 15, y: 6.5, width: 6, height: 11, rx: 1.8 }),
  h('path', { d: 'M9.5 12h5M9.5 12l1.8-1.8M9.5 12l1.8 1.8M14.5 12l-1.8-1.8M14.5 12l-1.8 1.8' }),
]);

export const AdvRs = icon('AdvRs', () => [
  h('rect', { x: 3.5, y: 5, width: 6, height: 12, rx: 1.8 }),
  h('rect', { x: 14.5, y: 8.5, width: 6, height: 8.5, rx: 1.8 }),
  h('path', { d: 'M12.8 3.2 11 7.6h2.2L11.8 11l3.4-4.6h-2.2l1.2-3.2Z', fill: 'currentColor', stroke: 'none' }),
]);

export const AdvMt = icon('AdvMt', () => [
  h('rect', { x: 4.5, y: 12, width: 15, height: 8, rx: 2.2 }),
  h('path', { d: 'M9.5 12V7.5M9.5 7.5 7.8 9.2M9.5 7.5l1.7 1.7' }),
  h('path', { d: 'M14.5 12V4.5M14.5 4.5l-1.7 1.7M14.5 4.5l1.7 1.7' }),
]);

export const AdvTgl = icon('AdvTgl', () => [
  h('rect', { x: 4.5, y: 4.5, width: 15, height: 15, rx: 3 }),
  h('rect', { x: 7.5, y: 9.5, width: 9, height: 5, rx: 2.5 }),
  h('circle', { cx: 13.8, cy: 12, r: 1.7, fill: 'currentColor', stroke: 'none' }),
]);

export const AdvEnd = icon('AdvEnd', () => [
  h('path', { d: 'M18.5 4.5v15' }),
  h('path', { d: 'M4.5 12h10M11.5 8.8l3.2 3.2-3.2 3.2' }),
]);
