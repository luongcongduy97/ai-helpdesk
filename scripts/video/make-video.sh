#!/usr/bin/env bash
# Turn the recording from scripts/video/demo-video.spec.ts into
#   docs/video/ai-helpdesk-demo.mp4         (captions burned in, for muted autoplay)
#   docs/video/ai-helpdesk-demo-clean.mp4   (no captions, to add your own voice)
#   docs/video/ai-helpdesk-demo.srt         (captions as a separate file)
# Waits for the live site are played faster; caption times follow the same timeline.
# Needs ffmpeg with libass and libx264.
set -euo pipefail
out="$PWD/docs/video"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
node - "$out" "$work" <<'JS'
const fs = require("fs");
const [out, work] = process.argv.slice(2);
const { video, trimStart, end, scenes, fast = [] } = JSON.parse(fs.readFileSync(`${out}/scenes.json`, "utf8"));

// Pieces of the raw recording, each with a playback speed.
const pieces = [];
let t = trimStart;
for (const f of [...fast].sort((a, b) => a.from - b.from)) {
  const from = Math.max(f.from, t);
  if (f.to <= from) continue;
  if (from > t) pieces.push({ from: t, to: from, speed: 1 });
  pieces.push({ from, to: f.to, speed: f.speed });
  t = f.to;
}
if (end > t) pieces.push({ from: t, to: end, speed: 1 });
const mapTime = (raw) => {
  let out = 0;
  for (const p of pieces) {
    if (raw <= p.from) break;
    out += (Math.min(raw, p.to) - p.from) / p.speed;
  }
  return out;
};

const filter = pieces
  .map((p, i) => `[0:v]trim=start=${p.from.toFixed(3)}:end=${p.to.toFixed(3)},setpts=(PTS-STARTPTS)/${p.speed}[v${i}]`)
  .concat(`${pieces.map((_, i) => `[v${i}]`).join("")}concat=n=${pieces.length}:v=1:a=0,fps=30[out]`)
  .join(";\n");
fs.writeFileSync(`${work}/filter.txt`, filter);
fs.writeFileSync(`${work}/input.txt`, video);

const ts = (s) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
const srt = scenes
  .map((s, i) => {
    const from = mapTime(s.start);
    const to = mapTime(scenes[i + 1]?.start ?? end) - 0.1;
    return `${i + 1}\n${ts(from)} --> ${ts(to)}\n${s.caption}\n`;
  })
  .join("\n");
fs.writeFileSync(`${out}/ai-helpdesk-demo.srt`, srt);
fs.writeFileSync(`${work}/length.txt`, mapTime(end).toFixed(1));
JS
cp "$out/ai-helpdesk-demo.srt" "$work/captions.srt"
cd "$work"
style="FontName=Helvetica,FontSize=13,PrimaryColour=&H00FFFFFF,OutlineColour=&H60000000,BorderStyle=3,Outline=6,Shadow=0,MarginV=22"
ffmpeg -loglevel error -y -i "$(cat input.txt)" -filter_complex_script filter.txt -map "[out]" \
  -c:v libx264 -crf 18 -preset slow -pix_fmt yuv420p -movflags +faststart -an "$out/ai-helpdesk-demo-clean.mp4"
ffmpeg -loglevel error -y -i "$out/ai-helpdesk-demo-clean.mp4" -vf "subtitles=captions.srt:force_style='$style'" \
  -c:v libx264 -crf 18 -preset slow -pix_fmt yuv420p -movflags +faststart -an "$out/ai-helpdesk-demo.mp4"
for f in ai-helpdesk-demo.mp4 ai-helpdesk-demo-clean.mp4 ai-helpdesk-demo.srt; do
  echo "docs/video/$f $(du -h "$out/$f" | cut -f1)"
done
echo "Length: $(cat length.txt)s"
