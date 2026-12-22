"""Four original instrumentals for the live DJ decks.
Only additive, subtractive and frequency modulation synthesis, no samples.
Run with Python, numpy, scipy and FFmpeg  /  python compose.py 0 1 2 3
"""
import numpy as np, scipy.signal as sig, math, sys, os, subprocess, json
from functools import lru_cache
from pathlib import Path
np.seterr(all='raise',under='ignore')
FS=44100
tau=2*np.pi
tracks=[
  ('Solar Drift','Kairo',124,'Melodic House','A minor'),
  ('Afterglow','Nami',128,'Progressive House','E minor'),
  ('Night Signal','Vela',126,'Deep House','A minor'),
  ('Phase Shift','Oryn',132,'Techno','B minor')]
def time(s): return np.arange(round(s*FS))/FS
def hz(n): return 440*2**((n-69)/12)
def filt(x,cutoff,kind='low',order=2): return sig.sosfilt(sig.butter(order,cutoff,btype=kind,fs=FS,output='sos'),x,axis=0)
def att(t,attack=.002): return np.minimum(1,t/attack)
def tail(t,d=.016): return np.minimum(1,(t[-1]-t)/d)
def stereo(left,right):return np.column_stack((left,right)).astype(np.float32)
def mix(buf,pos,x,amp=1,pan=0):
    if not amp:return
    start=round(pos*beat*FS)%len(buf)
    n=min(len(x),len(buf)-start)
    if x.ndim==1:
        a=amp*np.sqrt(1-pan)
        b=amp*np.sqrt(1+pan)
        buf[start:start+n,0]+=x[:n]*a
        buf[start:start+n,1]+=x[:n]*b
        if n<len(x):
            buf[:len(x)-n,0]+=x[n:]*a
            buf[:len(x)-n,1]+=x[n:]*b
    else:
        s=np.array([amp*np.sqrt(1-pan),amp*np.sqrt(1+pan)],dtype=np.float32)
        buf[start:start+n]+=x[:n]*s
        if n<len(x):buf[:len(x)-n]+=x[n:]*s
def peak(x):return x/(np.max(abs(x))+1e-12)
def rms(x):return np.sqrt((x*x).mean())
def noise(t):return rng.normal(size=t.shape)
def xdecay(t,d):return np.exp(-t/d)*tail(t)
def make_drumkit():
    t=time(beat*.997)
    # pitch-swept 909 body with soft tape clipping, upper membrane and short snap
    f=[53,49,55,47][i]
    phase=tau*(f*t+68*.027*(1-np.exp(-t/.027))+242*.005*(1-np.exp(-t/.005))+5*.092*(1-np.exp(-t/.092)))
    kick=np.sin(phase)*xdecay(t,[.121,.117,.107,.125][i])
    kick+=.14*np.sin(2*phase+.18)*xdecay(t,.082)+.08*np.sin(3*phase)*xdecay(t,.044)
    kick+=.14*filt(noise(t),[1100,6200],'band')*xdecay(t,.0058)
    kick=peak(filt(np.tanh(1.83*att(t,.00035)*kick),7200))
    t=time(.34)
    def clapchannel():
        burst=0
        for onset,vol,width in [(0,.52,.006),(.008,.5,.004),(.015,.63,.005),(.023,.94,.018),(.029,.25,.068)]:
            burst+=vol*np.exp(-np.maximum(0,t-onset)/width)*np.minimum(1,np.maximum(0,t-onset)/.00035)
        return (filt(noise(t),[700,2400],'band')+filt(noise(t),[3300,9300],'band')*.49)*tail(t)*burst
    snap=stereo(clapchannel(),clapchannel())
    sntone=np.sin(tau*(182*t+.9*(1-np.exp(-t/.006))))*xdecay(t,.052)*att(t)
    sn=filt(noise(t),[1120,10200],'band')*.5*xdecay(t,.055)+sntone*.64
    clap=peak(snap+sn[:,None]*[.55,.72,.39,.85][i])
    snare=peak(snap*.35+sn[:,None])
    def hat(d):
        t=time(min(d*6,.84))
        a=(filt(noise(t),[5500+700*i,15800],'band')+.32*filt(noise(t),[3000,5500],'band'))
        for p in [3711,5820,8250,10310,12600]:
            a+=np.sin(tau*p*t+np.sin(tau*315*t)*3)*.069
        return peak(np.tanh(.87*a)*att(t,.0003)*xdecay(t,d))
    def tom(f):
        t=time(.39)
        p=tau*(f*t+.85*(1-np.exp(-t/.011)))
        return peak((np.sin(p)+np.sin(p*1.41)*.5+filt(noise(t),5100)*np.exp(-t/.009))*att(t,.0005)*xdecay(t,.077))
    t=time(.145)
    rim=peak((np.sin(tau*540*t)+np.sin(tau*871*t)*.47+np.sin(tau*1400*t)*.34+noise(t)*.45)*att(t,.0005)*xdecay(t,.018))
    return kick,clap,snare,hat(.025),hat(.104),hat(.041),rim,[tom(f) for f in (190,163,128)]
@lru_cache(None)
def bass(note,length,bright):
    t=time(beat*length+.036)
    phase=tau*(t*hz(note)+.027*(1-np.exp(-t/.006)))
    x=np.sin(phase)
    for k,d in enumerate([[.29,.19,.08,.06],[.38,.24,.16,.11,.07,.05],[.28,.2,.066],[.33,.21,.18,.13,.08]][i]):
        x+=np.sin((k+2)*phase)*d*(.35+.85*np.exp(-t/.075))*bright
    x=np.tanh(x*1.18)*att(t,.004)*tail(t,.04)*(.78+.22*np.exp(-t/.125))
    return peak(x).astype(np.float32)
@lru_cache(None)
def keys(note,length,kind,bright=1):
    # One note sampled as a stereo pair, with a smooth attack and release.
    f=hz(note)
    d=length*beat
    rel={'pad':.44,'bell':.21,'lead':.086,'stab':.067,'organ':.107,'acid':.046}[kind]
    t=time(d+rel)
    phase=tau*f*t
    env=tail(t,rel)**1.44
    if kind=='bell':
        # metallic glass and Rhodes, short bell-like harmonics
        p=tau*f*t
        a=1.55 if i!=2 else 2.43
        m=np.sin(p*(2.003 if i!=2 else 3.004))*a*np.exp(-t/.068)*bright
        env*=att(t,.002)*(.62*np.exp(-t/.167)+.38*np.exp(-t/.46))
        def bell(p):
            return (np.sin(p+m)+.33*np.sin(p*2+.6*m)*np.exp(-t/.2)+.14*np.sin(p*5+m)*np.exp(-t/.088))*env
        return stereo(bell(p*.99875),bell(p*1.00125))
    if kind=='organ':
        x=np.sin(phase)+.64*np.sin(phase*2)+.31*np.sin(phase*3)+.14*np.sin(phase*4.004)+.08*np.sin(phase*5)
        return (x*att(t,.0025)*env*np.exp(-t/.34)).astype(np.float32)
    if kind=='acid':
        p=phase
        m=bright*np.sin(p*2.001+.74)*(.25+1.4*np.exp(-t/.048))
        x=np.sin(p+m)+.3*np.sin(p*3+m)*np.exp(-t/.096)+.24*np.sin(p*2-m)
        return (np.tanh(x*1.77)*env*att(t,.0015)*np.exp(-t/.108)).astype(np.float32)
    if kind=='pad':
        env*=att(t,.105)*np.exp(-t/5)
        detune=.0045
        dec=.225
        body=.6
        harmonics=7
    elif kind=='lead':
        env*=att(t,.0045)*(.47+.53*np.exp(-t/.112))
        detune=.0051
        dec=.079
        body=.31
        harmonics=11
    else:
        env*=att(t,.003)*np.exp(-t/.136)
        detune=.0035
        dec=.07
        body=.33
        harmonics=9
    def tooth(p):
        x=np.sin(p)
        for h in range(2,min(harmonics,int(13700/f))+1):
            level=1/h**1.082 * bright
            x+=np.sin(h*p)*level*(body+(1-body)*np.exp(-t*(h**.4)/dec))
        return x
    det=phase*detune
    c=tooth(phase)
    l=tooth(phase-det-.49)
    r=tooth(phase+det+.5)
    return stereo((.47*c+.42*l+.11*r)*env,(.47*c+.42*r+.11*l)*env)
def whoosh(dest,b,amt=1):
    t=time(4*beat)
    z=t/t[-1]
    def ch():
        n=noise(t)
        return ((filt(n,[800,2800],'band')*z**1.75*(1-z)+filt(n,[4100,10700],'band')*z**5*.36)*tail(t,.035))
    mix(dest,b-4,stereo(ch(),ch()),amt*.17)
    t=time(6*beat)
    def wash():
        return filt(noise(t),[3700,12300],'band')*xdecay(t,.48)*att(t,.004)
    mix(dest,b,stereo(wash(),wash()),amt*.056)
def echo(arr,delay,amp,cut=4300):
    filtered=filt(filt(arr,cut),198,'high').astype(np.float32)
    for k in range(1,5):
        arr+=np.roll(filtered[:,::-1] if k%2 else filtered,round(beat*delay*FS*k),axis=0)*amp*.49**(k-1)
def room(arr,amp=.21,dec=.234):
    # independent diffuse stereo tails, wrapped for seamless playback
    t=time(dec*6)
    for c in range(2):
        ir=filt(noise(t),[235,5700],'band')*att(t,.022)*np.exp(-t/dec)*tail(t,.084)
        ir=ir/np.sqrt(np.sum(ir**2))
        wet=sig.oaconvolve(arr[:,c],ir.astype(np.float32))
        wet[:len(ir)-1]+=wet[len(arr):]
        arr[:,c]+=amp*wet[:len(arr)]
def sidechain(arr,depth):
    t=(np.arange(len(arr))/(FS*beat))%1
    m=(1-depth*np.exp(-(t/.255)**1.87)) * (1-depth*.65*np.clip((t-.974)/.026,0,1))
    arr*=m[:,None].astype(np.float32)
# Bass roots and voicings, note numbers use C4=60.
chords=[
[(33,[57,60,64,71]),(29,[57,60,64,65]),(36,[55,60,64,67]),(31,[55,59,62,69])],
[(28,[55,59,64,66]),(36,[55,60,64,67]),(31,[55,59,62,67]),(38,[57,62,66,69])],
[(33,[55,59,60,64]),(33,[55,60,64,67]),(38,[57,60,65,69]),(28,[55,59,62,67])],
[(35,[54,59,62,66]),(35,[57,59,62,66]),(31,[55,59,62,66]),(33,[57,61,64,69])]
]
# Written two-bar motifs. (sixteenth, pitch, duration in sixteenths)
themes=[
[[(0,76,3),(3,72,2),(6,71,2),(10,69,4),(15,72,2),(18,76,3),(22,79,2),(26,76,4)],
 [(0,76,3),(3,72,2),(6,69,2),(10,67,4),(15,69,2),(18,72,3),(22,74,2),(26,72,3)],
 [(0,76,3),(3,72,2),(6,71,2),(10,67,4),(15,72,2),(18,76,3),(22,79,2),(26,81,4)],
 [(0,79,3),(3,76,2),(6,74,2),(10,71,4),(15,74,2),(18,72,3),(22,71,2),(26,67,3),(30,69,2)]],
[[(0,71,4),(6,67,2),(8,71,3),(12,74,3),(16,76,5),(22,74,2),(25,71,3),(30,67,2)],
 [(0,67,4),(6,64,2),(8,67,3),(12,71,3),(16,72,5),(22,71,2),(25,67,3),(30,64,2)],
 [(0,71,4),(6,67,2),(8,71,3),(12,74,3),(16,79,5),(22,76,2),(25,74,3),(30,71,2)],
 [(0,69,4),(6,66,2),(8,69,3),(12,74,3),(16,78,5),(22,76,2),(25,74,3),(29,71,2)]],
[[(2,72,2),(5,71,2),(10,67,4),(15,64,1),(18,67,2),(22,69,3),(27,72,1),(30,71,2)],
 [(2,72,2),(5,71,2),(10,67,4),(15,64,1),(18,67,2),(22,69,3),(27,64,2)],
 [(2,72,2),(5,69,2),(10,65,4),(15,62,1),(18,65,2),(22,69,3),(27,72,1),(30,74,2)],
 [(2,71,2),(5,67,2),(10,64,4),(15,62,1),(18,64,2),(22,67,3),(27,71,2)]],
[[(0,71,2),(2,66,1),(5,71,2),(8,74,1),(10,71,1),(13,66,2),(16,71,2),(18,66,1),(21,71,2),(24,74,1),(26,78,1),(29,74,2)],
 [(0,71,2),(2,66,1),(5,71,2),(8,74,1),(10,71,1),(13,66,2),(16,71,2),(18,66,1),(21,71,2),(24,69,1),(26,66,1),(29,62,2)],
 [(0,67,2),(2,62,1),(5,67,2),(8,71,1),(10,67,1),(13,62,2),(16,67,2),(18,62,1),(21,67,2),(24,71,1),(26,74,1),(29,71,2)],
 [(0,69,2),(2,64,1),(5,69,2),(8,73,1),(10,69,1),(13,64,2),(16,69,2),(18,64,1),(21,69,2),(24,73,1),(26,76,1),(29,73,2)]]
]
def arrangetrack(index):
    global i,rng,beat
    i=index
    rng=np.random.default_rng(42137+i)
    title,artist,bpm,genre,key=tracks[i]
    beat=60/bpm
    n=round(256*beat*FS)
    print(title,'begin',n, n/FS,flush=True)
    def empty():return np.zeros((n,2),np.float32)
    # 4 bars + 4 bars = 8 bar phrase, repeated with new orchestration each time
    kick,clap,snare,hh,oh,shaker,rim,toms=make_drumkit()
    drums=empty(); tops=empty(); bottom=empty(); harmony=empty(); lead=empty(); motion=empty()
    for bar in range(64):
        section=bar//8
        v=bar%8
        b=bar*4
        chord=v//2
        root,voicing=chords[i][chord]
        accent=section in (2,3,5,6)
        lift=section in (1,4)
        br=section==4 and v<4
        roll=(v==7 and section in (1,3,4,6,7))
        swing=[.015,.001,.041,.008][i]
        # Kick and top percussion
        for j in range(4):
            beatnum=b+j
            mix(drums,beatnum,kick,.635*(1 if j==0 else .97)*(.67 if br else 1)*(.86 if roll and j==3 else 1))
            if j%2 and (not br or j==3):
                mix(tops,beatnum+.006,clap,.56 if i!=3 else .49)
            elif j==2 and v%4==3 and not roll:
                mix(tops,beatnum+.757+swing,snare,.14,.19)
            mix(tops,beatnum+.5,oh if accent or (v>=2 and not br) else hh,(.224 if j%2 else .195)*(.53 if br else 1),.2)
            if not br:
                mix(tops,beatnum,hh,.11 if j%2 else .09,-.16)
                if (accent or lift or i==2):
                    mix(tops,beatnum+.25+swing,shaker,.092*rng.uniform(.72,1.12),-.46)
                    mix(tops,beatnum+.75+swing,hh,.13*rng.uniform(.66,1.17),-.30)
                if (j+v)%4==3 and accent:
                    mix(tops,beatnum+.875,hh,.093,.47)
            if i==3 and accent and j in (0,2):
                mix(tops,beatnum+.25,oh,.114,-.51)
        if accent or i in (2,3) or v>=4:
            for p in [[3,11,14],[7,10,15],[3,6,11,15],[3,7,10,14]][i]:
                if v%2 and p==3:continue
                mix(tops,b+p/4+(swing if p%2 else 0),rim,.126*rng.uniform(.65,1.21),-.31 if p%2 else .38)
        if v==3 or (v==7 and not roll):
            for j,p in enumerate([13,14,15]):
                mix(tops,b+p/4,toms[j],.138+.041*j,j/3-.36)
        if roll:
            for j,p in enumerate([8,10,12,13,14,14.5,15]):
                mix(tops,b+p/4,snare,.116+j*.044,j*.087-.32)
        if v==0:whoosh(tops,b,1 if accent or section==7 else .58)
        # Plucked bass and the sub layer
        phrases=[
          [(0,1.75,0),(2,2.7,0),(6,1.7,0),(9,1,12),(10,1.78,0),(14,1.75,0 if bar%2==0 else 7)],
          [(0,1.8,0),(2,1.92,0),(4,1.95,0),(6,1.85,0),(8,1.85,0),(10,1.85,0),(12,1.85,0),(14,1.88,12 if bar%2 else 0)],
          [(0,2.7,0),(3,1.83,12),(6,1.7,0),(8,1.6,0),(10,1.8,7),(13,1,12),(14,1.67,0)],
          [(0,1,0),(1,1,0),(2,1.7,0),(5,1,12),(6,1.76,0),(9,1,0),(10,1.67,0),(13,1,12),(14,1.74,0)]
        ]
        for p,d,pitch in phrases[i]:
            if roll and p>=12:continue
            if br and p%4:continue
            gain=[.39,.405,.426,.408][i]*(.82 if pitch else 1)
            if br:gain*=.61
            mix(bottom,b+p/4+(swing if p%2 else 0),bass(root+pitch,d*.25,1 if accent else .65),gain)
        # sustained harmonies with a slow evolving stereo spread
        if bar%2==0 and i!=2:
            for j,note in enumerate(voicing):
                mix(harmony,b,keys(note,7.9,'pad',.9 if accent else .69),[.052,.045,.031,.035][i]*(.75 if section in (0,7) else 1),[-.48,.32,.44,-.28][j])
        # Chord stabs
        if i==2 or accent or v>=4 or i==1:
            for p in [[2,6,11,14],[2,5,8,10,14],[0,3,7,10,14],[2,6,10,14]][i]:
                if br and p>2:continue
                if roll and p>=12:continue
                if bar%2==1 and p==14 and i in (0,2):continue
                kind='bell' if i==2 else 'stab'
                for j,note in enumerate(voicing):
                    g=[.04,.057,.065,.033][i]*(1 if accent or i==2 else .62)
                    mix(harmony,b+p/4+(swing if p%2 else 0)+j*.005,keys(note,.78 if i==2 else .44,kind,1 if accent else .68),g,[-.4,.32,.44,-.28][j])
        # Main hook; repeat with timbral and register variation
        if bar%2==0:
            for p,note,d in themes[i][chord]:
                if v==6 and p>=28 and section in (1,3,4,6,7): continue
                if section in (0,7) and p>15 and i!=3:continue
                if section==7 and v>=4 and p>7:continue
                kind=['bell','lead','organ','acid'][i]
                if section in (0,7,4) and i in (1,2):kind='bell'
                g=[.171,.145,.114,.131][i]
                gain=g*(.75 if section in (0,7) else .85 if section in (1,4) else 1)
                if i==3 and section in (0,7) and p%4:continue
                pos=b+p/4+(swing if p%2 else 0)
                mix(lead,pos,keys(note,d/4,kind,.81 if not accent else 1.0),gain,.11*np.cos(p))
                if section in (3,5,6) and i!=2:
                    mix(lead,pos+.002,keys(note-12,d/4,'lead',.72),gain*.52,-.13)
                if i==0 and section in (2,5,6):
                    mix(lead,pos,keys(note,d/4,'lead',.86),gain*.46,.11)
        # Answering arpeggios
        if section in (1,3,5,6) or section==4 and v>=4:
            for nstep in range(8):
                if (nstep+bar)%4==1 or roll and nstep>5:continue
                p=nstep*.5
                note=voicing[[1,0,2,0,3,1,2,1][(nstep+bar%2*3)%8]]+12
                mix(motion,b+p,keys(note,.239,'bell' if i!=3 else 'acid',.62),.045 if i!=3 else .032,.57*np.cos(nstep*.93))
    print(title,'arranged',flush=True)
    sidechain(bottom,.93)
    sidechain(harmony,.69 if i in (1,3) else .53)
    echo(lead,.75,.275)
    room(lead,.237,.327)
    sidechain(lead,.34)
    echo(motion,.75,.34)
    room(motion,.32,.29)
    sidechain(motion,.58)
    room(tops,.145,.094)
    room(harmony,.19,.211)
    for name in ('drums','bottom','tops','harmony','lead','motion'):
        z=locals()[name]
        print(title,name,round(20*np.log10(rms(z)),2),'dB RMS',round(abs(z).max(),2),flush=True)
    mixdown = drums + bottom*[.81,.765,.83,.774][i] + tops*1.09
    mixdown += harmony*[1.83,1.73,1.5,2.18][i]
    mixdown += lead*[1.38,2.52,1.95,2.06][i]
    mixdown += motion*[2.13,2.08,1.95,2.7][i]
    del drums,bottom,tops,harmony,lead,motion
    mixdown=filt(mixdown,27,'high').astype(np.float32)
    drive=.94
    mixdown=np.tanh(mixdown*drive)
    mixdown=peak(mixdown)*.792
    mixdown[:44] *= np.linspace(0,1,44,dtype=np.float32)[:,None]
    mixdown[-110:] *= np.linspace(1,0,110,dtype=np.float32)[:,None]
    # Loudness check for each phrase
    print(title,'loudness',20*np.log10(rms(mixdown)),[round(float(20*np.log10(rms(z))),1) for z in np.array_split(mixdown,8)],flush=True)
    base=['ffmpeg','-y','-nostdin','-loglevel','error']
    subprocess.run(base+['-f','f32le','-ar',str(FS),'-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a','112k','-write_xing','1','-metadata','title='+title,'-metadata','artist='+artist,'-metadata','genre='+genre,'-metadata','TBPM='+str(bpm),'-metadata','TKEY='+key,str(i)+'.mp3'],input=mixdown.astype(np.float32).tobytes(),check=True)
    raw=subprocess.check_output(base+['-i',str(i)+'.mp3','-f','f32le','-ac','2','-ar',str(FS),'pipe:1'])
    decoded=np.frombuffer(raw,dtype=np.float32).reshape(-1,2)
    assert len(decoded)==len(mixdown)
    first=[int(np.argmax(np.abs(z[:round(.04*FS),0]))) for z in np.array_split(decoded,256)]
    print(title,'decoded',len(decoded),'peak',np.max(abs(decoded)),'kick peaks ms',np.percentile(first,[0,50,100])*1000/FS,flush=True)
    peaks=np.maximum.reduceat(np.max(abs(decoded),axis=1),(np.arange(1400)*len(decoded)//1400))
    Path(str(i)+'.json').write_text(json.dumps([round(float(v),3) for v in peak(peaks)],separators=(',',':')))
    keys.cache_clear()
    bass.cache_clear()
if __name__=='__main__':
    for index in sys.argv[1:]:
        arrangetrack(int(index))
