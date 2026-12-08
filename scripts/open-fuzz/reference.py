"""Generate an original 120-BPM synthetic music fixture; no third-party media."""
import sys
import wave
from pathlib import Path
import numpy as np

target = Path(sys.argv[1])
seconds = float(sys.argv[2]) if len(sys.argv) > 2 else 126
rate = 22050
time = np.arange(round(seconds * rate)) / rate
beat = np.mod(time - .18, .5)
bar = np.floor(np.maximum(0,time-.18) / 2)
chord = np.array([0,5,7,0])[bar.astype(int)%4]
root = 65.406 * 2**(chord/12)
phase = np.cumsum(2*np.pi*root/rate)
kick = np.sin(2*np.pi*(44*beat + 1.8*(1-np.exp(-beat*31))))*np.exp(-beat*37)
transient = np.sin(2*np.pi*528*beat)*np.exp(-beat*86)
pad = np.sin(phase)*.077 + np.sin(phase*4*2**(4/12))*.05 + np.sin(phase*4*2**(7/12))*.038
arpeggio = np.sin(phase*6 + np.sin(time*1.1))*np.maximum(0,np.cos(2*np.pi*time*2))*.041
accent = np.where(np.floor(time / 16)%2 == 0,.72,1)
mix = (.62*kick+.23*transient+pad+arpeggio)*accent*np.minimum(1,time*9)*np.minimum(1,(seconds-time)*3)
with wave.open(str(target),"wb") as file:
    file.setparams((1,2,rate,0,"NONE","not compressed"))
    file.writeframes(np.int16(np.clip(mix,-1,1)*32767).tobytes())
