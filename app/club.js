import {createHumans} from './humans.js'
import * as THREE from 'three';

const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const num = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const TAU = Math.PI * 2;
const colors = ['#c495ff', '#69e7ff', '#ff76c4'];
const uniforms = `
  uniform vec3 hue;
  uniform float time, pulse, level, lights, lasers, smoke, led, intensity, house;
  vec3 tint(float index){
    if(index>4.5) return mix(vec3(1.,.59,.18),hue,.13);
    if(house>1.5 && index<1.5) return mix(index<.5?vec3(.21,.41,1.):vec3(1.,.31,.14),hue,.28);
    if(house>.5 && index<1.5) return mix(index<.5?vec3(.05,.68,1.):vec3(1.,.075,.19),hue,.25);
    if(index < .5) return mix(vec3(.27,.4,1.), hue, .3);
    if(index < 1.5) return mix(vec3(1.,.1,.59),hue,.21);
    if(index < 2.5) return hue;
    if(index < 3.5) return vec3(.12,.81,1.);
    return vec3(.91,.87,1.);
  }
`;

const planeVertex = `
  varying vec2 coord;
  varying vec3 world;
  void main(){
    coord=uv;
    world=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }
`;

// The floor samples a rough, projected reflection field instead of rendering a second camera.
const floorFragment = uniforms + `
  varying vec3 world;
  uniform sampler2D grain;
  void main(){
    vec2 p=world.xz;
    vec2 cells=abs(fract(p / 1.18)-.5);
    float seam=smoothstep(.476,.505,max(cells.x,cells.y));
    float n=texture2D(grain, p*vec2(.12,.8)).r;
    float v=texture2D(grain, p*vec2(.019,.11)).r;
    vec3 d=normalize(world-cameraPosition);
    d.y*=-1.;
    float depth=abs(sign(d.z)*9.4+2.-p.y)/max(.001,abs(d.z));
    vec3 q=world + depth*d;
    q.x+=(n-.5)*.7+(v-.5)*.37;
    q.y+=(n-.5)*.4;
    float panel=exp(-abs(q.y-3.7)*.9-abs(q.x)*.28);
    float rails=exp(-abs(abs(q.x)-4.9)*2.)*(1.-smoothstep(1.,7.,q.y));
    float stepLight=exp(-abs(abs(p.x)-4.58)*2.2);
    float center=exp(-abs(p.x)*.74);
    float streak=.45+.65*n+.26*v;
    vec3 neon=mix(tint(0.),tint(1.),smoothstep(-3.,3.,p.x));
    vec3 c=vec3(.023,.019,.055);
    c+=led*(tint(2.)*.29+vec3(.07))*panel;
    c+=lights*neon*(.38*rails+.13*stepLight+.03);
    c+=.16*tint(2.)*center*exp(-abs(p.y+2.)*.6)*led;
    if(house>.5){
      float angle=atan(p.y,p.x);
      float ripple=exp(-abs(length(p*vec2(1.,.79))-3.8+.05*n)*2.65);
      float reflection=pow(.5+.5*cos(angle*22.+time*1.4+v),4.)*.3+.11;
      c+=lights*ripple*reflection*mix(tint(3.),hue,.6);
      if(house>1.5)c+=tint(5.)*.14*panel*led;
    }
    c*=.35+.65*intensity+level*.09+pulse*.09;
    c*=streak*(1.-seam*.51);
    gl_FragColor=vec4(c,1.);
  }
`;

const screenFragment = uniforms + `
  varying vec2 coord;
  uniform float strip;
  void main(){
    vec2 p=(coord-.5)*2.;
    vec3 neon=mix(tint(0.),tint(1.),smoothstep(-1.,1.,p.x));
    vec3 c=vec3(.017,.013,.039);
    if(led>.5){
      if(strip>3.5){
        // Mirrored tile highlights around the overhead canopy.
        vec2 pixel=floor(coord*vec2(26.,16.));
        vec2 uv=fract(coord*vec2(26.,16.));
        float glint=.5+.5*sin(dot(pixel,vec2(3.91,.67))+time*1.2);
        float tile=step(.1,uv.x)*step(.1,uv.y);
        c+=tile*mix(hue,vec3(1.),glint)*(.12+pow(glint,8.)*.9)*lights;
      } else if(strip>2.5){
        // Luminous globe with long ribbons rolling over its curved surface.
        float a=coord.x*6.2831853;
        float r=sin(a*4.+time*.94+cos(a*3.+time)*.82);
        float v=p.y+.27*r+.06*sin(a*9.-time);
        float edge=pow(.5+.5*cos(v*17.+time*1.6),8.);
        float hueShift=.5+.5*sin(a*2.+p.y*2.8+time*.6);
        c+=mix(tint(3.),hue,hueShift)*(.46+.37*r+.24*edge);
        c+=vec3(.45,.67,1.)*(edge*.67+.25*pow(abs(p.y),2.));
        c*=.84+.16*step(.18,fract(coord.y*88.));
      } else if(strip>1.5){
        float a=coord.x*69.+time*1.9;
        float wave=abs(p.y+.52*sin(a*.4));
        c+=mix(tint(0.),hue,.52+.47*cos(a))*(.55+.38*cos(a+p.y*2.9));
        c+=vec3(.73,.79,1.)*exp(-wave*8.);
      } else if(strip>.5){
        float i=floor(coord.x*60.);
        float h=.17+.56*abs(sin(i*8.15+sin(time*1.8)))*(.42+level+pulse*.45);
        float y=abs(p.y);
        float bar=(1.-smoothstep(h-.07,h+.07,y))*step(.19,fract(coord.x*60.));
        c+=mix(neon,hue,.35)*(bar*.92+.1);
      } else if(house>1.5){
        // Animated fan of facets spreading out behind the stage.
        vec2 r=vec2(p.x*2.16,p.y+.42);
        float d=length(r), a=atan(r.y,r.x);
        float spoke=abs(cos(a*19.+.34*sin(time)));
        float sharp=pow(spoke,15.);
        float stripes=pow(.5+.5*cos(17.*d-time*2.8+spoke*4.),6.);
        float edge=exp(-abs(d-(.28+.54*spoke))*21.);
        vec3 gold=mix(tint(5.),tint(1.),.5+.5*cos(a*9.+time));
        c+=mix(hue,tint(0.),.36)*(.12+.42*stripes+.33*sharp);
        c+=gold*(edge+.92*sharp+.34*stripes)*smoothstep(.18,.45,d);
        c+=vec3(1.,.73,.46)*exp(-abs(d-.29)*32.);
        c*=.74+.26*step(.03,fract(coord.x*27.));
      } else if(house>.5){
        vec2 r=p*vec2(2.18,1.);
        float d=length(r);
        float curve=sin(3.9*d-time*1.2+1.5*sin(3.*r.x+time*.39));
        float wave=abs(r.y+curve*.49);
        c+=mix(hue,tint(3.),.42+.28*cos(r.x*4.-time))*(.18+.57*exp(-wave*2.7));
        c+=vec3(.53,.79,1.)*exp(-wave*18.);
        c+=tint(1.)*exp(-abs(d-.91-.13*curve)*9.)*.4;
      } else {
        // A receding prism with a glowing, nine-band equalizer in the center.
        vec2 r=vec2(p.x*1.76,p.y);
        float d=abs(r.x)*.77+abs(r.y);
        float band=fract(log2(max(d,.1))*2.2-time*.21+pulse*.05);
        float beam=exp(-min(band,1.-band)*17.);
        float fade=smoothstep(.66,1.34,d);
        float fog=exp(-abs(d-.76)*2.4);
        c+=mix(neon,hue,.49)*(.09+fog*.4+fade*beam*.91);
        c+=neon*(.35*exp(-abs(p.y)*6.)+.19*(1.-abs(p.x)));
        float i=floor(r.x*8.7+.5);
        float bh=.09+.31*abs(cos(i*.93))*(1.-abs(i)*.145);
        bh+=(.25*level+.11*pulse)*abs(cos(i*2.43+time*1.96));
        float line=length(vec2(r.x-i/8.7,max(abs(r.y)-bh,0.)));
        if(abs(i)<4.5){
          c+=vec3(.92,.92,1.)*(1.-smoothstep(.025,.04,line));
          c+=hue*.45*exp(-line*11.);
        }
        float px=clamp(1.-fwidth(coord.y)*120.,0.,1.);
        c*=1.-.18*px*(1.-smoothstep(.0,.14,fract(coord.y*120.)));
      }
      c*=.46+.54*intensity+level*.13+pulse*.12;
    }
    gl_FragColor=vec4(c,1.);
  }
`;

const hazeFragment = uniforms + `
  varying vec2 coord;
  uniform sampler2D grain;
  void main(){
    vec2 p=coord;
    float a=texture2D(grain, p*vec2(.026,.012)+vec2(time*.002,-time*.001)).r;
    float b=texture2D(grain, p*vec2(.054,.04)+vec2(-time*.003,-time*.0023)+a*.005).r;
    float w=pow(.64*a+.36*b,2.);
    float edge=sin(p.x*3.14159)*(1.-smoothstep(.18,1.,p.y));
    vec3 c=mix(tint(0.),tint(1.),p.x);
    c=mix(c,hue,.35);
    gl_FragColor=vec4(c,smoke*edge*(.08+.66*w)*intensity*(.35+lights*.65));
  }
`;

// Trims and light shafts are camera-facing ribbons, batched into one additive draw.
const beamVertex = uniforms + `
  attribute vec3 startPoint, endPoint;
  attribute vec4 style;
  attribute float kind;
  varying vec2 coord;
  varying vec3 rgb;
  varying float mode;
  void main(){
    float y=position.y;
    vec3 start=(modelMatrix*vec4(startPoint,1.)).xyz;
    vec3 end=(modelMatrix*vec4(endPoint,1.)).xyz;
    float phase=position.z;
    mode=kind;
    float amount=.28+lights*(.72+pulse*.19);
    if(kind>.5 && kind<1.5) {
      end.x+=sin(time*.6+phase)*2.45;
      end.z+=cos(time*.71+phase)*1.4;
      amount=lights*(.72+pulse*.42+level*.23);
    }
    if(kind>1.5){
      end.y+=sin(time*.86+phase)*1.41;
      end.x+=cos(time*.55+phase)*1.72;
      amount=lasers*(.83+pulse*.17);
    }
    vec3 c=mix(start,end,y);
    vec3 viewDir=normalize(cameraPosition-c);
    vec3 axis=normalize(cross(normalize(end-start),viewDir));
    vec3 world=c+axis*position.x*mix(style.x,style.y,y)+viewDir*.018;
    rgb=tint(style.w)*style.z*amount*intensity;
    coord=position.xy;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }
`;
const beamFragment = `
  varying vec2 coord;
  varying vec3 rgb;
  varying float mode;
  void main(){
    float dist=abs(coord.x);
    float a=.49*exp(-dist*4.)+1.3*(1.-smoothstep(.014,.096,dist));
    if(mode>.5 && mode<1.5){
      a=pow(1.-dist,1.34)*pow(1.-coord.y,.83)*(.55+.9*exp(-coord.y*7.));
    }
    if(mode>1.5){
      a=(exp(-dist*3.)+.6*(1.-smoothstep(.01,.14,dist)))*(1.-.64*coord.y);
    }
    gl_FragColor=vec4(rgb,a);
  }
`;

function ribbons(scene, u) {
  const attrs = {position: [], startPoint: [], endPoint: [], style: [], kind: []};
  function add(a,b,tone=2,width=.16,brightness=1,type=0,far=width,phase=0){
    for (const [x,y] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]){
      attrs.position.push(x,y,phase);
      attrs.startPoint.push(...a); attrs.endPoint.push(...b);
      attrs.style.push(width,far,brightness,tone); attrs.kind.push(type);
    }
  }
  function finish(){
    const g=new THREE.BufferGeometry();
    for(const [key,data] of Object.entries(attrs)){
      g.setAttribute(key,new THREE.Float32BufferAttribute(data,key==='style'?4:key==='kind'?1:3));
    }
    const m=new THREE.ShaderMaterial({
      uniforms:u,vertexShader:beamVertex,fragmentShader:beamFragment,transparent:true,
      side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending,forceSinglePass:true
    });
    const mesh=new THREE.Mesh(g,m);
    mesh.frustumCulled=false; mesh.renderOrder=4;scene.add(mesh);
  }
  return {add,finish};
}

function room(scene,u) {
  const beams=ribbons(scene,u), line=beams.add;
  const boxes=[], dummy=new THREE.Object3D();
  function box(x,y,z,w,h,d,color=0x1c182b,roll=0){
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.z=roll;dummy.updateMatrix();
    boxes.push([dummy.matrix.clone(),new THREE.Color(color)]);
  }
  function surface(x,y,z,w,h,fragment,strip=0,angle=0){
    const haze=fragment===hazeFragment;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.ShaderMaterial({
      uniforms:{...u,strip:{value:strip}},vertexShader:planeVertex,fragmentShader:fragment,
      transparent:haze, depthWrite:!haze,blending:haze?THREE.AdditiveBlending:THREE.NormalBlending,
      side:haze?THREE.DoubleSide:THREE.FrontSide,forceSinglePass:true
    }));
    mesh.position.set(x,y,z);
    mesh.rotation.y=angle;
    if (fragment===floorFragment) mesh.rotation.x=-Math.PI/2;
    if(haze)mesh.renderOrder=3;
    scene.add(mesh);
  }
  surface(0,0,2,14,22,floorFragment);
  surface(0,3.81,-7.63,8.88,4.55,screenFragment);
  surface(0,3.67,12.31,8.88,4.55,screenFragment,0,Math.PI);
  surface(0,1.14,-3.795,4.18,.66,screenFragment,1);
  surface(0,1.58,-2.52,12.9,3.16,hazeFragment);
  surface(0,1.03,-1.2,12.9,2.06,hazeFragment);
  box(0,3.52,-8.03,14,7.1,.31);
  box(0,3.52,12.63,14,7.1,.31);
  box(0,7.08,2.25,14,.26,21.7);
  // The DJ riser, steps, booth and twin decks.
  box(0,.3,-5.6,11.2,.6,4.6,0x242035);
  box(0,.19,-3.1,9.6,.38,.42);
  box(0,.08,-2.7,8.7,.16,.42);
  for(let i=0;i<3;i++){
    const w=5.52-i*.65, y=.57-.217*i, z=-3.28+.4*i;
    line([-w,y,z],[w,y,z],i===1?1:2,.134,1.28);
  }
  box(0,1.11,-4.31,4.4,1.02,1,0x19172b);
  box(0,1.66,-4.31,4.6,.09,1.12,0x443459);
  line([-2.29,1.636,-3.735],[2.29,1.636,-3.735],2,.2,1.5);
  line([-2.29,1.636,-4.89],[2.29,1.636,-4.89],3,.16,.8);
  for(const s of [-1,1]){
    const accent=s>0?1:0;
    box(6.92*s,3.5,2.2,.26,7.1,21.5);
    for(let i=-6;i<=12;i+=3){
      box(6.47*s,3.47,i,.62,6.98,.52,0x272339);
      box(5.9*s,6.13,i,.37,2.25,.6,0x302841,s*.74);
      line([6.13*s,.42,i],[6.13*s,5.1,i],accent,.22,.84);
      line([6.13*s,5.1,i],[4.36*s,6.71,i],accent,.22,.86);
      line([4.36*s,6.71,i],[2.41*s,6.71,i],2,.17,.81);
      box(0,6.85,i,10.9,.28,.44);
      for(let j=0;j<3;j++){
        const z=i+.65+j*.73;
        box(6.67*s,2.65,z,.3,5.2,.36);
        line([6.5*s,.69,z],[6.5*s,4.49-(j%2)*1.41,z],2,.18,.44);
      }
    }
    for(const dy of [.24,1.04,3.7]){
      line([6.06*s,dy,-7.54],[6.06*s,dy,12.25],accent,.22,.87);
    }
    for(let j=0;j<9;j++){
      const y=1.45+j*.52;
      box(5.16*s,y,-7.36,1.02,.38,.54);
      line([4.79*s,y,-7.07],[5.51*s,y,-7.07],accent,.26,1.01);
    }
    line([4.47*s,1.5,-7.6],[4.47*s,6.14,-7.6],2,.16,.81);
    line([4.47*s,6.14,-7.6],[0,6.14,-7.6],accent,.16,.81);
    line([4.68*s,.022,-2.54],[4.68*s,.022,10.5],accent,.12,.82);
    // Speaker stacks and suspended truss fixtures.
    for(let i=0;i<3;i++){
      const y=1.13+i*1.07;
      box(s*4.59,y,-4.66,1.14,1.03,.98,0x100e1b);
      box(s*4.59,y,-4.15,.98,.88,.05,0x27243a);
      box(s*4.59,y,-4.11,.67,.67,.049,0x0b0a15,Math.PI*.25);
      line([s*5.19,y-.42,-4.14],[s*5.19,y+.42,-4.14],accent,.14,.78);
    }
    for(let k=0;k<4;k++){
      const x=s*(.94+1.37*k),z=-5.94;
      box(x,6.47,z,.51,.55,.51,0x11101c);
      line([x-.19,6.17,z],[x+.19,6.17,z],4,.34,2.06);
      line([x,6.15,z],[s*(.43+1.34*k),.09,2.1-k],k%2===0?2:accent,.125,.49,1,2.04,k*3+s);
      line([x,6.39,8.91],[s*1.94,.13,-.36],accent,.113,.36,1,1.87,k*2+s);
    }
    for(let k=0;k<6;k++){
      line([s*3.49,1.29,-3.61],[-s*(1.2+k*1.19),2.48+k*.65,4.77],k===1?3:accent,.049,1.03,2,.093,s*1.73+k*.14);
    }
    box(s*.86,1.73,-4.41,.83,.07,.72,0x131324);
    for(let i=0;i<5;i++) {
      const x=s*(.1+.2*i);
      box(x,1.78,-4.58,.067,.09,.07,0x9693b0);
      line([x-.052,1.787,-4.71],[x+.052,1.787,-4.71],i%2?1:3,.06,.85);
    }
  }
  const shell=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial(),boxes.length);
  boxes.forEach(([matrix,color],i)=>{shell.setMatrixAt(i,matrix);shell.setColorAt(i,color);});
  scene.add(shell);
  beams.finish();
}

function noiseMap(){
  const data=new Uint8Array(128*128);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*256;
  const map=new THREE.DataTexture(data,128,128,THREE.RedFormat);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return map;
}

/** Mount a single room view. All show and attendance data belongs to the caller. */
export function createClub(container,venue='prism') {
  const canvas=document.createElement('canvas');
  const options={alpha:false,antialias:false,stencil:false,powerPreference:'low-power'};
  const context=canvas.getContext('webgl2',options);
  if(!context) throw new Error('3D requires WebGL 2');
  const renderer=new THREE.WebGLRenderer({...options,canvas,context});
  const house=venue==='zouk'?1:venue==='marquee'?2:0;
  canvas.setAttribute('aria-label',['Prism Room live dance floor','Zouk-inspired live dance floor','MARQUEE-inspired live dance floor'][house]);
  Object.assign(canvas.style,{display:'block',width:'100%',height:'100%',pointerEvents:'none'});
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x060416);
  scene.fog=new THREE.FogExp2(0x09051b,.029);
  const camera=new THREE.PerspectiveCamera(43,1,.1,45);
  const hemi=new THREE.HemisphereLight(0xd9dfff,0x874daf,1.55);
  const pink=new THREE.DirectionalLight(0xff70bc,1.94), blue=new THREE.DirectionalLight(0x618bff,1.92);
  pink.position.set(4,3,-4); blue.position.set(-5,4,3.5);
  scene.add(hemi,pink,blue);
  const u={grain:{value:noiseMap()},hue:{value:new THREE.Color()}};
  for(const key of ['time','pulse','level','lights','lasers','smoke','led','intensity'])u[key]={value:0};
  u.house={value:house};
  let animate;
  if(house)animate=arena(scene,u,house===2);
  else room(scene,u);
  const cast=createHumans(scene);
  let spin=0, tilt=0, dragging=null;
  const drag=e=>{
    if(e.target!==container)return;
    dragging=[e.clientX,e.clientY,spin,tilt];container.setPointerCapture(e.pointerId);
  }
  const look=e=>{
    if(!dragging)return;
    spin=clamp(dragging[2]+(e.clientX-dragging[0])/width*3,-.94,.94);
    tilt=clamp(dragging[3]+(e.clientY-dragging[1])/height*1.54,-.64,.64);
    lastCam='';
  }
  const end=()=>{dragging=null};
  const reset=()=>{spin=tilt=0;lastCam=''};
  const events=[['pointerdown',drag],['pointermove',look],['lostpointercapture',end],['dblclick',reset]];
  for(const ev of events)container.addEventListener(...ev);
  let state={}, lastUpdate=0, raf=0, disposed=false, paused=false, visible=true;
  let lastTime=0, lastFrame=0, lastCam='', lastColor='', danceClock=0;
  let width=0,height=0, quality=1, frameTime=0, count=0;
  const target=new THREE.Vector3();
  function resize(){
    width=container.clientWidth;height=container.clientHeight;
    if(!width||!height)return;
    const dpi=Math.min(window.devicePixelRatio||1,1.75,Math.sqrt(1690000/(width*height)))*quality;
    renderer.setSize(Math.max(1,Math.round(width*dpi)),Math.max(1,Math.round(height*dpi)),false);
    lastCam='';
  }
  function frame(now){
    if(disposed||paused)return;
    raf=requestAnimationFrame(frame);
    if(!visible||document.hidden||width<2||height<2)return;
    const reduced=!!state.reduced;
    if((now-lastFrame)<(reduced?61:30))return;
    const elapsed=lastFrame?now-lastFrame:33;
    const dt=Math.min(elapsed*.001,.1);
    lastFrame=now;
    if(!reduced && elapsed<220 && quality>.6){
      frameTime+=elapsed;count++;
      if(count>=54){
        if(frameTime/count>56){quality*=.76;resize();}
        count=0;frameTime=0;
      }
    }
    const aspect=width/height, cam=state.camera||'Floor';
    if(lastCam!==cam){
      lastCam=cam;
      const narrow=clamp((1.45-aspect)/1.02);
      camera.aspect=aspect;
      camera.fov=clamp(43+(1.45-aspect)*36,39,84);
      if(house){
        venueCamera(camera,target,venue,cam,narrow);
      }else if(cam==='Gallery'){
        camera.position.set(-3.92,2.62,3.13+narrow*3.4);
        target.set(0,2.86,-5.16);
        camera.fov+=9;
      }else if(cam==='Booth'){
        camera.position.set(1.25,3.36,-7.32);
        target.set(0,1.72,.93);
        camera.fov+=6;
      }else if(cam==='Balcony'){
        camera.position.set(4.15-narrow*1.6,5.32,6.78+narrow*3.86);
        target.set(-.18,1.83,-2.38);
        camera.fov+=5;
      }else{
        camera.position.set(0,2.12+narrow*.43,7.27+narrow*4.13);
        target.set(0,2.21,-3.94);
      }
      camera.lookAt(target);camera.rotateY(spin);camera.rotateX(tilt);camera.updateProjectionMatrix();
    }
    const show=state.show||{}, gain=clamp(num(state.intensity,1));
    if(!reduced)lastTime+=dt;
    u.time.value=lastTime;
    animate?.(lastTime);
    const hz=clamp(num(state.bpm,124)/60,.5,4);
    const liveBeat=num(state.beat,0)+Math.min(.48,(now-lastUpdate)*.001)*hz;
    const energy=clamp(num(state.level));
    if(energy>.001 && Number.isFinite(state.beat))danceClock=liveBeat;
    else danceClock+=dt*hz;
    const reactive=show.reactive!==false&&!reduced;
    u.level.value=reactive?energy:0;
    u.pulse.value=reactive&&energy>.001?Math.exp(-6*(liveBeat-Math.floor(liveBeat)))*Math.min(1,energy*10):0;
    u.lights.value=show.lights!==false?1:0;
    u.lasers.value=show.lasers!==false&&!reduced?1:0;
    u.smoke.value=show.smoke&&!reduced?1:0;
    u.led.value=show.led!==false?1:0;
    u.intensity.value=(reduced?.65:1)*gain;
    const color=/^#[\da-f]{6}$/i.test(show.hue)?show.hue:'#9159ff';
    if(lastColor!==color){
      lastColor=color;u.hue.value.set(color).convertLinearToSRGB();pink.color.set(color);
    }
    pink.intensity=.42+u.lights.value*gain*1.56;
    blue.intensity=.56+u.lights.value*gain*1.46;
    cast.update((state.people||[]).slice(0,3),danceClock,lastTime,dt,reduced,state.selfId,p=>
      p.role==='dj'?{x:0,y:.6,z:-5.18,angle:0,scale:1}:
        {x:clamp(num(p.x),-1,1)*3.34,y:0,z:clamp(num(p.z),-1,1)*2.37+.26,angle:Math.PI+num(p.x)*.37,scale:1});
    renderer.render(scene,camera);
  }
  function fail(){
    if(disposed||paused)return;
    paused=true;
    cancelAnimationFrame(raf);
    container.dispatchEvent(new CustomEvent('cluberror',{bubbles:true}));
  }
  const observer=new ResizeObserver(resize);
  const visibility=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;
  }):null;
  function dispose(){
    if(disposed)return;
    disposed=true;cancelAnimationFrame(raf);
    canvas.removeEventListener('webglcontextlost',fail);
    observer.disconnect();visibility?.disconnect();
    cast.dispose();for(const ev of events)container.removeEventListener(...ev);
    const resources=new Set();
    scene.traverse(o=>{
      if(o.isInstancedMesh)o.dispose();
      if(o.geometry)resources.add(o.geometry);
      if(o.material)resources.add(o.material);
    });
    for(const resource of resources)resource.dispose();
    u.grain.value.dispose();scene.clear();
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }
  try {
    container.appendChild(canvas);
    canvas.addEventListener('webglcontextlost',fail);
    observer.observe(container);visibility?.observe(container);resize();
    raf=requestAnimationFrame(frame);
  } catch (error){dispose();throw error;}
  return {
    update(next){state=next||{};lastUpdate=performance.now();},
    dispose
  };
}

// Venue architecture uses shared instanced solids and batched emissive profiles.
function fittings(parent,u) {
  const beams=ribbons(parent,u), solids=[], obj=new THREE.Object3D();
  const axis=new THREE.Vector3(1,0,0), delta=new THREE.Vector3();
  function save(c){
    obj.updateMatrix();solids.push([obj.matrix.clone(),new THREE.Color(c)]);
  }
  function box(x,y,z,w,h,d,c=0x1a182b,yaw=0){
    obj.position.set(x,y,z);obj.rotation.set(0,yaw,0);obj.scale.set(w,h,d);save(c);
  }
  function bar(a,b,thick=.1,c=0x4c4865,height=thick){
    delta.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    obj.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
    obj.scale.set(delta.length()+.014,height,thick);
    obj.quaternion.setFromUnitVectors(axis,delta.normalize());save(c);
  }
  function display(geometry,x,y,z,strip=0,fragment=screenFragment,yaw=0){
    const haze=fragment===hazeFragment;
    const mesh=new THREE.Mesh(geometry,new THREE.ShaderMaterial({
      uniforms:{...u,strip:{value:strip}},vertexShader:planeVertex,fragmentShader:fragment,
      transparent:haze,depthWrite:!haze,blending:haze?THREE.AdditiveBlending:THREE.NormalBlending,
      side:THREE.DoubleSide,forceSinglePass:true
    }));
    mesh.position.set(x,y,z);mesh.rotation.y=yaw;
    if(fragment===floorFragment)mesh.rotation.x=-Math.PI/2;
    if(haze)mesh.renderOrder=3;
    parent.add(mesh);return mesh;
  }
  function plane(x,y,z,w,h,strip=0,fragment=screenFragment,yaw=0){
    return display(new THREE.PlaneGeometry(w,h),x,y,z,strip,fragment,yaw);
  }
  function finish(){
    if(solids.length){
      const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial(),solids.length);
      solids.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});
      parent.add(mesh);
    }
    beams.finish();
  }
  return {box,bar,line:beams.add,display,plane,finish};
}

const radial=(r,a,y,z=0)=>[r*Math.cos(a),y,z+r*Math.sin(a)];
function arc(line,y,r,color,w=.16,power=1,steps=56,offset=0,length=TAU,z=0){
  for(let i=0;i<steps;i++){
    const a=offset+length*i/steps;
    line(radial(r,a,y,z),radial(r,a+length/steps,y,z),color,w,power);
  }
}

function arena(scene,u,marquee) {
  const kit=fittings(scene,u), {box,bar,line,plane}=kit;
  const w=marquee?12.2:10.7, rear=marquee?16:14.5, height=marquee?19.6:10.6;
  const depth=rear+9.6, mid=rear-depth/2, tone=marquee?5:3;
  scene.fog.density=marquee?.017:.023;
  plane(0,0,mid,w*2,depth,0,floorFragment);
  box(0,height/2,-9.57,w*2,height,.25);
  box(0,height/2,rear,w*2,height,.25);
  box(0,height,mid,w*2,.19,depth);
  for(const s of [-1,1]){
    box(s*w,height/2,mid,.25,height,depth);
    for(let i=-8;i<rear;i+=3){
      box(s*(w-.5),height/2,i,.57,height,.51,0x383043);
      line([s*(w-.81),.1,i],[s*(w-.81),height-.4,i],i%2?2:tone,.26,.52);
    }
  }
  const screenWidth=marquee?20:12, screenHeight=marquee?9.36:5.2;
  const screenY=marquee?5.73:4.02;
  plane(0,screenY,-9.28,screenWidth,screenHeight);
  plane(0,1.37,-2.91,16.4,2.74,0,hazeFragment);
  plane(0,1.05,1.43,19.4,2.1,0,hazeFragment);
  plane(0,1.37,6.15,18.7,2.74,0,hazeFragment);
  // T-shaped stage projects out from a wide performance and seating platform.
  box(0,.298,-7.56,screenWidth+.8,.6,3.67,0x332744);
  box(0,.298,-4.47,5.73,.6,2.56,0x3a3148);
  box(0,.19,-3.01,5.32,.38,.4);
  box(0,.08,-2.63,4.92,.16,.37);
  for(let k=0;k<3;k++){
    const y=.56-k*.216,z=-3.16+k*.38,x=2.81-k*.22;
    line([-x,y,z],[x,y,z],k===1?2:tone,.18,1.2);
  }
  box(0,1.11,-4.27,4.61,1.02,1,marquee?0x382535:0x574d5a);
  box(0,1.66,-4.27,4.76,.09,1.13,0x42384e);
  plane(0,1.14,-3.755,4.42,.77,1);
  line([-2.36,1.63,-3.68],[2.36,1.63,-3.68],tone,.2,1.57);
  line([-2.36,1.63,-4.86],[2.36,1.63,-4.86],2,.2,1.38);
  for(const s of [-1,1]){
    box(s*.86,1.735,-4.36,.88,.08,.73,0x110e21);
    for(let k=0;k<6;k++){
      const x=s*(.11+k*.21);
      box(x,1.8,-4.57,.09,.095,.095,0x747697);
      line([x-.055,1.793,-4.64],[x+.055,1.793,-4.64],k%2?1:3,.059,.94);
    }
    box(s*2.68,.876,-7.94,4.66,.55,1.23,0x3c243c);
    box(s*2.68,1.36,-8.45,4.66,.84,.34,0x502f45);
    line([s*.35,1.78,-8.23],[s*5,1.78,-8.23],tone,.19,.8);
    const x=s*(screenWidth*.5-.19);
    for(let k=0;k<6;k++){
      const y=screenHeight+1.15-k*.51;
      box(x,y,-6.77,.88,.48,.86,0x141424);
      line([x-.39,y-.219,-6.31],[x+.39,y-.219,-6.31],0,.076,.38);
    }
    for(let k=0;k<5;k++){
      const a=(.12+k*.185)*x, y=screenHeight+1.43;
      box(a,y+.24,-7.64,.48,.57,.5);
      line([a-.17,y-.06,-7.61],[a+.17,y-.06,-7.61],4,.32,1.8);
      line([a,y-.06,-7.61],[s*(1.47+k*.88),.08,3.37-k],k%2?2:tone,.11,.41,1,2.25,k*2+s);
      line([s*3.1,1.6,-5.72],[-s*(1+k*1.2),2.68+k*.55,5.42],marquee?2:4,.048,.93,2,.088,s*1.7+k*.11);
    }
  }
  // Raised banquettes and low tables surround a clear dance pit.
  for(const s of [-1,1]){
    for(let k=0;k<5;k++){
      const z=k*2.49-4.48, x=(k===0||k===4?4.99:5.46)*s;
      box(x,.237,z,2.28,.47,2.42,0x231c31);
      box(x+s*.59,.69,z,.84,.46,2.28,0x52283d);
      box(x+s*.94,1.03,z,.28,.61,2.32,0x512938);
      box(x-s*.44,.74,z,.14,.55,.15);
      box(x-s*.44,1.023,z,.8,.085,1.18,0x805255);
      line([x-s*1.155,.422,z-1.21],[x-s*1.155,.422,z+1.21],tone,.137,.89);
      line([x-s*.86,1.03,z-.57],[x-s*.86,1.03,z+.57],5,.076,.81);
    }
  }
  const tick=marquee?carnival(scene,u,kit):orbital(scene,u,kit);
  kit.finish();
  return tick;
}

function orbital(scene,u,kit){
  const {line,bar,box,plane,display}=kit;
  // Curved, open-front balcony and running fascia around the floor.
  const a0=-.68, length=Math.PI+1.36, r=7.02, z=1.61;
  const edge=(a,y,radius=r)=>radial(radius,a,y,z);
  const sections=52;
  for(let i=0;i<sections;i++){
    const a=a0+i*length/sections, b=a+length/sections;
    bar(edge(a,3.53,r+1.42),edge(b,3.53,r+1.42),2.82,0x2d253b,.53);
    bar(edge(a,4.69),edge(b,4.69),.069,0x786887);
    line(edge(a,4.748),edge(b,4.748),3,.123,.81);
    line(edge(a,3.21),edge(b,3.21),4,.112,.96);
    if(i%2===0){
      bar(edge(a,3.8),edge(a,4.71),.071);
      box(...edge(a,3.066,r+.34),.31,.32,.31);
    }
    if(i%4===0){
      const p=edge(a,2.95,r+.34);
      line(p,edge(a+2.38,.07,4.16),i%8===0?4:0,.085,.39,1,1.7,i);
    }
  }
  display(new THREE.CylinderGeometry(r-.12,r-.12,.55,64,1,true,Math.PI/2-a0-length,length),0,3.531,z,2);
  // Rear bar with lit shelves; two circular performance podiums.
  box(0,.62,10.56,11.22,1.24,1.3,0x472734);
  for(let j=0;j<4;j++){
    const y=1.24+j*.56;
    line([-5.68,y,9.87+j*.88],[5.68,y,9.87+j*.88],j===0?3:5,.18,1.03);
  }
  for(const s of [-1,1]){
    const pod=new THREE.Mesh(new THREE.CylinderGeometry(1,1,.74,24),new THREE.MeshLambertMaterial({color:0x302c3f}));
    pod.position.set(s*3.41,.37,5.84);scene.add(pod);
    arc((a,b,...style)=>{a[0]+=s*3.41;b[0]+=s*3.41;line(a,b,...style)},.743,1,3,.14,1,24,0,TAU,5.84);
    for(let j=0;j<7;j++){
      const x=s*(7.12+j*.41);
      box(x,3.89,-8.74,.32,6.33,.71,0x342d46);
      line([x,1.1,-8.35],[x,6.68,-8.35],j%2?1:0,.14,.93);
    }
    for(let j=0;j<5;j++){
      const at=-3.28+j*1.73;
      line([s*6.8,6.71,at],[-s*6.77,1.16,at+.43],4,.11,.72,1,.55,j+s*.83);
      line([s*5.62,6.57,at],[-s*5.6,.81,at+.1],4,.036,.71,2,.093,j+s*.81);
    }
  }
  const globe=display(new THREE.SphereGeometry(1.28,48,27),0,5.61,.4,3);
  bar([0,6.44,.4],[0,10.49,.4],.16);
  const hoops=[];
  for(let i=0;i<5;i++){
    const group=new THREE.Group(), r=1.53+i*.63;
    const tracks=ribbons(group,u);
    arc(tracks.add,0,r,i%2===0?4:3,.218,1.47,64);
    for(let j=0;j<8;j++)arc(tracks.add,.13,r+.097,2,.119,1.3,6,j*Math.PI/4,.51);
    group.position.set(0,6.51+i*.38,.4);
    scene.add(group);tracks.finish();hoops.push(group);
    for(let j=0;j<4;j++){
      const a=j*Math.PI/2+.49;
      bar(radial(r,a,6.56+i*.38,.4),radial(r,a,10.51,.4),.022,0x524861);
    }
  }
  for(let i=0;i<18;i++){
    const a=i*TAU/18;
    line(radial(4.62,a,8.06,.4),radial(8.87,a,8.27,.4),i%2?4:3,.157,.77);
    box(...radial(4.64,a,7.93,.4),.43,.52,.43);
    if(i%2===0)line(radial(4.64,a,7.62,.4),radial(3.5,a-.44,.11,.4),i%4?3:2,.097,.4,1,1.34,a);
  }
  return t=>{
    globe.position.y=5.65+.19*Math.sin(t*.61);
    globe.rotation.y=t*.145;
    hoops.forEach((g,i)=>{
      g.rotation.y=t*(i%2?.16:-.18);
      g.rotation.x=.058*Math.sin(t*.49+i*.71);
      g.position.y=6.51+i*.38+.18*Math.sin(t*.61+i*.72);
    });
  };
}

function carnival(scene,u,kit){
  const {box,line,bar,display,plane}=kit;
  for(const s of [-1,1]){
    // Two floors of viewing galleries above the ground-level lounge.
    for(const level of [3.64,7.21]){
      const x=8.48*s;
      for(const [lo,hi] of (s===1?[[-8.9,-3.56],[5.97,14.12]]:[[-8.9,14.12]])){
        const m=(hi+lo)/2,d=hi-lo;
        box(x+1.76*s,level,m,3.51,.62,d,0x3d2d42);
        plane(x-s*.04,level,m,d,.5,2,screenFragment,-s*Math.PI/2);
        line([x,level+1.25,lo],[x,level+1.25,hi],5,.14,.91);
        line([x,level-.36,lo],[x,level-.36,hi],2,.143,1.26);
        for(let a=lo;a<hi;a+=1.24){
          box(x,level+.78,a,.06,.91,.06,0x815f51);
          box(x+s*1.31,level+.61,a,.92,.58,1.11,0x592d4a);
          if(Math.round((a-lo)/1.24)%3===0)
            line([x,level-.44,a],[-x*.47,.1,a],2,.13,.26,1,1.63,a);
        }
      }
    }
    const barZ=s<0?1.54:-6.13;
    box(s*9.64,.66,barZ,1.43,1.32,4.49,0x643845);
    line([s*8.91,1.35,barZ-2.36],[s*8.91,1.35,barZ+2.36],5,.189,1.24);
    for(let j=0;j<4;j++){
      const y=1.14+j*.46;
      line([s*11.22,y,barZ-2.36],[s*11.22,y,barZ+2.36],5,.211,1.09);
    }
    for(let i=0;i<8;i++){
      const x=s*(.74+i*1.23), dy=10.31+Math.sin(i*2.43)*1.7,z=-5.54+i*.48;
      const r=[.39,.67,.23,.38][i%4];
      display(new THREE.SphereGeometry(r,16,12),x,dy,z,4);
      bar([x,dy,z],[x,19.52,z],.026);
      line([x,dy-r,z],[-s*(i+.54),.01,4.07],i%2?2:4,.1,.32,1,1.62,i*s);
    }
  }
  // Narrow shafts of cool and warm light from the high ceiling over the floor.
  for(let i=0;i<12;i++){
    const a=TAU*i/12,x=Math.cos(a)*5.45,z=2.6+Math.sin(a)*5.56
    box(x,13.65,z,.54,.41,.54,0x201f34)
    line([x,13.48,z],[x,12.98,z],4,.211,.86)
    line([x,13.34,z],[x,.16,z],i%2?0:2,.09,.55,1,.51,a)
  }
  // Illuminated fan around the panoramic stage screen.
  for(let i=0;i<41;i++){
    const a=(i+.5)*Math.PI/41, x=Math.cos(a), y=Math.sin(a);
    const r=6.78+2.32*Math.abs(Math.cos(a*13));
    bar([x*4.04,3.81+y*4.04,-9.12],[x*r,3.81+y*r,-9.12],.131,0x53414e);
    line([x*4.04,3.81+y*4.04,-9.04],[x*r,3.81+y*r,-9.04],i%2?5:4,.17,.96);
  }
  for(let j=0;j<9;j++){
    const y=.161+j*.326,z=5.65+j*.72,x=4.93+j*.31;
    box(0,y,z,2*x,y*2,.735,0x302233);
    line([-x,y*2-.027,z-.386],[x,y*2-.027,z-.386],j%2?2:5,.128,1.02);
    if(j%2===0)for(const s of [-1,1])box(s*(x-.49),y*2+.35,z,.86,.7,.61,0x5b2b50);
  }
  // Twin LED tubes curve down the right side between the upper balcony and floor.
  for(const s of [-1,1]){
    const anchors=[];
    for(let j=0;j<=24;j++){
      const k=j/24,a=-.84+k*5.62,r=2.82+s*.64;
      anchors.push(new THREE.Vector3(9.04+Math.cos(a)*r*.76,7.86-6.93*k,1.05+Math.sin(a)*r));
    }
    anchors.push(new THREE.Vector3(7.41+s*.61,.69,-2.95));
    const path=new THREE.CatmullRomCurve3(anchors);
    const tube=new THREE.Mesh(new THREE.TubeGeometry(path,80,.484,12,false),new THREE.MeshPhongMaterial({
      color:0x7e7c9a,specular:0xdbddff,shininess:47,side:THREE.DoubleSide
    }));
    scene.add(tube);
    for(let i=0;i<32;i++){
      const k=i/32, v=path.getPointAt(k), tangent=path.getTangentAt(k);
      const x=new THREE.Vector3(0,1,0).cross(tangent).normalize(),y=x.clone().cross(tangent).normalize();
      const point=a=>v.clone().addScaledVector(x,.499*Math.cos(a)).addScaledVector(y,.499*Math.sin(a)).toArray();
      let prev=point(0);
      for(let j=1;j<=14;j++){
        const next=point(TAU*j/14);
        line(prev,next,i%4===0?4:(s===1?5:2),.15,1.42);
        prev=next;
      }
    }
  }
  // The eight cabins hang upright as the wheel turns above the grandstand.
  const centerY=10.12,z=13.54;
  for(const s of [-1,1]){
    bar([s*4.19,2.42,z],[0,centerY,z],.37,0x826273);
    line([s*4.19,2.42,z-.225],[0,centerY,z-.225],5,.29,1.22);
  }
  const wheel=new THREE.Group();
  wheel.position.set(0,centerY,z);
  scene.add(wheel);
  const rim=fittings(wheel,u);
  const point=(r,a,depth=0)=>[r*Math.cos(a),r*Math.sin(a),depth];
  for(let j=0;j<80;j++){
    const a=TAU*j/80,b=TAU*(j+1)/80;
    for(const r of [5.46,6.17]){
      rim.bar(point(r,a),point(r,b),.114,0x79516a);
      rim.line(point(r,a,-.08),point(r,b,-.08),r<6?2:5,.225,1.34);
    }
    rim.line(point(5.8,a,-.12),point(5.8,a+.022,-.12),4,.158,1.41);
    rim.line(point(.96,a,-.18),point(.96,b,-.18),5,.21,1.3);
  }
  const pods=[];
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    rim.bar([0,0,0],point(6.17,a),.217,0x865f7b);
    for(const s of [-1,1]){
      rim.line(point(.36,a+s*.22,-.16),point(6.16,a,-.16),s<0?4:5,.201,1.24);
      rim.line(point(4.1,a,-.08),point(5.46,a+s*.389,-.08),2,.144,.74);
    }
    const pod=new THREE.Group(), cabin=fittings(pod,u);
    cabin.box(0,-.32,-.66,1.37,.964,1.013,0x252345);
    cabin.box(0,-.87,-.66,1.46,.31,1.08,0x933455);
    cabin.box(0,.22,-.66,1.49,.18,1.08,0x88515e);
    for(const s of [-1,1]){
      cabin.line([s*.666,-.72,-1.19],[s*.666,.17,-1.19],5,.18,1.27);
      cabin.line([-.72,s*.507-.295,-1.22],[.72,s*.507-.295,-1.22],s>0?4:2,.19,1.24);
    }
    cabin.finish();
    pods.push(pod);wheel.add(pod);
    pod.position.set(...point(6.08,a));
  }
  rim.finish();
  return t=>{
    wheel.rotation.z=t*.082;
    for(const pod of pods)pod.rotation.z=-wheel.rotation.z;
  };
}

function venueCamera(camera,target,venue,cam,narrow){
  const z=venue==='zouk';
  function place(x,y,depth,a,b,c,fov){
    camera.position.set(x,y,depth);target.set(a,b,c);
    camera.fov=Math.min(96,fov+34*narrow);
  }
  if(z){
    if(cam==='Gallery')place(1.6,1.23,5.96+narrow*2.25,0,5.54,.34,69);
    else if(cam==='Booth')place(1.36,3.19,-8.31,0,3.16,1,63);
    else if(cam==='Balcony')place(-5.62,5.5,5.93,0,2.79,-1.67,65);
    else place(0,2.47,7.58,0,3.52,-1.29,65);
  }else{
    if(cam==='Gallery')place(-4.12,5.91,-7.94,1.91-narrow*1.9,7.64,7.35,55);
    else if(cam==='Booth')place(1.48,3.26,-8.84,0,3.76,4.35,69);
    else if(cam==='Balcony')place(-7.39,8.56,6.56,.5,3.66,-2.12,65);
    else place(-1.41,3.14,8.63,.65,3.66,-3.68,57);
  }
}
