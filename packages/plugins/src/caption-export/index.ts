import { captionProvider, exportCaptions, players, readCaptions, requirePlayer } from '@frametica/contracts';
import type { CaptionCue } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';

function clock(ms: number) {
  const whole = Math.floor(ms / 1000);
  const unit = (value: number) => String(value).padStart(2, '0');
  return `${unit(Math.floor(whole / 3600))}:${unit(Math.floor(whole / 60) % 60)}:${unit(whole % 60)}.${String(ms % 1000).padStart(3, '0')}`;
}

function vtt(cues: readonly CaptionCue[]) {
  const ordered = [...cues]
    .filter((cue) => cue.text.trim() && Number.isSafeInteger(cue.startMs) && cue.startMs >= 0)
    .sort((first, second) => first.startMs - second.startMs);
  if (!ordered.length) throw new Error('There are no subtitle cues to export.');
  const lines = ordered.map((cue, index) => {
    const next = ordered[index + 1]?.startMs;
    const fallback = next !== undefined && next > cue.startMs ? Math.min(next, cue.startMs + 7000) : cue.startMs + 3000;
    const end =
      cue.endMs !== undefined && Number.isSafeInteger(cue.endMs) && cue.endMs > cue.startMs ? cue.endMs : fallback;
    const text = cue.text
      .trim()
      .replace(/\r\n?/g, '\n')
      .replace(/\n[\t \n]*\n/g, '\n')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return `${clock(cue.startMs)} --> ${clock(end)}\n${text}`;
  });
  return new Blob([`WEBVTT\n\n${lines.join('\n\n')}\n`], { type: 'text/vtt;charset=utf-8' });
}

export const captionExport = definePlugin({
  id: 'caption-export',
  requires: [captionProvider, players],
  provides: [readCaptions, exportCaptions],
  activate(ctx) {
    const service = ctx.get(players);
    const provider = ctx.get(captionProvider);
    async function read(id: string, signal: AbortSignal) {
      const player = requirePlayer(service, id);
      const cues = await provider.read(player, signal);
      signal.throwIfAborted();
      if (requirePlayer(service, id).mediaId !== player.mediaId) throw new Error('The active video changed.');
      const suffix = /^[\w-]{1,64}$/.test(player.mediaId) ? `-${player.mediaId}` : '';
      return { cues, exportVtt: () => ({ blob: vtt(cues), filename: `captions${suffix}.vtt` }) };
    }
    ctx.provide(readCaptions, read);
    ctx.provide(exportCaptions, async (id, signal) => (await read(id, signal)).exportVtt());
  },
});
