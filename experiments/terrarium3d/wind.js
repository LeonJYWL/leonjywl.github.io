// Dimensionless wind field. In centimetres, Z up. One phase advects across
// opposite canopy edges in about a second, and the basin sits in a wind shadow.
export function sampleWind(x,y,z,t,s,out={}){
 const bx=Math.cos(s.dir)*s.wind,by=Math.sin(s.dir)*s.wind
 const wave=Math.sin(.124*x-.094*y+.051*z-t*2.48)
 const curl=Math.sin(.174*y+.113*z-.08*x+t*1.83)
 const eddy=Math.sin(.29*x+.28*y-.076*z-t*4.73)
 const magnitude=(.62+.38*Math.min(1,Math.max(0,(z-4)/31)))*(1+.23*wave+.13*eddy)
 const lateral=(.155*curl+.083*eddy)
 out.x=bx*magnitude-by*lateral;out.y=by*magnitude+bx*lateral
 return out
}
export const windGLSL=`
 vec2 sampleWind(vec3 p,float t,vec2 breeze){
   float wave=sin(dot(p,vec3(.124,-.094,.051))-t*2.48);
   float curl=sin(dot(p,vec3(-.08,.174,.113))+t*1.83);
   float eddy=sin(dot(p,vec3(.29,.28,-.076))-t*4.73);
   float mag=(.62+.38*clamp((p.z-4.)/31.,0.,1.))*(1.+.23*wave+.13*eddy);
   return mag*breeze+(.155*curl+.083*eddy)*vec2(-breeze.y,breeze.x);
 }
`
// Shared leaf-centre displacement for CPU hit testing, beads and GPU vertices.
const w={}
export function displacement(p,t,s,kick,out,tip=0,hit=0){
 const {x,y,z}=p
 const phase=x*.16+y*.13+z*.08,weight=Math.max(0,Math.min(1,(z-14)/28))**1.6
 const delay=.42-.23*weight
 sampleWind(x,y,z,t-delay,s,w)
 const a=weight*(.47+.69*Math.sin(phase+t*1.61-3*delay)+.36*Math.cos(phase*1.56+t*2.39-4*delay))
 const sh=kick?Math.exp(-2.5*kick.age)*Math.sin(kick.age*21)*1.6*Math.exp(-p.distanceTo(kick.p)*.147):0
 const flutter=tip*(s.wind*(.123*Math.sin(phase*4.3+t*9.4)+.057*Math.cos(y*2.65-t*15.3))+.083*hit*Math.sin(phase*3.5+t*23))
 return out.set(a*w.x+sh*.64+flutter*.41,a*w.y+sh*.14+flutter*.25,sh*.59+flutter-weight*(.09*s.wind+.08*s.wet))
}
