// Software scene for browsers that lack hardware-accelerated WebGL.
const sub=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n)};
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const hex=(v,f)=>/^#[a-f0-9]{6}$/i.test(v)?v:f;
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
export function createClub(container,venue='prism'){
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx) throw Error('Canvas unavailable');
  Object.assign(canvas.style,{display:'block',width:'100%',height:'100%',pointerEvents:'none'});
  canvas.setAttribute('aria-label',({prism:'Prism Room',marquee:'Midway',zouk:'Orbit'})[venue]+' dance floor');
  container.appendChild(canvas);
  let w=0,h=0,state={},raf=0,last=0,t=0,stamp=0,visible=true,eye,right,up,look,f;
  const move=new Map();
  function resize(){
    const a=container.clientWidth,b=container.clientHeight;
    const d=Math.min(devicePixelRatio||1,1.45,Math.sqrt(650000/(a*b||1)));
    canvas.width=w=Math.round(a*d);canvas.height=h=Math.round(b*d);
  }
  const observer=new ResizeObserver(resize);
  observer.observe(container);resize();
  const vis=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(e=>{visible=e[0].isIntersecting}):null;
  vis?.observe(container);
  function project(p){
    const v=sub(p,eye),z=dot(v,look);
    return z<.23?null:[w*.5+f*dot(v,right)/z,h*.5-f*dot(v,up)/z,f/z];
  }
  function poly(ps,col,a=1){
    const points=ps.map(project);
    if(points.some(p=>!p))return;
    ctx.beginPath();for(const [x,y] of points)ctx.lineTo(x,y);
    ctx.closePath();ctx.fillStyle=col;ctx.globalAlpha=clamp(a);ctx.fill();
  }
  function line(a,b,col,width=.03,opacity=1,glow=false){
    const p=project(a),q=project(b);if(!p||!q)return;
    const size=Math.max(.55,width*(p[2]+q[2])*.5);
    ctx.strokeStyle=col;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);
    if(glow){
      ctx.globalAlpha=clamp(opacity*.1);ctx.lineWidth=size*7;ctx.stroke();
      ctx.globalAlpha=clamp(opacity*.23);ctx.lineWidth=size*3;ctx.stroke();
    }
    ctx.globalAlpha=clamp(opacity);ctx.lineWidth=size;ctx.stroke();
  }
  function glow(p,rx,ry,col,a){
    const v=project(p);if(!v)return;
    ctx.save();ctx.translate(v[0],v[1]);ctx.scale(rx*v[2],ry*v[2]);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,col);g.addColorStop(.38,col+'66');g.addColorStop(1,col+'00');
    ctx.fillStyle=g;ctx.globalAlpha=clamp(a);ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  function lens(p,r,col){
    const v=project(p);if(!v)return;
    ctx.globalAlpha=1;ctx.fillStyle=col;ctx.beginPath();ctx.arc(v[0],v[1],r*v[2],0,Math.PI*2);ctx.fill();
  }
  function panel(x,y,z,sx,sy,color,a=1){
    poly([[x-sx,y-sy,z],[x+sx,y-sy,z],[x+sx,y+sy,z],[x-sx,y+sy,z]],color,a);
  }
  function dancer(p,beat,reduced){
    const dj=p.role==='dj', c=hex(p.color,dj?'#ba8aff':'#38eaff');
    let pos=move.get(p.id);
    const dest=[dj?0:clamp(+p.x||0,-1,1)*3.3,dj?-5.2:clamp(+p.z||0,-1,1)*2.3+.24];
    if(!pos){pos=dest;move.set(p.id,pos)}
    for(let i=0;i<2;i++)pos[i]+=(dest[i]-pos[i])*(reduced?1:.46);
    const [x,z]=pos;
    const act=(!p.until||p.until>Date.now())?p.action:null;
    const scale=reduced?.2:1, wave=Math.sin(beat*Math.PI+x), bounce=Math.abs(Math.sin(beat*Math.PI));
    const dance=act==='dance'||dj, jump=(act==='jump'||act==='cheer')?bounce*.36*scale:0;
    const y=(dj?.6:0)+jump, lean=scale*(dance?.12:.03)*wave;
    const bob=y-(dance?.1:.025)*bounce*scale;
    const head=[x+lean,bob+1.69,z], shoulder=[x+lean,bob+1.36,z];
    glow([x,dj?.63:.04,z],.82,.14,c,.54);
    glow(shoulder,.71,1.1,c,.26);
    ctx.lineCap='round';
    for(const s of [-1,1]){
      const foot=[x+s*.2,y+.084,z], knee=[x+s*.18,bob+.45,z-.12];
      line([x+s*.1,bob+.84,z],knee,'#221d49',.228);
      line(knee,foot,'#100f2b',.181);
      line(foot,[foot[0]+s*.085,y+.082,z+.04],c,.116);
    }
    line([x,bob+.91,z],shoulder,'#0d0b22',.56);
    line([x,bob+.91,z],shoulder,c,.47,dj?.31:.64);
    for(const s of [-1,1]){
      const lift=['jump','cheer','hands'].includes(act)||(s===1&&act==='wave');
      const arm=[x+lean+s*.27,bob+1.38,z];
      const elbow=[x+lean+s*(lift?.51:dance?.53:.39),bob+(lift?1.69:1.1),z+(dj?.18:0)];
      const hand=[x+lean+s*(lift?.39+wave*.15:dance?.56:.41),bob+(lift?2.06:dj?1.15:dance?1.33+.23*s*wave:.79),z+(dj?.44:-.19)];
      line(arm,elbow,c,.188,.86);line(elbow,hand,'#272043',.165);lens(hand,.093,'#ffc19b');
      line(arm,[x+lean,bob+1.12,z],c,.041,1,true);
    }
    lens(head,.232,'#120f2c');
    line([head[0]-.185,head[1]+.028,z],[head[0]+.185,head[1]+.028,z],c,.05,1,true);
    for(const s of [-1,1])lens([head[0]+s*.211,head[1],z],.078,c);
    ctx.lineCap='butt';
  }
  function booth(){
    const x=2.28,a=-3.68,b=-4.85;
    panel(0,1.1,a,x,.53,'#100e25');
    poly([[-x,1.63,a],[x,1.63,a],[x,1.63,b],[-x,1.63,b]],'#352955');
    line([-x,1.64,a],[x,1.64,a],'#c288ff',.039,1,true);
    line([-x,1.64,b],[x,1.64,b],'#6dd9ff',.031,1,true);
    for(const s of [-1,1])glow([s*.86,1.64,-4.32],.46,.11,s>0?'#ff6fe4':'#5de2ff',.82);
  }
  // Both rooms use the same perspective camera, meters and timebase as the booth.
  function singapore(now,show,hue,level,beat,pulse,gain,light,reduced){
    const bay=venue==='marquee',cam=state.camera
    const gallery=cam==='Gallery',balc=cam==='Balcony'
    const rear=cam==='Booth'||(bay&&gallery),dir=rear?-1:1
    const n=clamp((1.47-w/h)/.95)
    const stage=bay?-9.5:-8.1, z=rear?12:stage
    eye=rear?gallery?[1.3,4.9,-9.4-n*2]:[-1.5,2.7,-6.23-n*2]
       :balc?[5.86-n*2,5.8,6.52+n*3]:gallery?[-4.9,4.48,7.6+n*3]:[0,1.7,9+n*3.4]
    const target=rear?[0,bay?4.8:3.2,7.8]:[0,balc?2.3:gallery?3.3:bay?3.62:3.06,-2.6]
    look=unit(sub(target,eye));right=unit(cross(look,[0,1,0]));up=cross(right,look)
    const fov=rear&&bay?(gallery?45:55):bay?57:54
    f=h/(2*Math.tan((fov+n*32+(balc?5:0))*Math.PI/360))
    const tau=2*Math.PI, accent=bay?'#ff914e':'#ff208c', cyan=bay?'#40dbff':'#58a3ff',white='#f5fcff'
    const pow=.18+.82*light, screen=show.led===false?0:(.3+.7*gain)
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over'
    const sky=ctx.createLinearGradient(0,0,0,h)
    sky.addColorStop(0,'#040513');sky.addColorStop(.56,bay?'#1b0d2c':'#0c1130');sky.addColorStop(1,'#060610')
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h)
    function path(points,c,size,alpha,shine=false){
      for(let j=1;j<points.length;j++)line(points[j-1],points[j],c,size,alpha,shine)
    }
    const arc=(center,r,axis=0,N=48,from=0,to=tau)=>Array.from({length:N+1},(_,j)=>{
      const a=from+(to-from)*j/N
      return [center[0]+Math.cos(a)*r,center[1]+(axis?Math.sin(a)*r:0),center[2]+(axis?0:Math.sin(a)*r)]
    })
    const ring=(p,r,axis,c,width,alpha,shine,N=48)=>path(arc(p,r,axis,N),c,width,alpha,shine)
    const ball=(p,r,tint,mirror=false)=>{
      const a=project(p);if(!a)return
      const [x,y,k]=a,R=r*k
      ctx.save();ctx.translate(x,y)
      const b=ctx.createRadialGradient(-R*.34,-R*.46,R*.02,0,0,R)
      b.addColorStop(0,white);b.addColorStop(.23,tint);b.addColorStop(.72,'#141335');b.addColorStop(1,tint+'77')
      ctx.fillStyle=b;ctx.globalAlpha=.4+.6*pow;ctx.beginPath();ctx.arc(0,0,R,0,tau);ctx.fill();ctx.clip()
      const step=mirror?.15:.076
      for(let i=-1;i<1;i+=step){
       const rr=Math.sqrt(1-i*i)
       for(let j=-1.55;j<1.55;j+=step*1.42){
        const u=rr*Math.sin(j),br=Math.sin(i*11+Math.cos(j*4+t*1.6)*2+t*2)
        ctx.globalAlpha=pow*clamp(.48+br*.46+pulse*.12)
        ctx.fillStyle=mirror?(br>.69?white:tint):(br>.44?white:i>.1?accent:cyan)
        ctx.fillRect(u*R,i*R,Math.max(.65,step*R*Math.cos(j)*.9),Math.max(.7,step*.74*R))
       }
      }
      ctx.restore()
    }
    // Stepped seating wraps around the central circular or faceted pit.
    glow([0,4,z],13,8,hue,.48*light)
    for(let k=0;k<19;k++)line([-9,0,z+k*dir],[9,0,z+k*dir],'#7780c9',.009,.18)
    for(let j=-8;j<=8;j++)line([j,0,z],[j,0,z+dir*13],'#7981d7',.009,.17)
    const pit=[0,0,.72],segments=bay?56:8
    poly(arc(pit,4.81,0,segments),'#0a0b23')
    for(let j=0;j<(bay?10:3);j++)ring(pit,4.8-j*(bay?.43:.18),0,j%2?cyan:hue,.027,(bay&&j>1?.18:.78)*pow,j<2,segments)
    if(bay)for(let s=0;s<12;s++){
     const linePts=[]
     for(let i=0;i<13;i++){let a=s*tau/12+i*.091;linePts.push([.34*i*Math.cos(a),.006,.72+.34*i*Math.sin(a)])}
     path(linePts,'#e2b975',.043,pow*.54)
    }
    glow([0,.025,.62],3.6,1.37,hue,light*.31)
    // Screen behind the stage, or the rear mezzanine at the far end.
    if(!rear){
      const ww=bay?9:6,hh=bay?3.6:2.33,cy=hh+1.48
      panel(0,cy,z,ww+.12,hh+.12,'#09091b')
      if(screen){
        glow([0,cy,z],ww*1.4,hh*1.5,hue,.91*screen)
        for(let j=0;j<(bay?21:17);j++){
          const x=-ww+ww*2*j/(bay?20:16),b=.44+.27*Math.sin(t*.91+Math.abs(x)*.94)+pulse*.24
          panel(x,cy,z+.01,.29,hh*(.94-.16*Math.sin(1.15*j+t)),j%2?hue:accent,screen*b*.47)
          line([x,cy-hh,z],[x*.43,cy+hh,z],j%3?cyan:white,.022,screen*b,true)
        }
        for(let j=0;j<7;j++){
          const q=((j+t*.67)%7)/7,xx=ww*.88*q
          for(const s of [-1,1])path([[s*xx*.73,cy-hh,z],[s*xx,cy,z],[s*xx*.73,cy+hh,z]],(j%2)?white:hue,.033,q*screen,true)
        }
        for(let i=-3;i<=3;i++){
         const height=.23+Math.abs(Math.cos(i*1.35))*.55+pulse*.23
         line([i*.24,cy-height,z],[i*.24,cy+height,z],white,.123,screen,true)
        }
      }
      for(let i=0;i<5;i++){
       const x=bay?6-i*.22:4.6-i*.36,y=.62-.14*i,d=-3.33+i*.18
       panel(0,y-.09,d,x,.11,'#151327')
       line([-x,y,d],[x,y,d],i%2?hue:accent,.034,pow,true)
      }
      for(const s of [-1,1]){
       for(let i=0;i<5;i++){
        const x=s*(4.28-.11*i),y=2.52+i*.45
        panel(x,y,-5.48,.42,.206,'#030411')
        line([x-.4,y-.17,-5.47],[x+.4,y-.17,-5.47],'#646794',.017,.78)
       }
      }
    }else{
      for(let i=0;i<7;i++){
       const r=9-i*.47,y=(7-i)*.36
       const pts=arc([0,y,1.18],r,0,24,.48,Math.PI-.48)
       path(pts,'#080818',.54,1);path(pts,i%2?hue:accent,.047,pow,true)
      }
      for(let i=-11;i<=11;i++){
       const x=i*.52
       line([x,2.49,10.4],[x,3.59,10.4],i%3?cyan:hue,.075,pow*.64,true)
      }
    }
    // Balconies, railings, LED fascias, lounge tables and side bars.
    for(const s of [-1,1]){
     const c=s>0?accent:cyan
     glow([s*6,3.1,z],4,6,c,.59*light)
     for(let j=0;j<13;j++){
      const k=z+dir*(.3+1.41*j),d=k+dir*1.4,x=s*(5.44+Math.cos(k*.32)*.29)
      if(j%2===0){
       line([s*7.55,0,k],[s*7.55,9,k],'#161429',.54,1)
       line([s*7.42,.12,k],[s*7.42,8.2,k],c,.051,pow,true)
      }
      poly([[x,.4,k],[x,.4,d],[s*7.59,.4,d],[s*7.59,.4,k]],'#251832')
      line([x,.44,k],[x,.44,d],hue,.039,pow,true)
      if(j<10){
       line([x+s*.5,.53,k],[x+s*.5,.53,d],'#362444',.49)
       line([x+s*.7,.85,k],[x+s*.7,.85,d],'#1b142c',.28)
       line([x+s*.64,1,k],[x+s*.64,1,d],c,.04,pow,true)
       poly(arc([x,.7,k+.55],.39,0,10),'#565078')
       ring([x,.72,k+.55],.39,0,'#ddd8ff',.03,.6,false,10)
       line([x,.72,k+.55],[x,.97,k+.55],c,.075,.9,true)
      }
     }
     for(let j=0;j<(bay?2:1);j++){
      const y=(bay?3.51:3.15)+j*3.05
      const edge=Array.from({length:26},(_,i)=>{const k=z+dir*i*.78;return [s*((bay?7.17:6.1)-Math.cos(k*.43)*.62+j*.71),y,k]})
      for(let i=1;i<edge.length;i++){
        const [x,_,k]=edge[i],a=edge[i-1],m=[x,y+.98,k]
        poly([a,edge[i],[x,y-.56,k],[a[0],y-.56,a[2]]],'#1c1936')
        line(a,edge[i],white,.039,pow,true)
        line([a[0],y-.28,a[2]],[x,y-.28,k],(i%6===Math.floor(t*3)%6)?white:c,.23,screen*.78,true)
        line([x,y,k],m,'#737797',.038,.91)
        line([a[0],y+.98,a[2]],m,c,.052,pow,true)
      }
     }
    }
    if(bay){
      // The wheel faces the booth from the far end of the mezzanine.
      if(rear){
        const hub=[0,7.35,11.89],R=4.35
        glow(hub,7.65,6.62,hue,.78*light)
        for(let s of [-1,1])line([s*2.96,2.3,11.77],hub,'#55557e',.27,1)
        for(let i=0;i<5;i++)ring(hub,R-i*.14,1,i%2?hue:cyan,.049,pow,true,64)
        for(let j=0;j<8;j++){
          const theta=t*.094+j*tau/8,x=Math.cos(theta),y=Math.sin(theta)
          const tip=[x*R,hub[1]+y*R,hub[2]],c=j%2?accent:cyan
          for(let s of [-1,1]){
           const end=[tip[0]+s*y*.21,tip[1]-s*x*.21,tip[2]]
           line(hub,end,c,.135,pow,true)
           line([x*R*.34,hub[1]+y*R*.34,hub[2]],[R*Math.cos(theta+s*.77),hub[1]+R*Math.sin(theta+s*.77),hub[2]],hue,.045,pow)
          }
          for(let l=1;l<9;l++)lens([x*.47*l,hub[1]+y*.47*l,hub[2]],.067,white)
          const [u,v,k]=tip
          panel(u,v-.35,k,.68,.54,'#131033')
          panel(u,v-.27,k,.54,.32,'#453371')
          for(const side of [-1,1])line([u+side*.63,v+.07,k],[u+side*.63,v-.93,k],c,.064,pow,true)
          line([u-.68,v+.06,k],[u+.68,v+.06,k],white,.075,pow,true)
          line([u-.68,v-.89,k],[u+.68,v-.89,k],c,.14,pow,true)
        }
        lens(hub,.72,'#131026');ring(hub,.58,1,white,.09,pow,true,28);ring(hub,.34,1,hue,.16,pow,true,24)
      }
      for(const j of [0,1]){
       const pts=[]
       for(let i=0;i<=54;i++){
        const a=i*.178+j*.68
        pts.push([7.6+1.28*Math.cos(a)-Math.max(i-45,0)*.17,8.38-i*.139+j*.28,1.61+1.78*Math.sin(a)+j*.87])
       }
       path(pts,'#251f49',.64,1);path(pts,j?hue:cyan,.46,pow,true);path(pts,white,.092,pow*.74,true)
      }
      for(let i=0;i<3;i++)ring([0,9.3+i*.32,.94],6.6-i*.55,0,i%2?hue:accent,.064,pow,true)
      for(let j=0;j<4;j++){
       const x=(j%2?1:-1)*(j<2?3.35:5.09),k=j<2?(rear?5:-4.96):1.45
       const y=6.25+j*.42+Math.sin(t*.64+j)*.25,p=[x,y,k]
       line([x,12,k],p,'#8987a3',.028,.78);ball(p,j<2?.83:1.04,j%2?cyan:hue,true)
       ring(p,j<2?.92:1.15,0,white,.035,pow,true)
      }
    }else{
      // Suspended 2026-style LED globe with horizontal kinetic halos.
      const rig=[0,4.87+Math.sin(t*.42)*.12,-.55]
      glow(rig,5.28,2.38,hue,light*.71)
      for(let i=0;i<7;i++){
       const r=1.03+i*.49,y=rig[1]+.18+i*.164+Math.cos(i*.9+t)*.11
       const pts=arc([0,y,rig[2]],r,0,60)
       path(pts,'#100d23',.13,1)
       path(pts,i%2?hue:cyan,.067,pow,true)
       for(let j=0;j<60;j+=4)lens(pts[j],.047,light>0?white:'#332f48')
      }
      for(let i=0;i<12;i++){
       const a=i*tau/12,x=Math.cos(a),d=Math.sin(a)
       line([x*3.7,6.03,d*3.7-.55],[x*5.6,6.5,d*5.6-.55],i%2?accent:cyan,.081,pow,true)
       if(!reduced&&show.lasers!==false&&i%2)line([x*3.43,5.74,d*3.43-.55],[-x*3.95,.19,-d*3.95-.55],white,.021,light*.65,true)
      }
      ball(rig,1.03+pulse*.05,hue)
      glow(rig,1.55,1.54,hue,light*.22)
    }
    ctx.globalCompositeOperation='lighter'
    if(bay&&light>0)for(let j=0;j<12;j++){
      const a=tau*j/12,x=Math.cos(a)*5.28,k=1.37+Math.sin(a)*5.31
      const start=[x,9.23,k],end=[x+Math.sin(t*.6+a)*1.35,.16,k+Math.cos(t*.71+a)*.91]
      const c=j%2?cyan:hue
      line(start,end,c,.072,(.19+pulse*.18)*light,true)
      glow(end,.72,.14,c,.35*light)
    }
    for(const s of [-1,1]){
     const c=s>0?accent:cyan
     for(let i=0;i<6&&light>0;i++){
       const from=[s*(1.81+i*.98),bay?8.25:5.69,z+dir*2.26],x=s*(.54*i+Math.sin(t*.61+i)*2.8),d=z+dir*(7.3+i*.51)
       for(let j=1;j<=3;j++)poly([from,[x-j*.46,.1,d],[x+j*.46,.1,d]],i%2?c:hue,(.051+pulse*.042)*light)
       glow(from,.83,.61,c,light);lens(from,.062,white)
     }
     if(show.lasers!==false&&!reduced)for(let i=0;i<5;i++){
       const k=i*dir*.18
       line([s*5.91,1.81+i*.08,z+dir*2],[-s*5.61,4.11+i*.5+Math.sin(t*1.3+s+i*.14),z+dir*10+k],bay?c:i%2?white:hue,.015,gain*.77,true)
     }
    }
    if(show.smoke&&!reduced)for(let i=0;i<10;i++)glow([i-4.5,1.04+Math.sin(i+t*.39)*.72,z+dir*5.4],2.31,1.62,i%2?cyan:hue,gain*.31)
    ctx.globalCompositeOperation='source-over'
  }
  function frame(now){
    raf=requestAnimationFrame(frame);
    const reduced=!!state.reduced;
    if(!w||!h||!visible||document.hidden||now-last<(reduced?78:38))return;
    if(!reduced)t+=Math.min((now-last)*.001,.11);
    last=now;
    const show=state.show||{}, hue=hex(show.hue,'#9451ff'),pink='#ff37bc',blue='#416aff';
    const boothCam=state.camera==='Booth'||(venue==='marquee'&&state.camera==='Gallery'), balcony=state.camera==='Balcony';
    const n=clamp((1.4-w/h)/.96);
    eye=boothCam?[1.26,3.34,-7.36]:balcony?[4.17-n*2,5.45,7.83+n*3.2]:[0,2.2,7.28+n*3.67];
    look=unit(sub(boothCam?[0,1.82,1]:[0,2.06,-3.46],eye));
    right=unit(cross(look,[0,1,0]));up=cross(right,look);
    f=h/(2*Math.tan((41+n*38+(boothCam||balcony?6:0))*Math.PI/360));
    const z=boothCam?10.5:-7.47, dir=boothCam?-1:1;
    const level=clamp(+state.level||0);
    const beat=level>0&&Number.isFinite(state.beat)?state.beat+clamp((now-stamp)/1000,0,.5)*(state.bpm||124)/60:t*2;
    const pulse=!reduced&&show.reactive!==false?Math.exp(-6*(beat-Math.floor(beat)))*Math.min(level*8,1):0;
    const gain=clamp(state.intensity??1)*(reduced?.66:1), light=(show.lights===false?0:gain);
    if(venue!=='prism')singapore(now,show,hue,level,beat,pulse,gain,light,reduced)
    else {
    const background=ctx.createLinearGradient(0,0,0,h);
    background.addColorStop(0,'#0a081d');background.addColorStop(.49,'#170d31');background.addColorStop(1,'#060615');
    ctx.fillStyle=background;ctx.globalAlpha=1;ctx.fillRect(0,0,w,h);
    panel(0,3.49,z,7,3.5,'#090719');
    for(let j=0;j<14;j++){
      const a=z+dir*j,b=a+dir;
      line([-6.5,0,a],[6.5,0,a],'#4e427e',.012,.39);
      for(let x=-6;x<=6;x++)line([x,0,a],[x,0,b],'#514082',.011,.4);
    }
    for(const s of [-1,1]){
      const c=s===1?pink:blue;
      glow([s*4.82,3.45,z],5,5,c,.69*light);
      glow([s*3.46,.1,z+dir*7.51],2.61,.92,c,.37*light);
      for(let i=0;i<6;i++){
        const depth=z+dir*(.43+i*2.57);
        const a=[s*6.13,0,depth],b=[s*6.13,5.06,depth],d=[s*4.34,6.58,depth];
        line(a,b,'#19142e',.4);line(b,d,'#201738',.4);
        line(a,b,c,.047,light,true);line(b,d,c,.047,light,true);
        line(d,[s*1.45,6.58,depth],hue,.041,light,true);
        line([s*4.78,0,depth],[s*4.78,0,depth+dir*2.57],c,.023,light,true);
      }
      for(let i=0;i<10;i++){
        const y=1.52+i*.45;
        line([s*4.81,y,z],[s*5.68,y,z],c,.14,light,true);
      }
    }
    panel(0,3.87,z,4.46,2.19,'#090622');
    if(show.led!==false){
      const g=.35+.65*gain;
      glow([0,3.87,z],5.9,3.51,hue,.84*g);
      glow([2.21,3.89,z],2.91,2.08,pink,.37*g);
      glow([-2.21,3.89,z],2.91,2.08,blue,.43*g);
      for(let j=0;j<6;j++){
        const size=.52+((j+t*.68)%6)*.256;
        for(const s of [-1,1]){
          const join=[s*size*2,3.87,z],c=s>0?'#ffa6df':'#9adfff';
          for(const q of [-1,1])line([0,3.87+q*size,z],join,c,.032,g*size*.36,true);
        }
      }
      ctx.lineCap='round';
      for(let i=-4;i<=4;i++){
        const length=.18+.59*Math.abs(Math.cos(i*.89))*(1-Math.abs(i)*.13)+pulse*.26;
        line([i*.245,3.87-length,z],[i*.245,3.87+length,z],'#ffffff',.126,g,true);
      }
      ctx.lineCap='butt';
      glow([0,0,z+dir*6.5],2.45,1.97,hue,.44*g);
    }
    if(!boothCam){
      panel(0,.32,-3.22,5.12,.32,'#17102d');
      poly([[-5.12,.64,-3.22],[5.12,.64,-3.22],[5.12,.64,z],[-5.12,.64,z]],'#221941');
      for(let i=0;i<3;i++){
        const x=5-.28*i,y=.61-i*.232,k=-3.21+.32*i;
        line([-x,y,k],[x,y,k],i===1?pink:hue,.053,.27+.73*light,true);
      }
    }
    ctx.globalCompositeOperation='lighter';
    for(const s of [-1,1]){
      const c=s>0?pink:blue;
      if(light>0)for(let j=0;j<4;j++){
        const start=[s*(1.07+j*1.27),6.19,z+dir*.84];
        const x=s*(j*.88+Math.sin(t*.73+j*3.1)*2.12);
        const end=[x,.01,z+dir*(7+j*.63)],p=project(start),q=project(end);
        if(!p||!q)continue;
        const beam=ctx.createLinearGradient(p[0],p[1],q[0],q[1]);
        const color=j%2?c:hue;
        beam.addColorStop(0,color);beam.addColorStop(.6,color+'50');beam.addColorStop(1,color+'00');
        for(let i=1;i<=3;i++)poly([start,[x-.42*i,end[1],end[2]],[x+.42*i,end[1],end[2]]],beam,(.21+pulse*.1)*light);
        glow(start,.66,.68,color,.9*light);lens(start,.083,'#eceaff');
      }
      if(show.lasers!==false&&!reduced)for(let j=0;j<6;j++){
        line([s*3.91,1.21,z+dir*4.13],[-s*(1.27+j*.98),2.34+Math.sin(t+1.72*s+j*.18)*1.32+j*.61,z+dir*10.13],j===2?'#4beaff':c,.014,gain*.8,true);
      }
    }
    if(show.smoke&&!reduced)for(let i=0;i<8;i++){
      glow([-5.71+1.6*i+Math.sin(t*.6+i),.48+Math.sin(t*.54+i)*.36,z+dir*5.44],2.1,1.28,i%2?hue:'#c8bcff',.22*gain);
    }
    ctx.globalCompositeOperation='source-over';
    }
    const people=(state.people||[]).slice(0,3);
    for(const key of move.keys())if(!people.some(p=>p.id===key))move.delete(key);
    const dj=people.find(p=>p.role==='dj');
    if(!boothCam){
      if(dj)dancer(dj,beat,reduced);
      booth();
      if(show.led!==false)for(let i=0;i<36;i++){
        const x=(i-17.5)*.116, y=.061+Math.abs(Math.sin(i*2.37+t*1.63))*(.184+pulse*.11);
        line([x,1.14-y,-3.66],[x,1.14+y,-3.66],i%5? hue:'#ffc3ff',.072,.46+.54*gain);
      }
    }
    for(const p of people.filter(p=>p.role!=='dj').sort((a,b)=>dir*(a.z-b.z)))dancer(p,beat,reduced);
    if(boothCam){booth();if(dj)dancer(dj,beat,reduced);}
    ctx.globalAlpha=1;
  }
  raf=requestAnimationFrame(frame);
  return {update(next){state=next||{};stamp=performance.now()},dispose(){cancelAnimationFrame(raf);observer.disconnect();vis?.disconnect();move.clear();canvas.remove()}};
}
