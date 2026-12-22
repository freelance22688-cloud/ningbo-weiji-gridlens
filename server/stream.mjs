import {sample} from './timeline.mjs'
import anchor from './anchor.mjs'
export const hour=3600000
export const slots=hour/anchor.step
const stride=128
const header=16
export const keyOf=ms=>Math.floor((ms-anchor.first)/hour)
export const pathOf=key=>'stream/'+anchor.first+'-'+key+'.bin'
export function encode(key){
  const data=new DataView(new ArrayBuffer(header+slots*stride))
  data.setFloat64(0,anchor.first)
  data.setInt32(8,key)
  data.setUint32(12,anchor.base)
  for(let i=0;i<slots;i++){
    const ms=anchor.first+hour*key+anchor.step*i
    const row=sample(ms)
    const offset=header+i*stride
    data.setUint32(offset,row.count)
    data.setUint16(offset+4,Number(row.active))
    const {metrics:m}=row.capacity
    let p=offset+6
    for(const value of [m.connected,m.throughput,m.avgLatency*100,m.p95Latency*100,m.queue]){
      data.setUint16(p,Math.round(value))
      p+=2
    }
    for(const d of row.devices){
      for(const value of [d.voltage,d.current,d.voltageThd,d.currentThd]){
        data.setUint16(p,Math.round(value*10))
        p+=2
      }
    }
    if(p!==offset+stride)throw Error('Invalid device count')
  }
  return data
}
export function validate(data,key){
  return data.byteLength===header+slots*stride && data.getFloat64(0)===anchor.first
    && data.getInt32(8)===key && data.getUint32(12)===anchor.base
}
export function decode(data,ms){
  const key=keyOf(ms)
  if(!validate(data,key))throw Error('时间序列版本不一致')
  const index=Math.floor((ms-anchor.first-hour*key)/anchor.step)
  const offset=header+index*stride
  const result=sample(ms)
  result.count=data.getUint32(offset)
  result.active=Boolean(data.getUint16(offset+4))
  const metrics=result.capacity.metrics
  metrics.connected=data.getUint16(offset+6)
  metrics.throughput=data.getUint16(offset+8)
  metrics.avgLatency=data.getUint16(offset+10)/100
  metrics.p95Latency=data.getUint16(offset+12)/100
  metrics.queue=data.getUint16(offset+14)
  result.access.connections=metrics.connected
  result.access.terminals=result.access.terminalLimit-metrics.queue
  let p=offset+16
  for(const device of result.devices){
    device.voltage=data.getUint16(p)/10
    device.current=data.getUint16(p+2)/10
    device.voltageThd=data.getUint16(p+4)/10
    device.currentThd=data.getUint16(p+6)/10
    p+=8
  }
  return result
}
