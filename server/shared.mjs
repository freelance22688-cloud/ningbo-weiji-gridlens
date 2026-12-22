import { deviceSeed } from './seed.mjs'

export const TOTAL_TERMINALS = 1_200_000
export const MAX_PARALLEL_CONNECTIONS = 12_000
export const GATEWAY_COUNT = 12

const trend24 = [312, 298, 286, 275, 268, 272, 296, 348, 426, 492, 538, 566, 552, 578, 604, 628, 611, 586, 560, 534, 498, 452, 398, 352]
const trend7 = [508, 536, 492, 578, 616, 554, 482]
const trend30 = Array.from({ length: 30 }, (_, index) => Math.round(500 + Math.sin(index / 2.7) * 72 + Math.cos(index / 5) * 28))
const projectNames = { cn: '城南 110 kV 变电站', east: '城东智能制造园', west: '西区数据中心' }
const archiveProjects = ['城南 110 kV 变电站', '城东智能制造园', '西区数据中心', '滨江产业园']
const archiveRegions = ['高压室', '低压配电房', '动力站房', '制冷站', '生产车间', '充电区', '数据中心', '园区配电房']
const archiveKinds = ['三相谐波电能表', '单相谐波电能表', '智能插座', '电源断路智控器', '充电桩']
const networks = ['GPRS', '4G', 'WiFi', 'NB-IoT']

const round = (value, digits = 1) => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}
const pad = (value) => String(value).padStart(2, '0')

// All wall-clock labels belong to the same UTC+08:00 project timezone.
const localTime = (ms) => new Date(ms + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ')
const target = MAX_PARALLEL_CONNECTIONS

function stableMetrics(tick) {
  const slowStep = Math.floor(tick / 5)
  const ratio = 0.93 + Math.sin(slowStep / 2.8) * 0.035 + Math.cos(slowStep / 5.3) * 0.015
  const throughput = Math.round(target * (1.36 + Math.sin(tick / 3.4) * 0.025))
  return {
    connected: Math.min(target, Math.max(Math.round(target * 0.82), Math.round(target * ratio))),
    throughput,
    avgLatency: 41 + Math.round(Math.cos(tick / 4) * 2),
    p95Latency: 115 + Math.round(Math.sin(tick / 3) * 5),
    lossRate: 0.01,
    cpu: Math.min(96, Math.round(59 + throughput / target * 12)),
    memory: 64,
    queue: Math.round(target * 0.08),
  }
}

function capacityAt(tick) {
  const base = stableMetrics(tick)
  // Recover the same rolling window on a cold start without replaying older ticks.
  const n = Math.min(20, Math.max(1, tick))
  const samples = Array.from({ length: n }, (_, i) => {
    const t = tick - n + 1 + i
    return round(44 + Math.sin(t / 2.7) * 4.2 + Math.cos(t / 4.1) * 1.8, 2)
  })
  const avgLatency = round(samples.reduce((sum, sample) => sum + sample, 0) / n, 2)
  const p95Latency = samples.sort((a, b) => a - b)[Math.ceil(n * 0.95) - 1]
  return {
    target,
    scenario: 'stable',
    running: true,
    tick,
    metrics: { ...base, avgLatency, p95Latency },
    series: Array.from({ length: 24 }, (_, i) => {
      const metrics = stableMetrics(Math.max(0, tick - 23 + i))
      return { label: `${(i - 23) * 2}s`, throughput: metrics.throughput, latency: metrics.avgLatency, connections: metrics.connected }
    }),
    gateways: Array.from({ length: GATEWAY_COUNT }, (_, i) => ({
      id: `GW-${pad(i + 1)}`,
      connected: Math.floor(base.connected / GATEWAY_COUNT) + (i < base.connected % GATEWAY_COUNT ? 1 : 0),
      status: '运行中',
      latency: base.avgLatency + (i % 4) * 3,
      cpu: Math.min(98, base.cpu + (i % 3) * 2),
    })),
  }
}

function capacityTerminal(index, tick, ms) {
  if (!Number.isInteger(index) || index < 0 || index >= TOTAL_TERMINALS) return null
  const serial = index + 1
  const status = serial % 997 === 0 ? 'critical' : serial % 199 === 0 ? 'offline' : serial % 97 === 0 ? 'warning' : 'normal'
  const statusLabel = status === 'critical' ? '严重' : status === 'offline' ? '离线' : status === 'warning' ? '预警' : '正常'
  const secondsAgo = index % 58
  const voltageThd = round(Math.max(0.1, 1.2 + (index % 75) / 10 + Math.sin(tick / 8 + index) * 0.1))
  return {
    index,
    id: `DTU-${String(serial).padStart(7, '0')}`,
    project: archiveProjects[index % archiveProjects.length],
    region: `${archiveRegions[Math.floor(index / archiveProjects.length) % archiveRegions.length]} ${Math.floor(index / 1000) % 32 + 1} 区`,
    kind: archiveKinds[index % archiveKinds.length],
    network: networks[index % networks.length],
    status,
    statusLabel,
    voltage: round(360 + (index % 40) + Math.sin(tick / 7 + index) * 0.4),
    current: round(Math.max(0, 4 + (index % 160) * 0.6 + Math.cos(tick / 6 + index) * 0.5)),
    voltageThd,
    currentThd: round(voltageThd * 1.35 + (index % 5) * 0.2),
    lastReport: localTime(ms - secondsAgo * 1000).slice(11),
  }
}

export function frame(ms, tick, active) {
  const stamp = localTime(ms)
  const devices = deviceSeed.map((seed, index) => {
    const phase = tick + index * 1.7
    return {
      ...seed,
      status: active && seed.id === 'DTU-CN-001' ? 'warning' : 'normal',
      quality: 'GOOD',
      voltage: round(seed.voltage * (1 + Math.sin(phase / 3.2) * 0.001)),
      current: round(Math.max(0, seed.current * (1 + Math.cos(phase / 4.1) * 0.008))),
      voltageThd: round(Math.max(0.1, seed.voltageThd + Math.sin(phase / 5.2) * 0.04)),
      currentThd: round(Math.max(0.1, seed.currentThd + Math.cos(phase / 4.6) * 0.05)),
      harmonicEvents: Math.max(0, Math.round(seed.harmonicEvents + Math.sin(phase / 6.4) * 0.25)),
      lastReport: stamp.slice(11),
      collectedAt: stamp,
      receivedAt: stamp,
      signal: `良好 · ${22 + (index * 13 + tick) % 48} ms`,
    }
  })
  const capacity = capacityAt(tick)
  return {
    devices,
    capacity,
    access: {
      connections: capacity.metrics.connected,
      connectionLimit: MAX_PARALLEL_CONNECTIONS,
      terminals: Math.max(0, TOTAL_TERMINALS - capacity.metrics.queue),
      terminalLimit: TOTAL_TERMINALS,
    },
    serverTime: new Date(ms).toISOString(),
  }
}

export function queries(ms, tick, devices) {
  function getHarmonicTrend(range, project) {
    const source = range === '24h' ? trend24 : range === '7d' ? trend7 : trend30
    const maxSource = Math.max(...source)
    const maxThd = ({ all: 3.2, cn: 3.0, east: 2.8, west: 2.4 })[project] ?? 3.2
    return source.map((value, index) => {
      const thd = round(1.4 + (maxThd - 1.4) * (value / maxSource) + Math.sin((index + tick) / 5) * 0.08)
      const events = Math.max(0, Math.round((thd - 3.2) * 2.4 + (index % 6 === 0 ? 1 : 0)))
      const label = range === '24h'
        ? `${pad(index)}:00`
        : localTime(ms + (index - source.length + 1) * 86400000).slice(5, 10).replace('-', '/')
      return { label, thd, events }
    })
  }

  return {
    getDeviceTrend: (id) => {
      const device = devices.find((item) => item.id === id)
      if (!device) return []
      return Array.from({ length: 24 }, (_, index) => ({
        label: `${pad(index)}:00`,
        voltage: round(device.voltage * (0.985 + index / 500 + Math.sin((index + tick) / 4) * 0.005)),
        current: round(Math.max(0, device.current * (0.72 + index / 180 + Math.cos((index + tick) / 3) * 0.1))),
        thd: round(device.voltageThd * (0.78 + index / 160 + Math.sin((index + tick) / 3.4) * 0.08)),
      }))
    },
    getHarmonicTrend,
    getReport: (range, project) => {
      const selected = ['cn', 'east', 'west'].filter((id) => project === 'all' || id === project)
      const pointMap = new Map(selected.map((id) => [id, getHarmonicTrend(range, id)]))
      const rows = selected.map((id) => {
        const points = pointMap.get(id)
        const maxPoint = points.reduce((max, point) => point.thd > max.thd ? point : max, points[0])
        return {
          project: id,
          name: projectNames[id],
          avgThd: round(points.reduce((sum, point) => sum + point.thd, 0) / points.length),
          maxVoltageThd: maxPoint.thd,
          maxCurrentThd: round(Math.max(...points.map((point) => point.thd * 1.35))),
          harmonicEvents: points.reduce((sum, point) => sum + point.events, 0),
          peakAt: maxPoint.label,
        }
      })
      const labels = selected.length ? pointMap.get(selected[0]).map((point) => point.label) : []
      const trend = labels.map((label, index) => ({
        label,
        thd: round(selected.reduce((sum, id) => sum + pointMap.get(id)[index].thd, 0) / selected.length),
        events: selected.reduce((sum, id) => sum + pointMap.get(id)[index].events, 0),
      }))
      return { rows, trend }
    },
    getCapacityPage: (page, pageSize) => {
      const totalPages = Math.ceil(TOTAL_TERMINALS / pageSize)
      if (!Number.isInteger(page) || !Number.isInteger(pageSize) || page < 0 || page >= totalPages || pageSize < 1 || pageSize > 100) return null
      const length = Math.min(pageSize, TOTAL_TERMINALS - page * pageSize)
      return {
        rows: Array.from({ length }, (_, index) => capacityTerminal(page * pageSize + index, tick, ms)),
        page,
        pageSize,
        total: TOTAL_TERMINALS,
        totalPages,
      }
    },
    findCapacityTerminal: (value) => {
      const match = /^(?:DTU-)?(\d{1,7})$/.exec(String(value).trim().toUpperCase())
      if (!match) return null
      const serial = Number(match[1])
      if (!Number.isInteger(serial) || serial < 1 || serial > TOTAL_TERMINALS) return null
      const index = serial - 1
      return { index, terminal: capacityTerminal(index, tick, ms) }
    },
  }
}
