# Is an MP4 one turn, repeated without a flaw? python3 -I tests/turn.py file.mp4
import subprocess, sys, collections
f = sys.argv[1]; r = subprocess.run(['ffmpeg', '-v', 'warning', '-i', f, '-map', '0:v', '-f', 'framemd5', '-'], capture_output=True, text=True); h = [l.split(',')[-1].strip() for l in r.stdout.splitlines() if l and l[0] != '#']
t = next((t for t in range(1, len(h) + 1) if len(h) % t == 0 and all(h[i] == h[i % t] for i in range(len(h)))), 0); print('frames', len(h), 'different', len(set(h)), 'repeats after', t, 'warnings', repr(r.stderr.strip()[:300]))
p = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time,dts_time,duration_time,size,flags', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout.split(); q = [x.split(',') for x in p]; d = sorted(float(x[0]) for x in q)
print('steps', collections.Counter(round(b - a, 4) for a, b in zip(d, d[1:])), 'keys', sum('K' in x[4] for x in q), 'KB in a turn', round(sum(int(x[3]) for x in q[:t or 1]) / 1000), 'largest', max(int(x[3]) for x in q))
