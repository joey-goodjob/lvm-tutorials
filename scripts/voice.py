"""配音：python scripts/voice.py <视频>
用免费的 edge-tts 给 script.json 里每个场景的 say 生成英文配音，同时记下每句话的时间（给字幕用）。
产物：public/<视频>/voice/<场景>.mp3 + public/<视频>/voice/manifest.json"""
import asyncio, json, os, re, sys
import edge_tts

VOICE = os.environ.get('TTS_VOICE', 'en-US-AndrewMultilingualNeural')
RATE = os.environ.get('TTS_RATE', '+4%')


def chunks(text, max_len=64):
    """把一句长话按标点拆成适合一行字幕的小段"""
    parts = re.split(r'(?<=[,.;:?!])\s+', text.strip())
    out, cur = [], ''
    for p in parts:
        if cur and len(cur) + 1 + len(p) > max_len:
            out.append(cur)
            cur = p
        else:
            cur = f'{cur} {p}'.strip()
    if cur:
        out.append(cur)
    return out


async def gen(text, path):
    com = edge_tts.Communicate(text, VOICE, rate=RATE)
    events = []
    with open(path, 'wb') as f:
        async for ch in com.stream():
            if ch['type'] == 'audio':
                f.write(ch['data'])
            elif ch['type'] in ('WordBoundary', 'SentenceBoundary'):
                events.append({'type': ch['type'], 'start': ch['offset'] / 1e7, 'end': (ch['offset'] + ch['duration']) / 1e7, 'text': ch['text']})
    duration = max((e['end'] for e in events), default=len(text) / 14)
    # 字幕：按说话时间把每一小段文字分配出去（按字数比例）
    pieces = chunks(text)
    total = sum(len(p) for p in pieces) or 1
    t, caps = 0.0, []
    for p in pieces:
        d = duration * len(p) / total
        caps.append({'start': round(t, 3), 'end': round(t + d, 3), 'text': p})
        t += d
    return round(duration, 3), caps


async def main(video):
    script = json.load(open(f'videos/{video}/script.json'))
    out = f'public/{video}/voice'
    os.makedirs(out, exist_ok=True)
    manifest = {}
    for s in script['scenes']:
        if not s.get('say'):
            continue
        path = f'{out}/{s["id"]}.mp3'
        for attempt in range(6):  # 免费语音服务偶尔断开或限流：退避重试
            try:
                duration, caps = await gen(s['say'], path)
                break
            except Exception as e:
                if attempt == 5:
                    raise
                wait = 8 * (attempt + 1)
                print(f'{s["id"]}: {type(e).__name__}, retry in {wait}s')
                await asyncio.sleep(wait)
        manifest[s['id']] = {'file': f'{video}/voice/{s["id"]}.mp3', 'duration': duration, 'captions': caps}
        print(f'{s["id"]}: {duration:.2f}s')
    json.dump(manifest, open(f'{out}/manifest.json', 'w'), indent=1)


asyncio.run(main(sys.argv[1]))
