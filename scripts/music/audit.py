import numpy as np, scipy.signal as ss, json, subprocess
from pathlib import Path
for i,bpm in enumerate([124,128,126,132]):
    x=np.frombuffer(subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(i)+'.mp3','-f','f32le','-ac','2','-ar','44100','pipe:1']),dtype=np.float32).reshape(-1,2)
    y=x.mean(axis=1)
    assert len(x)==round(256*60*44100/bpm)
    assert np.max(abs(x))<1
    assert abs(y[0]-y[-1])<.09, (i,y[0],y[-1])
    print(i,'DURATION',len(x)/44100,'EDGE',np.round(y[[0,-1]],4),'PEAK',np.max(abs(x)))
    ps=json.loads(Path(f'{i}.json').read_text())
    assert len(ps)==1400 and min(ps)>=0 and max(ps)==1
    print('Peaks',np.round(np.percentile(ps,[0,10,50,90,100]),3))
    low=ss.sosfilt(ss.butter(2,[35,135],btype='band',output='sos',fs=44100),y)
    env=np.sqrt(np.mean(low[:len(y)//49*49].reshape(-1,49)**2,1))
    env-=np.mean(env)
    a=ss.correlate(env,env)[len(env)-1:]
    lag=np.argmax(a[340:560])+340
    off=.5*(a[lag-1]-a[lag+1])/(a[lag-1]-2*a[lag]+a[lag+1])
    estimate=60*900/(lag+off)
    print('BPM from 35-135 Hz envelope autocorrelation',round(estimate,3))
    assert abs(estimate-bpm)<.1
    print('Low band RMS for beat onsets, percentiles',np.round(np.percentile([np.sqrt(np.mean(low[j:j+3969]**2)) for j in np.round(np.arange(256)*60*44100/bpm).astype(int)],[0,50,100]),4))
    print('Channel correlation',round(np.corrcoef(x.T)[0,1],3))
