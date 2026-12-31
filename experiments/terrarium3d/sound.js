// Procedural environmental audio for the terrarium.
// Two clocks: an AudioContext for the visitor and a deterministic OfflineAudioContext for the film.
const clamp = (x, low=0, high=1) => Math.max(low, Math.min(high, x))
const TAU = Math.PI * 2
const rate = 22050
function rng(seed) {
  let n = (seed | 0) || 98571
  return () => {
    n ^= n << 13
    n ^= n >>> 17
    n ^= n << 5
    return (n >>> 0) / 4294967296
  }
}
function material(ctx, sec, write) {
  const buf = ctx.createBuffer(1, Math.ceil(rate * sec), rate)
  const a = buf.getChannelData(0)
  write(a)
  // Noise at either end of the buffer is gently brought to zero. Its twin uses an
  // unrelated buffer length and starting phase.
  const ramp = Math.min(172, Math.floor(a.length/2))
  for (let i=0;i<ramp;i++) {
    a[i] *= i/ramp
    a[a.length-1-i] *= i/ramp
  }
  return buf
}
function grain(ctx, rand, length, speed, turbulence) {
  return material(ctx,length,a => {
    let b=1, target=1
    const stride = Math.floor(rate/speed)
    for(let i=0;i<a.length;i++){
      if(i%stride === 0) target=1+(rand()*2-1)*turbulence
      b+=(target-b)*4/stride
      a[i]=b*(rand()*2-1)
    }
  })
}
function droplets(ctx,rand,sec,density,glass=false,deep=false){
  // Each stroke has a short noisy impact, followed by either a dispersive pane
  // resonance or the upward glissando of an air cavity closing below water.
  return material(ctx,sec,a => {
    for(let at=0;at<a.length;){
      at += 1 + Math.floor(-Math.log(1-rand())*rate/density)
      const radius = (rand()**2)
      const freq = glass ? (1250+rand()*580) : (deep?348:670)*(1+3.65*(1-radius)**1.75)
      const amp = (.09+.78*rand()**3)*(.68+.32*radius)
      const life = (glass?.005:.0032) + (glass?.017:.007)*radius
      const count = Math.min(a.length-at, Math.ceil(rate*life*6))
      const rad = freq*TAU/rate
      let phase=0, env=amp, tick=1
      const decay=Math.exp(-1/(life*rate))
      for(let j=0;j<count;j++){
        const x=j/(life*rate)
        phase+=rad*(glass?1:1+.15*x)
        let body = glass ? .42*Math.sin(phase)+.22*Math.sin(phase*2.738)+.10*Math.sin(phase*.392) :
          .70*Math.sin(phase)+.11*Math.sin(phase*1.97)
        a[at+j]+=env*(Math.min(1,j*.08)*body + (rand()*2-1)*tick*.91)
        env*=decay
        tick*=.984
      }
    }
  })
}
function discharge(ctx,rand,power,delay){
  // A low pressure front, clusters of later scatter and a more distant tail.
  const far = clamp(delay/5)
  return material(ctx, 4.55+rand()*1.3+far, a=>{
    const pulses = [[.006, .28, 1.2], [.086+rand()*.08, .38, .88]]
    for(let j=0;j<13;j++)pulses.push([.048+3.3*rand()**2,.13+rand()*.77,.16+.71*rand()])
    const env=new Float32Array(a.length)
    for(const [t,width,level] of pulses){
      const start=Math.floor(t*rate)
      let v=level
      const decay=Math.exp(-1/(rate*width))
      for(let i=start;i<a.length;i++){
        env[i]+=Math.min(1,(i-start)/((.009+.047*t+.035*far)*rate))*v
        v*=decay
      }
    }
    let a0=0,b=0,c=0,rumble=0,dc=0
    const cutoff=rand()*.008+.018
    for(let i=0;i<a.length;i++){
      const t=i/rate, noise=rand()*2-1
      a0+=(noise-a0)*(.071+.35*Math.exp(-t*3))*(1-.42*far)
      b+=(a0-b)*cutoff
      c+=(b-c)*.031
      rumble+=(c-rumble)*.0108
      dc+=(rumble-dc)*.006
      const low=(c-rumble)*2.9 + (rumble-dc)*1.7
      const crack=(a0-b)*.68*Math.exp(-t*1.93)
      const g=Math.min(1,(a.length-i)/rate/.87)
      a[i]=g*Math.tanh((low+crack)*env[i]*1.66)*(.71+.29*power)
    }
  })
}
function mixer(ctx,seed,mono=false) {
  const rand=rng(seed)
  const master=ctx.createGain()
  master.gain.value=0
  const cut=ctx.createBiquadFilter()
  cut.type='highpass'
  cut.frequency.value=34
  cut.Q.value=.47
  const limiter=ctx.createDynamicsCompressor()
  limiter.threshold.value=-11
  limiter.ratio.value=3.8
  limiter.attack.value=.009
  limiter.release.value=.29
  limiter.knee.value=10
  if(mono)master.connect(cut).connect(limiter).connect(ctx.destination)
  else {
    const soft=ctx.createWaveShaper()
    soft.curve=Float32Array.from({length:4097},(_,i)=>.947*Math.tanh((i-2048)/1939))
    master.connect(cut).connect(limiter).connect(soft).connect(ctx.destination)
  }
  const voices=new Set()
  const bus = (pan) => {
    const gain=ctx.createGain()
    gain.gain.value=0
    if(ctx.createStereoPanner && !mono) {
      const p=ctx.createStereoPanner()
      p.pan.value=pan
      gain.connect(p).connect(master);gain.panner=p.pan
    } else gain.connect(master)
    return gain
  }
  const layers=[]
  function add(which,buf,pan,high,low,amp) {
    const src=ctx.createBufferSource()
    const gain=bus(pan)
    src.buffer=buf
    src.loop=true
    const hp=ctx.createBiquadFilter(),lp=ctx.createBiquadFilter()
    hp.type='highpass'
    hp.frequency.value=high
    hp.Q.value=.59
    lp.type='lowpass'
    lp.frequency.value=low
    lp.Q.value=.54
    src.connect(hp).connect(lp).connect(gain)
    src.start(0,rand()*buf.duration)
    layers.push({which,amp,pan,panParam:gain.panner,gain:gain.gain,rate:src.playbackRate,lp:lp.frequency,low})
  }
  // Pan the fall to the right, while the stream spreads around the foreground.
  add('fall',grain(ctx,rand,8.897,4,.27),.28,135,1850,.248)
  add('spray',grain(ctx,rand,5.941,16,.45),.44,1120,6970,.061)
  add('stream',droplets(ctx,rand,13.687,129,false,true),-.24,156,3980,.36)
  add('stream',droplets(ctx,rand,11.317,73),.08,270,4550,.265)
  add('gust',grain(ctx,rand,10.643,.93,.74),-.42,91,460,.22)
  add('rustle',grain(ctx,rand,7.261,11.4,.91),-.59,1150,4760,.092)
  add('mist',grain(ctx,rand,7.863,4,.17),-.13,690,7100,.13)
  add('glass',droplets(ctx,rand,15.427,43,true),-.66,361,6590,.192)
  add('glass',droplets(ctx,rand,12.391,27,true),.68,423,6210,.182)
  add('pond',droplets(ctx,rand,9.511,177),.11,319,4950,.31)
  add('slate',droplets(ctx,rand,9.773,108,true,true),.65,765,2990,.165)
  add('leaf',grain(ctx,rand,8.733,35,1.65),-.41,1900,5650,.082)
  add('taps',droplets(ctx,rand,12.31,6,false,true),-.16,225,6800,.32)
  const last=new Map()
  function glide(p,target,t,tau=.095){
    const prev=last.get(p)
    if (prev!==undefined && Math.abs(target-prev)<Math.max(.00006,Math.abs(prev)*.001)) return
    p.setTargetAtTime(target,t,tau)
    last.set(p,target)
  }
  function update(s,distance,when=ctx.currentTime) {
    const rain=clamp(s.rain??0)
    const storm=clamp(s.storm??0)
    const wind=clamp((s.wind??.26)+storm*.57,0,2)
    const flow=clamp(s.flow??1,0,2)
    const close=1/(1+Math.max(0,distance??160)*.013)
    const wet=Math.sqrt(rain)
    const levels={
      slate:rain*(.37+.82*close),
      leaf:rain*(.55+.84*wind),
      taps: (.07+.6*(s.wet||0))*(.42+close),
      fall: Math.pow(flow,.73)*(.64+.79*close),
      spray: Math.pow(flow,.86)*(.47+.87*close),
      stream: Math.sqrt(flow)*(.55+.83*close),
      gust: .18+.77*wind,
      rustle: .067+.67*wind,
      mist: wet*(.72+.26*storm),
      glass: wet*(1.04-.35*close),
      pond: wet*(.58+.47*close)
    }
    for(const l of layers){
      const water=['fall','spray','stream'].includes(l.which)
      const air=['gust','rustle'].includes(l.which)
      if(l.panParam)glide(l.panParam,l.pan*(s.pan??1),when,.16)
      glide(l.gain,l.amp*levels[l.which],when,.20)
      glide(l.rate,water?.85+.15*flow:air?.83+.21*wind:.93+.10*rain,when,.56)
      glide(l.lp,l.low*(.69+.41*close),when,.29)
    }
    glide(master.gain,clamp(s.volume??.45)*1.78*Math.sqrt(s.tempo??1),when,.058)
  }
  function thunder(delay=1.25,power=.8,when=ctx.currentTime,range=delay){
    delay=clamp(delay,0,15)
    power=clamp(power,.05,1.55)
    const src=ctx.createBufferSource(),g=bus((rand()-.5)*.84)
    src.buffer=discharge(ctx,rand,power,range)
    src.playbackRate.value=.84+rand()*.33
    g.gain.value=power*.91/(1+.13*range)
    const bounce=ctx.createDelay(),rock=ctx.createBiquadFilter(),tail=ctx.createGain()
    bounce.delayTime.value=.18+.22*rand();rock.frequency.value=310+230*rand();tail.gain.value=.25
    src.connect(bounce).connect(rock).connect(tail).connect(g)
    src.connect(g)
    voices.add(src)
    src.onended=()=>{voices.delete(src);src.disconnect();g.disconnect()}
    src.start(when+delay)
  }
  function mute(){
    const now=ctx.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setTargetAtTime(0,now,.021)
    for(const src of voices)src.stop(now+.14)
    last.delete(master.gain)
  }
  return {update,thunder,mute}
}
export class Sound {
  constructor(){this.on=false;this.last={volume:.45};this.distance=160}
  async enable(yes=true) {
    clearTimeout(this.pending)
    this.on=!!yes
    if(!this.on) {
      if(this.mix) {
        this.mix.mute()
        this.pending=setTimeout(()=>{if(!this.on) this.ctx.suspend().catch(()=>{})},165)
      }
      return
    }
    if(!this.ctx)this.ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'playback'})
    await this.ctx.resume()
    if(!this.on)return
    this.mix ||= mixer(this.ctx, Math.random()*4294967296)
    this.mix.update(this.last,this.distance)
  }
  update(s,distance){
    this.last=s
    this.distance=distance
    if(this.on && this.mix)this.mix.update(s,distance)
  }
  thunder(delaySeconds,power,range){
    if(this.on && this.mix)this.mix.thunder(delaySeconds,power,this.ctx.currentTime,range)
  }
  close(){
    clearTimeout(this.pending)
    this.on=false
    this.ctx?.close()
    this.mix=this.ctx=null
  }
}
export async function soundtrack(seconds=22,events=null,levels=null) {
  const hz=44100
  const ctx=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,Math.ceil(seconds*hz),hz)
  const mix=mixer(ctx,3259281,true)
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
  for(let i=0;i<seconds*25;i++) {
    const t=i/25
    const rain=smooth((t-13)/3)*(1-smooth((t-18)/3))
    const storm=smooth((t-14.2)/1.8)*(1-smooth((t-17.5)/3.1))
    const d=181-160*smooth((t-2.5)/2)+127*smooth((t-12.5)/3.7)
    const volume=.68*smooth(t/1.7)*smooth((seconds-t-.25)/1.72)
    const wind=.20+.048*Math.sin(t*1.3)+.75*storm+.24*Math.exp(-Math.pow((t-7.4)/.86,2))
    const flow=.82+.43*smooth((t-9.8)/1.32)*(1-smooth((t-13.7)/2.8))
    const key=levels?.[Math.min(levels.length-1,Math.floor(t*24))]
    mix.update(key?{...key,volume}: {volume,rain,storm,wind,flow},key?.distance||d,t)
  }
  if(events)for(const e of events)mix.thunder(e.delay,e.peak,e.time)
  else mix.thunder(1.12,1,16)
  const samples=(await ctx.startRendering()).getChannelData(0)
  let peak=1.0
  for(const s of samples)peak=Math.max(peak,Math.abs(s))
  // Leave headroom for the MP4 encoder. No clipped PCM conversions.
  for(let i=0;i<samples.length;i++)samples[i]*=.82/peak
  return samples
}
