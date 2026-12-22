// Phase's six fitted wardrobes. Each outfit and its wearer share a single
// skinned draw call. Offsets, bone order and optional headset are in the file.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const { sin, cos, min, max } = Math;
const mix = (a,b,k) => a+(b-a)*k;
const assets = new Map();

function model(look) {
  if (!assets.has(look)) {
    const task = fetch('/models/phase-'+look+'.bin').then(response => {
      if (!response.ok) throw new Error('Avatar unavailable');
      return response.arrayBuffer();
    }).catch(error => { assets.delete(look); throw error; });
    assets.set(look, task);
  }
  return assets.get(look);
}

function rigged(buffer, dj) {
  const headerLength = new DataView(buffer).getUint32(0,true);
  const {rig, count, tri, plainCount, plainTri} = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,headerLength)));
  const vertices = dj ? count : plainCount;
  const offset = 4+headerLength;
  const q = new Int16Array(buffer, offset, vertices*3);
  const rgb = new Uint8Array(buffer,offset+count*6,vertices*3);
  const indices = new Uint8Array(buffer,offset+count*9,vertices*4);
  const weights = new Uint8Array(buffer,offset+count*13,vertices*4);
  const triangles = new Uint16Array(buffer,offset+count*17+(count%2), (dj ? tri : plainTri)*3);
  const positions = new Float32Array(q.length), colors = new Float32Array(q.length);
  for (let i=0; i<q.length; i++) {
    positions[i] = q[i]*.0001;
    colors[i] = Math.pow(rgb[i]/255,2.2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geo.setAttribute('skinIndex',new THREE.BufferAttribute(indices,4));
  geo.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4,true));
  geo.setIndex(new THREE.BufferAttribute(triangles,1));
  geo.computeVertexNormals();
  const material = new THREE.MeshPhongMaterial({
    vertexColors:true, side:THREE.DoubleSide, specular:0x232026, shininess:35,
  });
  const body = new THREE.SkinnedMesh(geo,material);
  body.frustumCulled=false;
  body.castShadow=body.receiveShadow=true;
  const bones = [];
  for (const [parent,x,y,z] of rig) {
    const bone = new THREE.Bone();
    bone.position.set(x,y,z);
    if (parent>=0) {
      bone.position.sub(new THREE.Vector3().fromArray(rig[parent],1));
      bones[parent].add(bone);
    } else body.add(bone);
    bones.push(bone);
  }
  body.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton(bones));
  const hip = bones[0].position.clone();
  const simplified = new Uint16Array(buffer,triangles.byteOffset+tri*6);
  const headgear = dj ? triangles.subarray(plainTri*3) : null;
  return {body, bones, hip, rgb, simplified, headgear};
}

// The leg solve keeps both soles planted under weight shifts. Hand gestures
// and club steps blend out independently so the DJ can return to the decks.
function pose(actor, p, beat, t, dt, reduced, stride, now) {
  const {bones:b, hip, dj, phase, blends} = actor;
  const action = !p.until || p.until>now ? p.action : '';
  for (const key in blends) {
    blends[key] = mix(blends[key],action===key ? 1 : 0,1-Math.exp(-dt*11));
  }
  const {dance, hands, wave, jump, cheer} = blends;
  const amp = reduced ? .22 : 1;
  const pulse = TAU*beat;
  const groove = sin(.5*pulse+phase);
  const down = .5+.5*cos(pulse-.4);
  const idle = sin(t*1.63+phase);
  const grooveLevel = (dj?.42:.09) + .75*dance+.35*hands+.24*cheer;
  const lift = min(1,hands+cheer+jump*.82);
  const rise = (jump+.48*cheer)*max(0,-cos(pulse-.57));
  const side = amp*(.009*idle + .063*groove*grooveLevel);
  const landing = amp*(.012*down + grooveLevel*(.009+.041*down)+.041*jump*down);
  const drift = amp*grooveLevel;
  const walk = stride*amp;
  const step = sin(t*10+phase);
  b[0].position.set(hip.x+side,hip.y-landing+.176*amp*rise,hip.z-.047*drift*down);
  b[0].rotation.set(0,0,0);
  b[1].rotation.set((dj?.085:.005)+.048*drift*down, -.14*drift*groove, .06*drift*groove);
  b[2].rotation.set((dj?.1:.014)+.025*down*amp, .32*drift*groove, .046*drift*groove);
  b[3].rotation.set(.015+amp*(.025+.08*grooveLevel)*cos(pulse-.9), -.15*drift*groove+.09*idle*amp, -.043*drift*groove);
  b[4].rotation.set((dj?.08:-.06)-.14*lift, amp*.13*sin(t*1.21+phase), -.049*amp*sin(pulse*.5+phase-.61));
  for(let i=0;i<2;i++) {
    const s = 1-i*2;
    const strideCycle = step*s;
    const knee = Math.sqrt(landing*9.05)+.19*walk+.3*walk*max(0,strideCycle);
    const leg = -.51*knee+.065*drift*down-.31*walk*strideCycle;
    const roll = -side*1.18;
    b[13+i].rotation.set(leg,.036*s,roll);
    b[15+i].rotation.set(knee,0,0);
    b[17+i].rotation.set(-knee-leg+.08*walk*strideCycle,0,-roll);
    const waving = i===0 ? wave : 0;
    const raise = min(1,lift+waving);
    const reach = amp*sin(t*2.2+phase+s);
    const swing = amp*groove*s;
    const curl = sin(pulse-.55)*amp;
    const forward = dj ? -.5+.12*swing : -.09-.20*dance+.18*walk*strideCycle;
    const spread = dj ? .19+.06*reach : .255+dance*(.34+.33*swing)+.034*reach;
    const bend = dj ? -.18-.15*reach : .5-.11*reach-dance*(.9+.49*curl);
    b[5+i].rotation.set(0,-s*(.03+.16*raise),s*(.02+.22*raise+.05*drift*down));
    const arm = b[7+i];
    // Start in the fitted A-pose. Z opens the arm, X swings it forward.
    arm.rotation.set(mix(forward,-.22,raise),
      s*mix(dj?-.22:-.1+.2*swing*dance,.05,raise),
      s*(-.695+mix(spread,2.27+.16*curl+.22*groove*waving,raise)),'YXZ');
    b[9+i].rotation.set(mix(bend,.39-.26*cheer,raise),0,
      s*(-.165+raise*(.38+.09*curl)+waving*.51*sin(pulse)), 'ZXY');
    b[11+i].rotation.set((dj?.32:.24)+.12*reach-.22*raise,-s*(dj?.11:.09),s*(.11+raise*.16+.38*waving*curl));
    for(let j=0;j<4;j++) {
      b[19+i*4+j].rotation.set(.08+.08*j, -s*(.25+.58*cheer-.14*hands),s*.06);
    }
  }
}

function actorLook(p) {
  if (Number.isInteger(p.look) && p.look>=0 && p.look<6) return p.look;
  return p.id==='dj'||p.role==='dj' ? 0 : p.id==='g2' ? 2 : 1;
}

export function createHumans(scene) {
  const actors = new Map(), roots = new Map();
  const screen = new THREE.Matrix4();
  function remove(id) {
    const actor = actors.get(id);
    if (!actor) return;
    if (actor.body) {
      actor.body.skeleton.dispose();
      actor.body.geometry.dispose();
      actor.body.material.dispose();
    }
    actor.root.removeFromParent();
    actors.delete(id);
    roots.delete(id);
  }
  function update(people,beat,t,dt,reduced,selfId,positionFor) {
    const now=Date.now();
    for (const id of actors.keys()) if (!people.some(p=>p.id===id)) remove(id);
    const delta=min(.1,max(.001,dt||.016));
    for (const p of people) {
      const id=p.id, dj=id==='dj'||p.role==='dj', look=actorLook(p);
      const target=positionFor(p);
      if (!target) { remove(id); continue; }
      let actor=actors.get(id);
      if (actor && (actor.look!==look || actor.dj!==dj || actor.retry<now)) {
        remove(id);
        actor=null;
      }
      if (!actor) {
        const root=new THREE.Group();
        root.position.set(target.x,target.y,target.z);
        root.name='Phase '+id;
        scene.add(root);
        actor={root,dj,look,phase:dj?.29:id==='g1'?1.92:4.6,
          blends:{dance:0,hands:0,jump:0,cheer:0,wave:0}};
        actors.set(id,actor);
        roots.set(id,root);
        model(look).then(buffer=>{
          if (actors.get(id)!==actor) return;
          Object.assign(actor,rigged(buffer,dj));
          pose(actor,p,beat,t,.1,reduced,0,Date.now());
          root.add(actor.body);
        }).catch(()=>{ actor.retry=Date.now()+5000; });
      }
      const {root}=actor;
      const dx=target.x-root.position.x, dz=target.z-root.position.z;
      const stride=min(1,Math.hypot(dx,dz)*3.2);
      const blend=1-Math.exp(-delta*(selfId===id?15:10));
      root.position.x+=dx*blend;
      root.position.z+=dz*blend;
      root.position.y=target.y;
      root.rotation.y=target.angle||0;
      root.scale.setScalar(target.scale??1);
      if (actor.body) pose(actor,p,beat,t,delta,reduced,stride,now);
    }
  }
  function drawCPU(ctx,camera) {
    screen.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const e=screen.elements;
    const visible=[];
    for(const a of actors.values()) {
      if(!a.body||!a.root.visible) continue;
      const pos=a.root.position;
      a.depth=e[3]*pos.x+e[7]*pos.y+e[11]*pos.z+e[15];
      if(a.depth>.04) visible.push(a);
    }
    visible.sort((a,b)=>b.depth-a.depth);
    for (const a of visible) drawActor(ctx,a,screen,camera);
  }
  return {update,drawCPU,roots,dispose(){ for (const id of actors.keys()) remove(id); }};
}

// Build the compact software mesh lazily, reusing the full mesh's normals
// and palette. The GPU path never has to allocate any of these buffers.
function makeLod(actor) {
  const {body, rgb, simplified, headgear}=actor;
  const attr=body.geometry.attributes;
  const ix=new Uint16Array(simplified.length+(headgear?.length||0));
  ix.set(simplified);
  if (headgear) ix.set(headgear,simplified.length);
  const lookup=new Uint16Array(attr.position.count);
  let count=0;
  for(let i=0;i<ix.length;i++) {
    const v=ix[i];
    if(!lookup[v]) lookup[v]=++count;
    ix[i]=lookup[v]-1;
  }
  function gather(arr,k) {
    const dest=new arr.constructor(count*k);
    for(let i=0;i<lookup.length;i++) {
      if(!lookup[i]) continue;
      for(let j=0;j<k;j++) dest[(lookup[i]-1)*k+j]=arr[i*k+j];
    }
    return dest;
  }
  return {ix, p:gather(attr.position.array,3), normals:gather(attr.normal.array,3),
    bones:gather(attr.skinIndex.array,4), weights:gather(attr.skinWeight.array,4), rgb:gather(rgb,3)};
}

// Software venue renderer. Deform the same mesh into a tight transparent tile
// with a depth buffer. Only rasterize covered pixels, even on large displays.
function drawActor(ctx,a,screen,camera) {
  const {body,root}=a;
  root.updateMatrixWorld(true);
  body.skeleton.update();
  const {ix,p,normals,bones,weights,rgb}=a.lod??(a.lod=makeLod(a));
  const matrices=body.skeleton.boneMatrices, e=screen.elements;
  const hw=ctx.canvas.width*.5, hh=ctx.canvas.height*.5;
  const view=camera.matrixWorldInverse.elements;
  const points=a.points??(a.points=new Float32Array(p.length));
  const lit=a.lit??(a.lit=new Uint8ClampedArray(p.length));
  let x0=2*hw, y0=2*hh, x1=0, y1=0;
  const scale=1/root.scale.x;
  for (let i=0,k=0;i<p.length;i+=3,k+=4) {
    const x=p[i],y=p[i+1],z=p[i+2];
    const nx=normals[i],ny=normals[i+1],nz=normals[i+2];
    let X=0,Y=0,Z=0,A=0,B=0,C=0;
    for(let j=k;j<k+4 && weights[j];j++) {
      const m=bones[j]*16, w=weights[j]/255;
      X+=w*(x*matrices[m]  +y*matrices[m+4]+z*matrices[m+8] +matrices[m+12]);
      Y+=w*(x*matrices[m+1]+y*matrices[m+5]+z*matrices[m+9] +matrices[m+13]);
      Z+=w*(x*matrices[m+2]+y*matrices[m+6]+z*matrices[m+10]+matrices[m+14]);
      A+=w*(nx*matrices[m]  +ny*matrices[m+4]+nz*matrices[m+8]);
      B+=w*(nx*matrices[m+1]+ny*matrices[m+5]+nz*matrices[m+9]);
      C+=w*(nx*matrices[m+2]+ny*matrices[m+6]+nz*matrices[m+10]);
    }
    const d=e[3]*X+e[7]*Y+e[11]*Z+e[15];
    if (d<=.025) { points[i+2]=-1; continue; }
    const u=hw*(1+(e[0]*X+e[4]*Y+e[8]*Z+e[12])/d);
    const v=hh*(1-(e[1]*X+e[5]*Y+e[9]*Z+e[13])/d);
    points[i]=u; points[i+1]=v; points[i+2]=1/d;
    x0=min(x0,u); x1=max(x1,u); y0=min(y0,v); y1=max(y1,v);
    const side=(A*view[0]+B*view[4]+C*view[8])*scale;
    const front=(A*view[2]+B*view[6]+C*view[10])*scale;
    const key=.47+.52*max(0,.56*front+.62*B*scale-.54*side);
    const rim=max(0,.94*side+.3*B*scale-.31*front);
    const edge=max(0,-.91*side+.32*B*scale-.25*front);
    lit[i]=rgb[i]*key+rim*rim*35+edge*edge*89;
    lit[i+1]=rgb[i+1]*key+rim*rim*129+edge*edge*18;
    lit[i+2]=rgb[i+2]*(key+.07)+rim*rim*197+edge*edge*83;
  }
  x0=max(0,Math.floor(x0)); y0=max(0,Math.floor(y0));
  const w=min(2*hw,Math.ceil(x1))-x0, h=min(2*hh,Math.ceil(y1))-y0;
  if(w<1||h<1)return;
  if (!a.tile) a.tile=document.createElement('canvas');
  const tile=a.tile;
  if(tile.width<w || tile.height<h || !a.depthBuffer) {
    tile.width=Math.ceil(w/64)*64; tile.height=Math.ceil(h/64)*64;
    a.context=tile.getContext('2d');
    a.image=a.context.createImageData(tile.width,tile.height);
    a.depthBuffer=new Float32Array(tile.width*tile.height);
  }
  const output=a.image.data, depth=a.depthBuffer, pitch=tile.width;
  depth.fill(0,0,h*pitch); output.fill(0,0,h*pitch*4);
  for(let i=0;i<ix.length;i+=3) {
    const ia=3*ix[i],ib=3*ix[i+1],ic=3*ix[i+2];
    const za=points[ia+2],zb=points[ib+2],zc=points[ic+2];
    if(min(za,zb,zc)<0) continue;
    const ax=points[ia]-x0-.5,ay=points[ia+1]-y0-.5;
    const bx=points[ib]-x0-.5,by=points[ib+1]-y0-.5;
    const cx=points[ic]-x0-.5,cy=points[ic+1]-y0-.5;
    const startX=max(0,Math.ceil(min(ax,bx,cx))),endX=min(w-1,Math.floor(max(ax,bx,cx)));
    const startY=max(0,Math.ceil(min(ay,by,cy))),endY=min(h-1,Math.floor(max(ay,by,cy)));
    if(startX>endX||startY>endY)continue;
    const abx=bx-ax,aby=by-ay,acx=cx-ax,acy=cy-ay;
    const area=abx*acy-aby*acx;
    if(Math.abs(area)<1e-6)continue;
    const inv=1/area,dxB=acy*inv,dxC=-aby*inv;
    for(let y=startY;y<=endY;y++) {
      let b=(startX-ax)*dxB-(y-ay)*acx*inv,c=(startX-ax)*dxC+(y-ay)*abx*inv;
      for(let x=startX;x<=endX;x++,b+=dxB,c+=dxC) {
        if (b<0||c<0||b+c>1) continue;
        const a1=1-b-c,z=a1*za+b*zb+c*zc,j=y*pitch+x;
        if(depth[j]>=z)continue;
        depth[j]=z;
        const o=j*4;
        output[o]=lit[ia]*a1+lit[ib]*b+lit[ic]*c;
        output[o+1]=lit[ia+1]*a1+lit[ib+1]*b+lit[ic+1]*c;
        output[o+2]=lit[ia+2]*a1+lit[ib+2]*b+lit[ic+2]*c;
        output[o+3]=255;
      }
    }
  }
  a.context.putImageData(a.image,0,0,0,0,w,h);
  ctx.drawImage(tile,0,0,w,h,x0,y0,w,h);
}
