import {rooms,panels} from './house.js';

const paths={
 light:'M8.5 16c0-4-3-4-3-8a6.5 6.5 0 0 1 13 0c0 4-3 4-3 8zM9 19h6m-5 3h4M12 16v-5m-2-2 2 2 2-2',
 door:'M2 21h20M6 21V3h12v18M6 3l9 2v16M12 12v1',
 drapes:'M2 3h20M4 4v17h5l-2-7c3-3 3-8 3-10M4 14h3m13-10v17h-5l2-7c-3-3-3-8-3-10m3 10h3',
 display:'M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM12 17v4m-4 0h8',
 city:'M2 21h20M4 21V9h5v12m0-13V4l7-2v19m0-11h4v11M12 7h.5M12 11h.5M12 15h.5',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.6 2.5Q12 12.5 12 14m0 3h.01',
 reset:'M3 5v6h6M3.4 10.4A9 9 0 1 1 5 18',
 full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
 small:'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6',
 home:'M2 11 12 3l10 8m-17-2v12h5v-7h4v7h5V9',
 up:'M5 15l7-7 7 7',in:'M5 12h14M12 5v14',out:'M5 12h14',
 close:'M6 6l12 12M6 18 18 6',check:'M4 12l5 5L20 6',
 eye:'M2 12q10-15 20 0-10 15-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'
};
const $=q=>document.querySelector(q);
const svg=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>';
const focus={frontDoor:'landing',bedDoor:'bedEntry',bathDoor:'bathEntry',publicCurtain:'panorama',privateCurtain:'suiteDrape',tvOn:'tv',pcOn:'work'};
const num=i=>String(i+1).padStart(2,'0');
export function interfaceFor(app) {
  const sheet=$('#sheet'), alt=$('#alt'), full=$('#full');
  const controls=[...document.querySelectorAll('[data-menu]')];
  const labels=Object.fromEntries(Object.values(panels).flatMap(([, ...rows])=>rows));
  let menu='',timer;
  document.querySelectorAll('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',svg(b.dataset.icon)));
  function tell(t) {
    const el=$('#note');
    el.textContent=t;el.style.opacity=1;
    clearTimeout(timer);timer=setTimeout(()=>el.style.opacity=0,1550);
  }
  function close() {
    for(const b of controls)b.setAttribute('aria-expanded','false');
    sheet.hidden=true;
    menu='';
  }
  function refresh() {
    const primary={bedEntry:'bedroom',bathEntry:'bath',dressing:'bedroom',entry:'landing',still:'living',coffee:'living',service:'tea',lookout:'reading'}[app.view]||app.view;
    const index=Math.max(0,rooms.findIndex(([id,,sub])=>id===primary||sub===primary));
    const [id,name,sub,title]=rooms[index];
    $('#num').textContent=num(index);
    $('.scene-name strong').textContent=name;
    alt.hidden=!sub||index===0;
    alt.innerHTML=svg('eye')+(id===app.view?title:'主视角');
    alt.onclick=()=>{close();app.navigate(id===app.view?sub:id)};
    $('#city').setAttribute('aria-pressed',app.state.city);
    sheet.querySelectorAll('[data-key]').forEach(b=>b.setAttribute('aria-checked',app.state[b.dataset.key]));
  }
  function toggle(key) {
    app.toggle(key);
    refresh();
    if(!menu)tell((key==='city'?'城市夜景':labels[key])+(app.state[key]?'已开启':'已关闭'));
  }
  function open(b) {
    if(b.dataset.menu===menu)return close();
    close();
    menu=b.dataset.menu;
    b.setAttribute('aria-expanded','true');
    const title=panels[menu]?.[0]??(menu==='rooms'?'空间导航':'操作说明');
    let html='<h2>'+title+'<button aria-label="关闭">'+svg('close')+'</button></h2>';
    if(menu==='help'){
      html+='<p>拖动旋转，滚轮缩放，按住右键拖动平移。触屏可用双指缩放或平移。</p><p>点左下角的房间名称切换空间。点击灯具、门扇、窗帘或屏幕，也可使用下方菜单控制。</p><p>小屋按钮回到全屋视角。恢复默认会同时重置所有开关和视角。</p>';
    }else if(menu==='rooms'){
      rooms.forEach(([id,name,sub],i)=>{
        const current=app.view===id||app.view===sub;
        html+='<button class="item '+(current?'current':'')+'" data-view="'+id+'"><small>'+num(i)+'</small>'+name+(current?svg('check'):'')+'</button>';
      });
      const options=[...rooms.filter(([id,,s])=>s&&(id===app.view||s===app.view)).map(([,,s,label])=>[s,label])];
      if(['bedroom','suiteDrape','dressing'].includes(app.view))options.push(['dressing','梳妆镜']);
      for(const [id,title] of options)html+='<button class="item" data-view="'+id+'">'+title+svg('eye')+'</button>';
    }else for(const [key,label] of panels[menu].slice(1)){
      const inspect=focus[key]?'<button class="inspect" title="查看'+label+'" aria-label="查看'+label+'" data-view="'+focus[key]+'">'+svg('eye')+'</button>':'';
      html+='<div class="line">'+inspect+'<button class="item" role="switch"  data-key="'+key+'">'+label+'<i></i></button></div>';
    }
    sheet.className='glass '+menu;
    sheet.innerHTML=html;sheet.hidden=false;sheet.scrollTop=0;
    refresh();
    if(b.matches(':focus-visible'))sheet.querySelector('button').focus();
  }
  controls.forEach(b=>{b.setAttribute('aria-controls','sheet');b.onclick=()=>open(b)});
  sheet.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.key)return toggle(b.dataset.key);
    if(b.dataset.view)app.navigate(b.dataset.view);
    close();
  };
  $('#city').onclick=()=>{close();toggle('city')};
  $('#home').onclick=()=>{close();app.navigate('main')};
  $('#reset').onclick=()=>{close();app.reset();refresh();tell('已恢复默认住宅状态')};
  $('#out').onclick=()=>{close();app.zoom(1.19)};
  $('#in').onclick=()=>{close();app.zoom(1/1.19)};
  full.onclick=async()=>{
    close();
    if(document.fullscreenElement)return document.exitFullscreen();
    try{await document.documentElement.requestFullscreen()}
    catch{$('#ui').hidden=true;$('#exit').hidden=false}
  };
  document.addEventListener('fullscreenchange',()=>{
    const on=!!document.fullscreenElement;
    full.innerHTML=svg(on?'small':'full');
    full.setAttribute('aria-label',full.title=on?'退出全屏':'全屏');
  });
  $('#exit').onclick=()=>{$('#ui').hidden=false;$('#exit').hidden=true};
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'){const b=controls.find(b=>b.dataset.menu===menu);close();b?.focus();if(!$('#exit').hidden)$('#exit').click()}
  });
  close();refresh();
  return {refresh,toggle,close,expanded:()=>!!menu};
}
