// Fixtures are in the calibrated camera's pixel coordinates. Keep the moving
// heads, lens blooms and receiving pools together as the viewer moves.
import {E,F,W,H,surface} from './projection.js'
const {sin,cos,PI,min,max}=Math
const stars=Array.from({length:66},(_,i)=>[.5+.5*sin(33*i+1),.5+.5*cos(71*i-.4),i*5%11])
const cache=new Map()
function glow(c,x,y,w,h,col,power){
 if(power<=.003)return
 if(!cache.has(col)){
  const map=document.createElement('canvas')
  map.width=map.height=128
  const u=map.getContext('2d'),g=u.createRadialGradient(64,64,0,64,64,64)
  for(const [stop,value] of [[0,'ff'],[.09,'ac'],[.32,'52'],[.67,'15'],[1,'00']])g.addColorStop(stop,col+value)
  u.fillStyle=g;u.fillRect(0,0,128,128);cache.set(col,map)
 }
 c.globalAlpha=min(1,power)
 c.drawImage(cache.get(col),x-w,y-h,2*w,2*h)
}
export function renderLighting(c,spec,view,show,t,pulse,intensity,reduced){
 const {k,x,y,dx,dy}=view
 const hue=['#9862ff','#ec429b','#1beccc','#438cff','#ff903e'].includes(show.hue)?show.hue:spec.tint
 const light=show.lights?intensity:0
 const rear=!!spec.rear
 const pos=(a,b,d=surface(spec,a,b))=>[a-F*dx/d,b+F*dy/d]
 c.save()
 c.setTransform(k,0,0,k,-x*k,-y*k)
 c.globalCompositeOperation='source-over'
 const line=(a,b,width,col,p)=>{
  c.globalAlpha=min(1,p);c.lineWidth=width;c.strokeStyle=col;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke()
 }
 if(!show.led||light>0)for(const strip of spec.led){
   c.save();c.beginPath()
   strip.forEach(([u,v],i)=>c[i?'lineTo':'moveTo'](...pos(u,v)))
   c.closePath();c.clip()
   if(!show.led){
    c.fillStyle='#05050d';c.globalAlpha=.85;c.fillRect(0,0,W,H)
   }else{
    c.globalCompositeOperation='screen'
    const width=strip[1][0]-strip[0][0],sx=strip[0][0]+width*(.48+.52*sin(t*.81)),sy=(strip[0][1]+strip[2][1])*.5
    glow(c,sx,sy,490,230,hue,light*(.51+.37*pulse))
    for(let i=0;i<3;i++)line([sx+i*10+20,sy-400],[sx+i*10-20,sy+400],i?3:29,hue,.08*light)
   }
   c.restore()
 }
 c.globalCompositeOperation='lighter'
 if(light>0){
  const pow=light*(.8+.31*pulse)
  glow(c,836,390,1090,544,hue,pow*.13)
  for(const side of [1,-1]){
   const m=x=>side>0?x:W-x
   for(let j=0;j<spec.rig.length;j++){
    const [ax,ay]=spec.rig[j],src=pos(m(ax),ay)
    const end=pos(m(471+349*cos(t*.72+j*1.81+side*.12)),818+65*sin(j*1.78+t*.68))
    const col=j%2===0?'#aacbff':hue
    const grad=c.createLinearGradient(...src,...end)
    grad.addColorStop(0,col+'aa');grad.addColorStop(.42,col+'26');grad.addColorStop(1,col+'08')
    for(const r of [27,70,121]){
     c.globalAlpha=pow*.19;c.fillStyle=grad
     c.beginPath();c.moveTo(src[0]-3,src[1]);c.lineTo(src[0]+3,src[1]);c.lineTo(end[0]+r,end[1]);c.lineTo(end[0]-r,end[1]);c.closePath();c.fill()
    }
    glow(c,...src,88,80,col,pow*.42);glow(c,...src,21,16,'#ffffff',pow*.9)
    glow(c,...end,164,38,col,pow*.42)
    glow(c,...end,38,170,col,pow*.11)
   }
  }
  for(const [cx,cy,r] of spec.mirrors){
   const [mx,my]=pos(cx,cy)
   for(let j=0;j<5;j++){
    const a=t*.59+j*1.14
    const px=mx+r*sin(a)*.73,py=my+r*cos(2.41+j)*.54
    glow(c,px,py,25,24,j%2?hue:'#cfdfff',pow*.78)
    glow(c,px,py,36,3,'#ffffff',pow*.71)
   }
  }
 }
 if(!reduced&&show.lasers&&intensity>0){
  for(const side of [1,-1]){
   const start=pos(side===1?spec.emit[0]:W-spec.emit[0],spec.emit[1])
   const col=side===1?hue:'#81cfff'
   const endX=side===1?1730:-70
   for(let j=0;j<5;j++){
    const end=pos(endX,182+52*j+sin(t*.94+j*.19+side*.19)*142,4.1)
    const p=intensity*(.52+.17*pulse)
    line(start,end,14,col,p*.044);line(start,end,4.3,col,p*.15);line(start,end,1.08,col,p)
   }
   glow(c,...start,78,80,col,.7*intensity);glow(c,...start,93,6,'#dbf4ff',.86*intensity)
  }
 }
 if(!reduced&&show.smoke){
  for(let i=0;i<24;i++){
   const a=t*.63+i*3.1
   const x=116+i*61+105*sin(a*.35),y=686+74*cos(a)
   glow(c,x,y,330+80*sin(a),166+64*cos(a),i%2?'#dce5ff':hue,.21*intensity)
  }
 }
 if(!reduced&&light>0)for(const [ax,ay,i] of stars){
  const alpha=max(0,sin(t+i+ax*50))*.42
  c.globalAlpha=alpha*light;c.fillStyle=i%4?'#ffffff':hue
  c.fillRect(W*ax+10*cos(t*.36+ay*32),H*ay+15*sin(t*.47+ax*11),1.9,1.8)
 }
 c.restore()
}
