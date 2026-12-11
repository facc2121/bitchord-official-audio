import express from 'express';
import { Innertube, Platform } from 'youtubei.js/web';
Platform.shim.eval = async (data) => {
  return new Function(data.output)();
};

const app = express();
const PORT = process.env.PORT || 3000;

const yt = await Innertube.create({
  lang: 'es',
  location: 'UY'
});

const MANIFEST = {
  id: 'dev.officialaudio.bitchord',
  name: 'Official Audio Filter',
  version: '1.0.0',
  resources: ['search', 'stream']
};

app.get('/manifest.json', (req, res) => {
  res.json(MANIFEST);
});

app.get('/search', async (req, res) => {
  try {
    const query = String(req.query.q || '').trim();

    if (!query) {
      return res.json({ tracks: [] });
    }

    const results = await yt.music.search(query, { type: 'song' });
    const shelf = results.contents?.find(item => item.type === 'MusicShelf' && item.title?.text === 'Canciones');
const songs = shelf?.contents || [];

    const tracks = [];
    const seen = new Set();

    for (const song of songs) {
      if (!song.id || !song.title || song.item_type !== 'song') {
        continue;
      }

      const title = song.title;
      const artist = song.artists?.map(a => a.name).join(', ') || '';

      // Evitar versiones alternativas claramente identificadas.
      if (/\b(live|remix|cover|karaoke|instrumental|sped up|slowed|nightcore)\b/i.test(title)) {
        continue;
      }

      const key = `${title.toLowerCase()}-${artist.toLowerCase()}`;

      if (seen.has(key)) {
        continue;
      }

      seen.add(key);

      tracks.push({
        id: song.id,
        title,
        artist,
        album: song.album?.name || '',
        duration: song.duration?.seconds || 0,
        artworkURL: song.thumbnails?.at(-1)?.url || '',
        format: 'webm',
        audioQuality: 'HIGH'
      });

      if (tracks.length >= 10) break;
    }

    res.json({ tracks });
  } catch (error) {
    console.error('Error buscando canciones:', error);
    res.status(500).json({ tracks: [], error: 'Error al buscar canciones' });
  }
});

app.get('/stream/:id', async (req, res) => {
  try {
    const info = await yt.music.getInfo(req.params.id);

    if (info.basic_info?.is_live || info.basic_info?.is_live_content) {
      return res.status(404).json({ error: 'Contenido en directo no admitido' });
    }

    const format = info.chooseFormat({
      type: 'audio',
      quality: 'best'
    });

    if (!format) {
      return res.status(404).json({ error: 'No se encontró audio disponible' });
    }

    const audioUrl = await format.decipher(yt.session.player);
    const mime = format.mime_type || 'audio/webm';
    const codec = mime.includes('opus') ? 'opus' :
      mime.includes('mp4a') || mime.includes('aac') ? 'aac' : 'unknown';

    res.json({
      url: audioUrl,
      format: mime.includes('mp4') ? 'm4a' : 'webm',
      codec,
      container: mime.includes('mp4') ? 'mp4' : 'webm',
      manifest: 'none',
      encrypted: false
    });
  } catch (error) {
    console.error('Error obteniendo audio:', error);
    res.status(500).json({ error: 'No se pudo obtener el audio' });
  }
});

app.listen(PORT, () => {
  console.log(`Official Audio Filter funcionando en el puerto ${PORT}`);
});