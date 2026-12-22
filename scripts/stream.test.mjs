// Offline signal-chain tests only. Real integration requires the live relay.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from "node:child_process";
import vm from 'node:vm';
import test from 'node:test';
import {beginCapture, createListener} from '../app/stream.js';

const signal = (t,c) => Math.sin((c? 733:125) * 2*Math.PI*t) * 0.51 +
  Math.sin((c? 110:880) * 2*Math.PI*t) * 0.19 + Math.sin(2*Math.PI*60*t)*0.12;
function node() {
  return {links:new Set(), connect(output) {this.links.add(output);},
    disconnect(output) {if (output) this.links.delete(output); else this.links.clear();}};
}
function audioBuffer(channels,length,sampleRate) {
  const pcm = Array.from({length:channels}, ()=>new Float32Array(length));
  return {numberOfChannels:channels, length, sampleRate, duration:length / sampleRate,
    getChannelData: c=>pcm[c]};
}
function ctx(rate) {
  return {sampleRate:rate, destination:node(), state:'running', currentTime:0, queued:[],
    createScriptProcessor() {return this.script=node();},
    createBuffer:audioBuffer,
    addEventListener(k,cb) {this.change=cb;}, removeEventListener() {this.change=null;},
    createGain() {return {...node(), gain:{setValueAtTime(){},linearRampToValueAtTime(){},
      cancelScheduledValues(){this.joined=true;}}};},
    createBufferSource() {
      const self=this;
      return {...node(), start(t){this.at=t; self.queued.push(this);}, stop(){this.stopped=true;}};
    }};
}
function samples(rate,start,n) {
  const input=audioBuffer(2,n,rate);
  for (let c=0;c<2;c++) for(let i=0;i<n;i++) input.getChannelData(c)[i]=signal((start+i)/rate,c);
  return input;
}
async function encodeFallback(rate,count) {
  const context=ctx(rate), master=node(), packets=[];
  master.connect(context.destination);
  const detach=await beginCapture(context,master,(seq,data)=>packets.push({seq,data,meta:seq}));
  for(let i=0;i<Math.round(rate*.4)*count;i+=2048) {
    const output=audioBuffer(1,2048,rate);
    output.getChannelData(0).fill(1);
    context.script.onaudioprocess({inputBuffer:samples(rate,i,2048),outputBuffer:output});
    assert(output.getChannelData(0).every(n=>n===0));
  }
  assert.equal(packets.length,count);
  assert.deepEqual(packets.map(p=>p.seq),Array.from({length:count},(_,k)=>k+1));
  detach(); detach();
  assert.equal(master.links.size,1);
  assert(master.links.has(context.destination));
  assert.equal(context.script.onaudioprocess,null);
  return packets;
}
const frames=await encodeFallback(44100,8);
function snr(buf, frame, c, inputRate) {
  let signalPower=0,error=0;
  const delay = Math.max(0,(1/buf.sampleRate-1/inputRate)/2);
  for (let i=0;i<buf.length;i++) {
    const expected = signal(frame*.4+i/buf.sampleRate+delay,c);
    signalPower+=expected**2;
    error+=(buf.getChannelData(c)[i]-expected)**2;
  }
  return 10*Math.log10(signalPower/error);
}
test('full stereo codec round trip, size, timing, cleanup and sample-rate ceiling',async ()=>{
  for (const rate of [44100,48000,96000]) {
    const packets=await encodeFallback(rate,3), context=ctx(48000);
    const listener=createListener(context,node(),()=>{});
    listener.push(packets.slice(0,2));
    listener.push(packets.slice(1));
    assert.equal(context.queued.length,3);
    let floor=Infinity;
    context.queued.forEach((source,k)=>{
      assert.equal(source.buffer.duration,.4);
      assert.equal(source.buffer.sampleRate, Math.min(48000,rate));
      assert.equal(source.buffer.numberOfChannels,2);
      for (let c=0;c<2;c++) floor=Math.min(floor,snr(source.buffer,k,c,rate));
    });
    console.log({rate,bytes:atob(packets[0].data).length,chars:packets[0].data.length,minSNR:floor.toFixed(1)+' dB'});
    assert(floor>29);
    assert(packets.every(p=>p.data.length<=26000 && atob(p.data).length<=19216));
    listener.close(); listener.close();
    assert(context.queued.every(s=>s.stopped && !s.links.size));
  }
});

test('AudioWorklet capture renders the same PCM packet boundaries as fallback',async ()=>{
  for (const rate of [44100,48000]) {
    const context=ctx(rate), master=node(), packets=[];
    let tap, Processor, loaded=0;
    class AudioWorkletProcessor {
      constructor(){this.port={postMessage:data=>tap.port.onmessage({data})};}
    }
    context.audioWorklet={addModule:async path=>{
      assert.equal(path,'/capture.js');
      loaded++;
      vm.runInNewContext(fs.readFileSync('public/capture.js','utf8'),{
        sampleRate:rate, AudioWorkletProcessor, registerProcessor:(name,ctor)=>{Processor=ctor;}
      });
    }};
    globalThis.AudioWorkletNode=class {
      constructor(){
        Object.assign(this,node());
        tap=this;
        this.processor=new Processor();
        this.port={postMessage:()=>this.processor.port.onmessage(),close(){}};
      }
    };
    try {
      const detach=await beginCapture(context,master,(seq,data)=>packets.push({seq,data,meta:seq}));
      const processor=tap.processor;
      for(let i=0;i<rate*1.2;i+=128) {
        const input=samples(rate,i,128);
        assert(processor.process([[input.getChannelData(0),input.getChannelData(1)]],[[new Float32Array(128)]]));
      }
      assert.deepEqual(packets,await encodeFallback(rate,3));
      detach();
      assert.equal(processor.process([[]],[[new Float32Array(128)]]),false);
      const again=await beginCapture(context,master,()=>{});
      assert.equal(loaded,1);
      tap.onprocessorerror();
      assert(context.script.onaudioprocess);
      again();
      assert.equal(master.links.size,0);
    } finally { delete globalThis.AudioWorkletNode; }
  }
});
function withClock(fn) {
  const context=ctx(48000);
  const scheduled=new Map(), nativeSet=globalThis.setTimeout,nativeClear=globalThis.clearTimeout;
  let key=0;
  globalThis.setTimeout=(cb,ms)=>{scheduled.set(++key,{cb,when:context.currentTime+ms/1000});return key;};
  globalThis.clearTimeout=k=>scheduled.delete(k);
  function advance(t) {
    if(t<context.currentTime) throw Error('Clock went backwards');
    for(;;) {
      const [entry]=[...scheduled].sort((a,b)=>a[1].when-b[1].when);
      if(!entry || entry[1].when>t) break;
      scheduled.delete(entry[0]);
      context.currentTime=entry[1].when;
      entry[1].cb();
    }
    context.currentTime=t;
    for(const n of context.queued) if(n.at+n.buffer.duration<=t && n.onended) n.onended();
  }
  try {fn(context,advance);assert.equal(scheduled.size,0);}
  finally {globalThis.setTimeout=nativeSet;globalThis.clearTimeout=nativeClear;}
}
test('late join, overlapping polls, reversed packet arrival, missing frames, stall and rejoin',()=>withClock((context,advance)=>{
  const heard=[];
  const listener=createListener(context,node(),frame=>heard.push([frame,context.currentTime]));
  listener.push(frames.slice(0,5).reverse());
  assert.equal(listener.status,'buffering');
  assert.equal(context.queued.length,2);
  advance(.17);
  assert.equal(listener.status,'live');
  assert.equal(heard[0][0],4);
  assert(Math.abs(heard[0][1]-.16)<.003);
  advance(.59);
  assert.equal(heard[1][0],5);
  listener.push([frames[6],frames[3],frames[4],frames[6]]);
  assert.equal(context.queued.length,2);
  advance(.86);
  listener.push([frames[5]]);
  assert.equal(context.queued.length,4);
  advance(1.73);
  assert.deepEqual(heard.map(h=>h[0]),[4,5,6,7]);
  assert.equal(listener.status,'live');
  listener.push([{seq:9,data:frames[0].data,meta:9}]);
  advance(1.9);
  assert.equal(listener.status,'stalled');
  listener.push([frames[7]]); // too late to repair, never replay
  advance(2.26);
  assert.equal(listener.status,'live');
  assert.deepEqual(heard.map(h=>h[0]),[4,5,6,7,9]);
  advance(4);
  assert.equal(listener.status,'stalled');
  listener.push([null,{seq:999,data:'corrupt'},...frames.map(p=>({...p,seq:p.seq+50,meta:p.seq+50}))]);
  advance(4.58);
  assert.deepEqual(heard.map(h=>h[0]),[4,5,6,7,9,57,58]);
  listener.close();
  listener.push([{...frames[0],seq:60}]);
  assert.equal(listener.status,'stalled');
  assert.equal(context.change,null);
}));
test('suspended mobile client drops the backlog and resumes from recent audio',()=>withClock((context,advance)=>{
  const heard=[];
  const listener=createListener(context,node(),n=>heard.push(n));
  listener.push(frames.slice(0,2));
  advance(.19);
  context.state='suspended';context.change();
  listener.push(frames.slice(0,7));
  assert.equal(listener.status,'buffering');
  assert(context.queued.every(s=>s.stopped));
  context.state='running';context.change();
  advance(.8);
  assert.deepEqual(heard,[1,6,7]);
  listener.close();
}));

test('music round trip through post-fader capture and jittered packet delivery',
  {skip: !process.env.PHASE_TRACKS}, async ()=>{
  const rate=44100, seconds=24, block=rate*.4;
  const inputs=[0,1].map(i=>{
    const pcm=execFileSync('ffmpeg',['-v','error','-ss','28','-i',process.env.PHASE_TRACKS+'/'+i+'.mp3',
      '-t',String(seconds),'-ac','2','-ar',String(rate),'-f','f32le','-'],{maxBuffer:12e6});
    return new Float32Array(pcm.buffer,pcm.byteOffset,pcm.byteLength/4);
  });
  const mix=new Float32Array(seconds*rate*2);
  for(let i=0;i<mix.length;i++) {
    const fader=Math.min(1,Math.max(0,(i/2/rate-5)/(seconds-10)))*Math.PI/2;
    mix[i]=.71*(inputs[0][i]*Math.cos(fader)+inputs[1][i]*Math.sin(fader));
  }
  const source=ctx(rate), packets=[];
  const detach=await beginCapture(source,node(),(seq,data)=>packets.push({seq,data,meta:seq}));
  for(let start=0;start<seconds*rate;start+=2048) {
    const inputBuffer=audioBuffer(2,2048,rate);
    for(let c=0;c<2;c++) {
      const input=inputBuffer.getChannelData(c);
      for(let i=0;i<2048;i++) input[i]=mix[(start+i)*2+c]||0;
    }
    source.script.onaudioprocess({inputBuffer,outputBuffer:audioBuffer(1,2048,rate)});
  }
  detach();
  assert.equal(packets.length,60);
  withClock((context,advance)=>{
    const heard=[];
    const listener=createListener(context,node(),seq=>heard.push([seq,context.currentTime]));
    // Bounded network jitter, independent of the actual server.
    for(let i=0; i<90; i++) {
      const requested=0.28*i;
      const delivered=requested+0.12+0.10*(0.5+0.5*Math.sin(i*3.4));
      advance(delivered);
      const latest=packets.filter(p=>p.seq*.4+.16+.07*Math.sin(3.5*p.seq)<=requested).slice(-3);
      listener.push(latest);
    }
    advance(26);
    assert.equal(heard.length,packets.length);
    const latencies=heard.map(([seq,when])=>when-(seq-1)*.4);
    const latency=Math.max(...latencies);
    assert(latency<1.6);
    assert(latency-Math.min(...latencies)<.004);
    let total=0,error=0;
    context.queued.forEach(({buffer},k)=>{
      for(let c=0;c<2;c++) {
        const output=buffer.getChannelData(c);
        for(let i=0;i<block;i++) {
          const input=mix[(k*block+i)*2+c];
          total+=input**2;
          error+=(input-output[i])**2;
        }
      }
    });
    const db=10*Math.log10(total/error);
    console.log({tracks:'0+1',packets:heard.length,snr:db.toFixed(1)+' dB',latency:latency.toFixed(3)+' s'});
    assert(db>23);
    listener.close();
  });
});
