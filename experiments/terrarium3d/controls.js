const $=s=>document.querySelector(s)
const icons={
 pause:'M8 5v14M16 5v14',play:'M6 4v16l13-8Z',bolt:'m14 2-11 12h8l-1 8 11-13h-9Z',
 cinema:'M3 6h12v12H3ZM15 10l6-3v10l-6-3Z',capture:'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 view:'M3 9V5q0-2 2-2h4M15 3h4q2 0 2 2v4M21 15v4q0 2-2 2h-4M9 21H5q-2 0-2-2v-4 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 down:'m5 9 7 7 7-7',close:'M5 5l14 14M19 5 5 19',
 mute:'M3 9v6h4l5 4V5L7 9ZM16 10l5 5m-5 0 5-5',volume:'M3 9v6h4l5 4V5L7 9ZM16 9q3 3 0 6m3-9q6 6 0 12',
 settings:'M3 6h4m4 0h10M3 18h4m4 0h10M3 12h11m4 0h3M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 full:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
 hide:'M2 12Q12-3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 reset:'M4 11a8 8 0 1 1 1.5 6M4 5v6h6',rotate:'M5 17C-2 14 2 8 12 8s14 6 6 9l-5 1m4-4-4 4 5 2M12 3v9',
 Clear:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 Mist:'M4 8h13m-9 4h13M3 16h12m4 0h1M3 12h1',
 Rain:'M6 14a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1 1 7M10 13l-2 5m7-5-3 8m6-4-1 3',
 Thunderstorm:'M6 15a4.5 4.5 0 1 1 0-9 6 6 0 0 1 11 1 4 4 0 0 1 1 8M14 10l-5 6h5l-4 6',
 Night:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z'
}
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
export function bind(a){
 const g=a.goal,drawer=$('#drawer')
 const btn=(parent,id,label,ic,action,caption='')=>{
  const el=document.createElement('button');el.id=id;el.title=label;el.setAttribute('aria-label',label);el.innerHTML=icon(ic)+(caption?'<span>'+caption+'</span>':'');el.onclick=action;$(parent).append(el);return el
 }
 for(const el of document.querySelectorAll('i[data-icon]'))el.innerHTML=icon(el.dataset.icon)
 const cam=$('#camera')
 for(const v of ['Showcase','Front','Maple','Leaf Macro','Roots','Waterfall','Water Impact','Pond','Underwater','Glass','Overhead'])cam.add(new Option(v,v))
 cam.value='Showcase';cam.onchange=()=>a.shot(cam.value)
 const states=['Clear','Mist','Rain','Thunderstorm','Night']
 for(const k of states)btn('#weather',k,k,k,()=>a.weather(k),k)
 const sound=btn('#actions','audio','环境声音','mute',async()=>{
  try{await a.sound.enable(!g.sound);g.sound=!g.sound;sync()}catch(e){$('#toast').textContent='声音未能启动，请再次点击'}
 })
 const photo=$('#photography')
 const pause=btn('#time','pause','Pause / Resume · 空格','pause',a.pause)
 $('#time').insertAdjacentHTML('beforeend','<label id="rate"><select id="speed" aria-label="Simulation Speed"></select>'+icon('down')+'</label>')
 for(const x of [1,.5,.25,.1,0])$('#speed').add(new Option(x?x+'×':'暂停',x))
 $('#speed').onchange=e=>a.speedTo(+e.target.value)
 const bolt=btn('#time','trigger','Trigger Lightning · L','bolt',()=>a.strike())
 const cin=btn('#time','cinematic','Cinematic Mode · C','cinema',()=>{drawer.hidden=photo.hidden=true;a.cine.toggle()})
 $('#exit').onclick=()=>a.cine.toggle(false)
 const capture=btn('#time','capture','Capture · P','capture',()=>{drawer.hidden=true;photo.hidden=!photo.hidden;sync()})
 $('#shut').onclick=()=>{photo.hidden=true;sync()}
 $('#save').onclick=()=>{
  try{a.capture(+$('#pixels').value);photo.hidden=true;sync()}
  catch(e){$('#toast').textContent=e.message+'，请减小输出尺寸';setTimeout(()=>$('#toast').textContent='',3600)}
 }
 a.onFrame=()=>{
  const blocked=!g.lightning||!g.power||!a.speed||a.bolt.stats().remaining>0
  if(bolt.disabled!==blocked)bolt.disabled=blocked
 }
 const settings=btn('#actions','settings','环境调节','settings',()=>{photo.hidden=true;drawer.hidden=!drawer.hidden;sync()})
 const full=btn('#actions','full','全屏 · F','full',async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen()
  else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()
  else document.body.classList.toggle('hidden')}catch{document.body.classList.toggle('hidden')}
 })
 const rotate=btn('#nav','rotate','自动旋转','rotate',()=>{g.rotate=!g.rotate;sync()})
 btn('#nav','home','机位复位','reset',()=>{g.rotate=false;a.shot('Showcase');sync()})
 $('#hide').onclick=()=>document.body.classList.toggle('hidden')
 $('#close').onclick=()=>{drawer.hidden=true;sync()}
 $('#canvas').addEventListener('pointerdown',()=>{drawer.hidden=photo.hidden=true;sync()})
 document.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||/input|select/i.test(e.target.tagName))return
  if(e.repeat)return
  if(e.code==='Space'){e.preventDefault();a.pause()}
  if(e.key.toLowerCase()==='l')bolt.click()
  if(e.key.toLowerCase()==='c')cin.click()
  if(e.key.toLowerCase()==='p')$('#save').click()
  if(e.key.toLowerCase()==='h')$('#hide').click()
  if(e.key.toLowerCase()==='f')full.click()
  if(e.key==='Escape'){if(a.cine.on)a.cine.toggle(false);photo.hidden=true;$('#close').click();document.body.classList.remove('hidden')}
 })
 const controls=$('#controls')
 const sliders=[['wind','风力',0,100],['dir','风向',-180,180],['flow','水流',10,200],['rain','雨量',0,100],['power','闪电强度',0,120],['freq','闪电频率',0,150],['retain','最低湿润度',0,100],['mist','雾气',0,100],['light','灯光',0,200],['bearing','光照方向',-180,180],['volume','环境音量',0,100]]
 const ticks=[['fall','落叶'],['lightning','闪电'],['freezePeak','大型闪电峰值暂停'],['sound','环境声音']]
 for(const [id,label,min,max] of sliders)controls.insertAdjacentHTML('beforeend','<label for="'+id+'">'+label+'<output id="'+id+'Num"></output></label><input type="range" id="'+id+'" min="'+min+'" max="'+max+'">')
 for(const [id,label] of ticks)controls.insertAdjacentHTML('beforeend','<label>'+label+'<input type="checkbox" id="'+id+'"></label>')
 controls.insertAdjacentHTML('beforeend','<label class="row">画质<select id="quality"><option>Auto</option><option>Ultra</option><option>High</option><option>Balanced</option></select></label>')
 $('#quality').onchange=e=>a.quality(e.target.value)
 for(const [k] of ticks)$('#'+k).onchange=e=>{if(k==='sound')sound.click();else g[k]=e.target.checked}
 function sync(){
  $('#speed').value=a.speed
  capture.setAttribute('aria-pressed',!photo.hidden)
  pause.innerHTML=icon(a.speed?'pause':'play')
  pause.setAttribute('aria-pressed',a.speed===0)
  for(const [id,,min] of sliders){
   const value=Math.round(g[id]*(min<0?180/Math.PI:100))
   $('#'+id).value=value;$('#'+id+'Num').value=value+(min<0?'°':'%')
  }
  for(const [id] of ticks)$('#'+id).checked=g[id]
  for(const k of states)$('#'+k).setAttribute('aria-pressed',k===g.weather)
  settings.setAttribute('aria-pressed',!drawer.hidden);rotate.setAttribute('aria-pressed',g.rotate)
  sound.innerHTML=icon(g.sound?'volume':'mute');sound.setAttribute('aria-pressed',g.sound)
  $('#quality').value=a.level
 }
 for(const [k,,min] of sliders)$('#'+k).oninput=e=>{g[k]=+e.target.value*(min<0?Math.PI/180:.01);sync()}
 $('#reset').onclick=a.reset;a.sync=sync;sync()
}
