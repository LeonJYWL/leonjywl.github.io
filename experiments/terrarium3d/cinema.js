import * as T from 'three'
const V=a=>new T.Vector3(...a)
// Optical cuts between matching subjects. Never interpolate the camera through the stone bed.
const shots=[
 ['Showcase',9,[78,-189,42],[47,-158,39],[0,0,27],[0,0,28],28,27],
 ['Maple',8,[-32,-65,38],[-13,-53,39],[-6,1,33],[-7,0,35],31,27],
 ['Leaf Macro',6,[-4,-22.4,36.8],[-5.12,-21.4,35.5],[-5.5,-15.4,32.1],[-5.5,-15.4,32.1],25,23],
 ['Falling Leaf',6,[1,-12,3],[4.2,-12,5.3],[0,0,0],[0,0,0],29,32],
 ['Waterfall',8,[21,-45,26],[13,-31,16],[9,6,19.3],[8.4,3.2,13.8],29,26],
 ['Water Impact',7,[11,-23,12.3],[8,-17,10.1],[6.7,0,7.8],[6.4,.1,7.3],23,23],
 ['Pond',8,[7,-32,11.1],[1,-32,9],[0,-15.7,6.1],[0,-13,6.1],21,22],
 ['Underwater',5,[1,-23.8,5.35],[-1.4,-22.8,5.1],[4,-14,2.5],[4,-13,3],37,39],
 ['Storm',10,[-28,-159,41],[34,-163,35],[0,0,27],[0,0,28],30,28],
 ['Return',9,[34,-163,35],[78,-189,42],[0,0,28],[0,0,27],28,28]
]
export function cinema(a){
 const {camera,orbit}=a,eye=V([]),target=V([]),track=V([])
 let i=0,u=0,hero=null
 const state={on:false,seconds:shots.reduce((s,r)=>s+r[1],0),toggle,update}
 function toggle(on=!state.on){
  state.on=on;orbit.enabled=!on;document.body.classList.toggle('cinema',on)
  if(on){a.goal.rotate=false;i=0;u=0;hero=null;update(0)}
  else {orbit.update();a.sync?.()}
 }
 function update(dt){
  u+=dt
  if(u>=shots[i][1]){u-=shots[i][1];i=(i+1)%shots.length;hero=null}
  const [name,d,e0,e1,p0,p1,f0,f1]=shots[i]
  state.shot=name
  const n=u/d,k=n*n*(3-2*n)*.78+n*.22
  target.lerpVectors(V(p0),V(p1),k);eye.lerpVectors(V(e0),V(e1),k)
  if(i===3){
   if(!hero){hero=a.speed&&a.goal.fall?a.drifting.hero():null;hero=hero||a.drifting.items[0]||a.drifting.anchor;track.copy(hero.p)}
   track.lerp(hero.p,1-Math.exp(-dt*25))
   eye.add(track);target.copy(track);if(hero.mode==='air')target.z-=.68
  }
  if(camera.aspect<1)eye.sub(target).multiplyScalar(Math.min(2.25,1/camera.aspect)).add(target)
  camera.position.copy(eye);camera.lookAt(target);orbit.target.copy(target)
  camera.fov=f0+(f1-f0)*k;camera.updateProjectionMatrix()
 }
 return state
}
