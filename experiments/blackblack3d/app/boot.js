// Independent from Three.js so that lifecycle events and download feedback
// are live while the rendering modules are still in flight.
const $=id=>document.getElementById(id)
const mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1
const messages={
 NET:'网络连接失败', MODEL:'模型下载失败', DATA:'模型数据不完整', PARSE:'模型解析失败',
 MAP:'组件映射加载失败', SCENE:'材质或场景初始化失败', GL2:'WebGL 2 不可用',
 GPU:'图形上下文丢失', RUN:'运行异常', MODULE:'网页资源加载失败'
}
const cover=document.querySelector('#intro img'),detail=$('detail'),canvas=$('watch')
let lost=false,online=navigator.onLine!==false,finished=false,running=false,full=false
let source,app,restoreTimer,queued,stage='MODULE',errorCode='',requested=false
let status='Preparing the studio',amount='',percent=''
function paint(){
  const message=lost?'Restoring graphics':!online&&!full?'Waiting for network':status
  const text=errorCode?messages[errorCode]+' · '+errorCode:message
  if(!finished||lost||errorCode&&full){
    $('status').textContent=text
    $('amount').textContent=errorCode?'':amount
    $('percent').textContent=errorCode?'':percent
    $('bar').style.width=percent||'0%'
    $('retry').hidden=!errorCode
  }
  detail.hidden=!finished||full||lost
  if(!detail.hidden){
    $('deepLabel').textContent=errorCode?text:(requested?'Preparing movement':message)+' · '+amount+' '+percent
    $('deepRetry').hidden=!errorCode
    detail.classList.toggle('requested',requested||!!errorCode)
  }
}
function fail(code,e){
  if(errorCode)return
  errorCode=code;console.error(code,e)
  if(full||lost||!finished)document.body.classList.add('waiting')
  paint()
}
const ui={
  get full(){return full},
  get lost(){return lost},
  connection(down){online=!down;paint()},
  progress(key,got,total){
    observer?.disconnect()
    status=key==='case'?'Loading the timepiece':'Loading movement'
    const mb=n=>(n/1e6).toFixed(1)
    amount=mb(got)+' / '+mb(total)+' MB'
    percent=Math.floor(100*got/total)+'%'
    paint()
  },
  stage(label,code){
    stage=code;status=label;amount='';percent='100%';paint()
    performance.mark(label)
  },
  defer(fn){
    requested=true;if(fn)queued=fn;paint()
  },
  cancel(){queued=null;requested=false;paint()},
  fail
}
// HTTP compression makes script byte totals unknowable in advance.
// Report only completed responses until the model manifest is available.
let observer
if(globalThis.PerformanceObserver){
  observer=new PerformanceObserver(()=>{
    if(percent||finished||errorCode)return
    const n=performance.getEntriesByType('resource').reduce((sum,e)=>sum+e.encodedBodySize,0)
    if(n>0){amount=(n/1e6).toFixed(2)+' MB';paint()}
  })
  observer.observe({entryTypes:['resource']})
}
async function launch(){
  if(running)return
  running=true;errorCode='';paint()
  try{
    if(!source){
      const {transfer}=await import('./transfer.js')
      source=transfer(mobile,ui)
    }
    if(!app){
      stage='MODULE'
      // Give the hero and renderer modules the first bandwidth. Whichever
      // finishes first releases the block queue, even if the other stalls.
      const renderer=import('./main.js?v=31')
      const first=Promise.race([renderer,cover.decode?.()]).catch(()=>{})
      const results=await Promise.allSettled([renderer,source.mapping(),first.then(()=>source.phase('case'))])
      for(const r of results)if(r.status==='rejected')throw r.reason
      await source.ready()
      const [runtime,map,geometry]=results.map(r=>r.value)
      ui.stage('Assembling the timepiece','PARSE')
      await new Promise(resolve=>requestAnimationFrame(resolve))
      app=await runtime.start(geometry,map,ui)
      finished=true
    }
    stage='MODEL'
    await source.phase('movement')
    stage='SCENE'
    await app.complete(source.source.present)
    await source.ready()
    full=true
    performance.mark('watch-complete')
    paint()
    const fn=queued;queued=null
    fn?.()
  }catch(e){
    fail(Object.prototype.hasOwnProperty.call(messages,e?.code)?e.code:stage,e)
  }finally{running=false}
}
function retry(){
  if(!['DATA','NET','MODEL','MAP'].includes(errorCode))return location.reload()
  requested=false
  launch()
}
$('retry').onclick=$('deepRetry').onclick=retry
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();lost=true;app?.stop()
  document.body.classList.add('waiting')
  clearTimeout(restoreTimer)
  restoreTimer=setTimeout(()=>{if(lost)fail('GPU',Error('context lost'))},6500)
  paint()
})
canvas.addEventListener('webglcontextrestored',()=>{
  // Renderer recreates its internal caches in its own restored event listener.
  clearTimeout(restoreTimer)
  requestAnimationFrame(()=>{
    if(!app){lost=false;return fail('GPU',Error('interrupted startup'))}
    try{
      lost=false
      if(errorCode==='GPU')errorCode=''
      app.restore()
      document.body.classList.remove('waiting')
      paint()
    }catch(e){fail('GPU',e)}
  })
})
window.addEventListener('error',e=>{if(e.error)fail('RUN',e.error)})
window.addEventListener('unhandledrejection',e=>fail('RUN',e.reason))
launch()
