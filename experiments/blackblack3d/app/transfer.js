import models from './blocks.js'
import {expand,records} from './unpack.js'

const assets=new URL('../assets/',import.meta.url)
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const fail=(code,cause)=>Object.assign(Error(code),{code,cause})
const hex=buf=>Array.from(new Uint8Array(buf),n=>n.toString(16).padStart(2,'0')).join('')

export function transfer(mobile,ui){
  const model=mobile?models.portable:models.watch
  const source={views:[],present:new Set()}
  const done=new Set(),active=new Set()
  let frozen=false,waiters=[]
  function state(){
    if(frozen||document.hidden||navigator.onLine===false){
      for(const c of active)c.abort()
    }else{
      for(const f of waiters.splice(0))f()
    }
    ui.connection(navigator.onLine===false)
  }
  for(const name of ['offline','online','pageshow','pagehide'])window.addEventListener(name,e=>{
    if(name==='pagehide'||name==='pageshow')frozen=name==='pagehide'
    state()
  })
  document.addEventListener('visibilitychange',state)
  document.addEventListener('freeze',()=>{frozen=true;state()})
  document.addEventListener('resume',()=>{frozen=false;state()})
  function ready(){
    if(!frozen&&!document.hidden&&navigator.onLine!==false)return Promise.resolve()
    ui.connection(navigator.onLine===false)
    return new Promise(resolve=>waiters.push(resolve))
  }
  async function request(path,read){
    let attempt=0
    while(true){
      await ready()
      const ctrl=new AbortController()
      active.add(ctrl)
      let timer,timeout=false
      const reset=()=>{
        clearTimeout(timer)
        timer=setTimeout(()=>{timeout=true;ctrl.abort()},30000)
      }
      reset()
      try{
        return await read(ctrl.signal,reset,attempt)
      }catch(e){
        if(ctrl.signal.aborted&&!timeout)continue
        if(++attempt>=3)throw e.code&&typeof e.code==='string'?e:fail(path?'MODEL':'NET',e)
      }finally{clearTimeout(timer);active.delete(ctrl)}
      await pause(attempt*480)
    }
  }
  let decodeMs=0
  let map
  async function mapping(){
    if(map)return map
    return request(null,async(signal,reset,attempt)=>{
      const response=await fetch(new URL('component-map.json',assets),{signal,cache:attempt?'reload':'default'})
      if(!response.ok)throw fail('NET')
      const doc=await response.json().catch(e=>{throw fail('MAP',e)})
      if(!doc.parts?.length||!doc.controls)throw fail('MAP')
      return map=doc
    })
  }
  async function block(item,update){
    const path=new URL(item.hash.slice(0,20)+'.bin',assets)
    const bytes=new Uint8Array(item.bytes)
    let pos=0
    await request(path,async(signal,reset,attempt)=>{
      const range=pos>0&&pos<bytes.length
      const headers=range?{Range:'bytes='+pos+'-'}:{}
      let r
      try{r=await fetch(path,{signal,headers,cache:attempt?'reload':'default'})}
      catch(e){throw fail('NET',e)}
      if(!r.ok){pos=0;throw fail('MODEL',r.status)}
      if(r.status===206){
        if(!range||r.headers.get('Content-Range')!=='bytes '+pos+'-'+(bytes.length-1)+'/'+bytes.length||r.headers.has('Content-Encoding')){
          pos=0;await r.body?.cancel();throw fail('DATA')
        }
      }else pos=0
      function append(part){
        if(pos+part.length>bytes.length){pos=0;throw fail('DATA')}
        bytes.set(part,pos);pos+=part.length;update(pos);reset()
      }
      reset()
      if(r.body?.getReader){
        const reader=r.body.getReader()
        for(;;){
          const {done,value}=await reader.read()
          if(done)break
          append(value)
        }
      }else append(new Uint8Array(await r.arrayBuffer()))
      if(pos!==bytes.length)throw fail('DATA')
      // Bytes yielded by Fetch are after HTTP decoding, including on gzip CDNs.
      if(globalThis.crypto?.subtle&&hex(await crypto.subtle.digest('SHA-256',bytes))!==item.hash){
        pos=0;throw fail('DATA')
      }
    })
    try{
      const start=performance.now()
      const decoded=await expand(bytes,item.raw)
      if(decoded.length!==item.raw)throw Error('length')
      records(decoded,source)
      decodeMs+=performance.now()-start
    }catch(e){throw fail('DATA',e)}
    done.add(item.hash)
  }
  async function phase(key){
    const rows=model[key],total=rows.reduce((s,r)=>s+r.bytes,0)
    const counts=rows.map(r=>done.has(r.hash)?r.bytes:0)
    let next=0,error
    const report=()=>ui.progress(key,counts.reduce((a,b)=>a+b,0),total)
    report()
    async function run(){
      while(!error&&next<rows.length){
        const i=next++,item=rows[i]
        if(done.has(item.hash))continue
        try{await block(item,n=>{counts[i]=n;report()})}
        catch(e){error=e}
      }
    }
    await Promise.all(Array.from({length:Math.min(4,rows.length)},run))
    if(error)throw error
    await ready()
    performance.mark(key+'-decoded')
    return source
  }
  return {phase,mapping,ready,source,get decodeMs(){return decodeMs}}
}
