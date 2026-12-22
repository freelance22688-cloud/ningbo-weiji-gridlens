import anchor from './anchor.mjs'
import { frame } from './shared.mjs'
export const stamp = (ms) => new Date(ms + 28800000).toISOString().slice(0,19).replace('T',' ')
export function position(ms) {
  const { first, period, duration, step, base } = anchor
  const offset = ms - first
  const count = Math.max(0, Math.floor(offset / period) + 1)
  const active = count > 0 && (offset % period) < duration
  const tick = Math.max(1, base * 32 + 32 + Math.floor(offset / step))
  return {count, active, tick}
}
export function sample(ms) {
  const {tick, count, active} = position(ms)
  return { ...frame(ms, tick, active), count, active }
}
export function batch(now) {
  const start = Math.floor((now-anchor.first)/anchor.step)*anchor.step+anchor.first
  return {anchor, start, frames: Array.from({length: 40}, (_,i) => sample(start+i*anchor.step))}
}
