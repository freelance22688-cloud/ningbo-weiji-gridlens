import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {deepStrictEqual} from 'node:assert'
import {encode, decode, keyOf, pathOf,hour} from './stream.mjs'
import anchor from './anchor.mjs'
import {sample} from './timeline.mjs'
const dest=process.argv[2]||'site'
mkdirSync(join(dest,'stream'),{recursive:true})
const now=Date.now()
const from=keyOf(now)-2,to=from+98
for(let key=from;key<to;key++){
  const data=encode(key)
  for(const delta of [0,12000,900000,3598000]){
    const t=anchor.first+key*hour+delta
    deepStrictEqual(decode(data,t),sample(t))
  }
  writeFileSync(join(dest,pathOf(key)),data)
}
const manifest={anchor,from,to,builtAt:new Date(now).toISOString()}
writeFileSync(join(dest,'stream/index.json'),JSON.stringify(manifest))
console.log(manifest)
