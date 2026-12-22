const THEMES = ['light', 'dark', 'glass'];
const ICONS = ['☀️', '🌙', '💎'];
let themeIdx = 0;
const savedTheme = localStorage.getItem('kizamiaWebTVTheme');
if (THEMES.includes(savedTheme)) themeIdx = THEMES.indexOf(savedTheme);
const themeBtn = document.getElementById('themeToggle');
function applyTheme() {
  document.body.setAttribute('data-theme', THEMES[themeIdx]);
  themeBtn.textContent = ICONS[themeIdx];
  localStorage.setItem('kizamiaWebTVTheme', THEMES[themeIdx]);
}
themeBtn.addEventListener('click', () => {
  themeIdx = (themeIdx + 1) % THEMES.length;
  applyTheme();
});
applyTheme();

const SVG_ICONS = {
  play: '<svg viewBox="0 0 24 24"><polygon points="6,4 20,12 6,20" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16" fill="currentColor"/><rect x="14" y="4" width="4" height="16" fill="currentColor"/></svg>',
  volumeOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>',
  volumeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>',
  fullscreen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>',
};

const MAIN_PLAYLIST_URL = 'https://ngrch.github.io/iptv/ru.m3u';
const HLS_SCRIPT_URL = 'https://cdn.jsdelivr.net/npm/hls.js@1';
const EPG_URLS = [
  'https://iptvx.one/EPG_LITE',
  'https://epg.pw/xmltv/epg_RU.xml'
];

const loaderScreen = document.getElementById('loaderScreen');
const playerScreen = document.getElementById('playerScreen');
const loaderStatus = document.getElementById('loaderStatus');
const mainPlaylistCount = document.getElementById('mainPlaylistCount');
const loadMainPlaylistBtn = document.getElementById('loadMainPlaylistBtn');

const tabBtns = document.querySelectorAll('.tab-btn');
const tabFile = document.getElementById('tabFile');
const tabUrl = document.getElementById('tabUrl');

const playlistFileInput = document.getElementById('playlistFileInput');
const playlistUrlInput = document.getElementById('playlistUrlInput');
const loadUrlBtn = document.getElementById('loadUrlBtn');
const changePlaylistBtn = document.getElementById('changePlaylistBtn');

const video = document.getElementById('videoPlayer');
const playerContainer = document.getElementById('playerContainer');
const overlay = document.getElementById('playerOverlay');
const overlayText = document.getElementById('overlayText');
const centerPlayBtn = document.getElementById('centerPlayBtn');

const playerChannelName = document.getElementById('playerChannelName');
const liveBadge = document.getElementById('liveBadge');
const playerFavBtn = document.getElementById('playerFavBtn');

const playPauseBtn = document.getElementById('playPauseBtn');
const muteBtn = document.getElementById('muteBtn');
const volumeSlider = document.getElementById('volumeSlider');
const timeLabel = document.getElementById('timeLabel');
const goLiveBtn = document.getElementById('goLiveBtn');
const qualitySelect = document.getElementById('qualitySelect');
const pipBtn = document.getElementById('pipBtn');
const fullscreenBtn = document.getElementById('fullscreenBtn');

const epgTitle = document.getElementById('epgTitle');
const epgTime = document.getElementById('epgTime');

const channelListEl = document.getElementById('channelList');
const favoritesBlock = document.getElementById('favoritesBlock');
const favoritesList = document.getElementById('favoritesList');
const favCount = document.getElementById('favCount');
const nowPlayingEl = document.getElementById('nowPlayingName');
const searchInput = document.getElementById('searchInput');
const playlistMeta = document.getElementById('playlistMeta');
const prevBtn = document.getElementById('prevChannelBtn');
const nextBtn = document.getElementById('nextChannelBtn');

const remoteToggleBtn = document.getElementById('remoteToggleBtn');
const remoteStatus = document.getElementById('remoteStatus');

const LS_PLAYLIST = 'kizamiaWebTVPlaylist';
const LS_FAVORITES = 'kizamiaWebTVFavorites';
const LS_TV_PEER_ID = 'kizamiaWebTVPeerId';

const isTouchDevice = window.matchMedia('(hover: none)').matches || 'ontouchstart' in window;

let channels = [];
let currentIndex = -1;
let currentChannel = null;
let hls = null;
let favorites = [];
let epgData = null;
let epgLoaded = false;
let epgLoading = false;
let epgRetryTimer = null;
let epgUpdateTimer = null;
let mainPlaylistCache = null;
let playbackToken = 0;

let peer = null;
let remoteConnection = null;
let tvPeerId = null;
let remoteConnected = false;

function loadFavorites() {
  try {
    const raw = localStorage.getItem(LS_FAVORITES);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(x => x && typeof x.url === 'string' && x.url);
  } catch (e) {
    return [];
  }
}

function saveFavorites() {
  try {
    localStorage.setItem(LS_FAVORITES, JSON.stringify(favorites));
  } catch (e) {
    console.warn('Не удалось сохранить избранное:', e);
  }
}

function isFavorite(url) {
  return favorites.some(f => f.url === url);
}

tabBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    tabBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const tab = btn.dataset.tab;
    tabFile.classList.toggle('hidden', tab !== 'file');
    tabUrl.classList.toggle('hidden', tab !== 'url');
    loaderStatus.textContent = '';
    loaderStatus.className = 'loader-status';
  });
});

function setStatus(text, type = '') {
  loaderStatus.textContent = text;
  loaderStatus.className = 'loader-status' + (type ? ' ' + type : '');
}

function extractExtInfName(line) {
  let inQuotes = false;
  let lastComma = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      lastComma = i;
    }
  }
  if (lastComma !== -1) {
    const after = line.slice(lastComma + 1).trim();
    if (after) return after;
  }
  const m = line.match(/tvg-name="([^"]+)"/i);
  if (m && m[1].trim()) return m[1].trim();
  return 'Канал';
}

function parseM3U(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const result = [];
  let current = null;

  for (const line of lines) {
    if (line.startsWith('#EXTINF')) {
      const name = extractExtInfName(line);
      const tvgIdMatch = line.match(/tvg-id="([^"]+)"/);
      current = { name, url: '', tvgId: tvgIdMatch ? tvgIdMatch[1] : null };
    } else if (/^https?:\/\//i.test(line) && current) {
      current.url = line;
      result.push(current);
      current = null;
    }
  }

  return result.filter(c => c.url);
}

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
}

function parseXMLTVDate(str) {
  if (!str) return null;
  const m = str.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?/);
  if (!m) return null;
  const [, Y, M, D, h, min, s, tz] = m;
  let iso = `${Y}-${M}-${D}T${h}:${min}:${s}`;
  if (tz) iso += tz.replace(/(\d{2})(\d{2})/, '$1:$2');
  return new Date(iso);
}

function parseXMLTV(text) {
  const map = new Map();
  const progRe = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g;
  let m;
  while ((m = progRe.exec(text))) {
    const attrs = m[1];
    const body = m[2];
    const chM = attrs.match(/channel="([^"]+)"/);
    if (!chM) continue;
    const startM = attrs.match(/start="([^"]+)"/);
    const stopM = attrs.match(/stop="([^"]+)"/);
    if (!startM || !stopM) continue;
    const start = parseXMLTVDate(startM[1]);
    const stop = parseXMLTVDate(stopM[1]);
    if (!start || !stop) continue;
    const titleM = body.match(/<title[^>]*>([\s\S]*?)<\/title>/);
    const title = titleM ? decodeEntities(titleM[1]).trim() : '';
    const ch = chM[1];
    let arr = map.get(ch);
    if (!arr) {
      arr = [];
      map.set(ch, arr);
    }
    arr.push({ start, stop, title });
  }
  return map;
}

function hasAnyTvgId() {
  for (let i = 0; i < channels.length; i++) {
    if (channels[i].tvgId) return true;
  }
  return false;
}

async function loadEPG() {
  if (epgLoaded || epgLoading) return;
  if (!hasAnyTvgId()) return;

  epgLoading = true;
  try {
    for (const url of EPG_URLS) {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        const map = parseXMLTV(text);
        if (map.size === 0) continue;
        epgData = map;
        epgLoaded = true;
        updateEPG();
        return;
      } catch (e) {
        console.warn('EPG load failed:', url, e);
      }
    }
  } finally {
    epgLoading = false;
  }
}

function formatClock(date) {
  if (!(date instanceof Date)) return '';
  return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function updateEPG() {
  if (!currentChannel || !currentChannel.tvgId) {
    epgTitle.textContent = 'Нет данных о программе';
    epgTime.textContent = '';
    return;
  }
  if (!epgLoaded) {
    epgTitle.textContent = epgLoading ? 'Загрузка программы…' : 'Нет данных о программе';
    epgTime.textContent = '';
    return;
  }
  const list = epgData.get(currentChannel.tvgId);
  if (!list || list.length === 0) {
    epgTitle.textContent = 'Нет данных о программе';
    epgTime.textContent = '';
    return;
  }
  const now = new Date();
  const current = list.find(p => now >= p.start && now < p.stop);
  if (current) {
    epgTitle.textContent = current.title || 'Без названия';
    epgTime.textContent = `${formatClock(current.start)} — ${formatClock(current.stop)}`;
  } else {
    epgTitle.textContent = 'Нет данных о программе';
    epgTime.textContent = '';
  }
}

function startEpgTimers() {
  loadEPG();
  if (!epgRetryTimer) {
    epgRetryTimer = setInterval(() => {
      if (epgLoaded) {
        clearInterval(epgRetryTimer);
        epgRetryTimer = null;
        return;
      }
      loadEPG();
    }, 15000);
  }
  if (!epgUpdateTimer) {
    epgUpdateTimer = setInterval(updateEPG, 60000);
  }
}

let hlsLoaderPromise = null;
function ensureHls() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (hlsLoaderPromise) return hlsLoaderPromise;
  hlsLoaderPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = HLS_SCRIPT_URL;
    s.async = true;
    s.onload = () => resolve(window.Hls);
    s.onerror = () => {
      hlsLoaderPromise = null;
      reject(new Error('Не удалось загрузить hls.js'));
    };
    document.head.appendChild(s);
  });
  return hlsLoaderPromise;
}

let uiTimer = null;
let clickTimer = null;
let lastShowUi = 0;
let lastLiveText = null;
let lastGoLiveVisible = null;

function initPlayerUI() {
  playPauseBtn.innerHTML = SVG_ICONS.play;
  centerPlayBtn.innerHTML = SVG_ICONS.play;
  muteBtn.innerHTML = SVG_ICONS.volumeOn;
  fullscreenBtn.innerHTML = SVG_ICONS.fullscreen;

  if (document.pictureInPictureEnabled && typeof video.requestPictureInPicture === 'function') {
    pipBtn.classList.remove('hidden');
  } else {
    pipBtn.classList.add('hidden');
  }

  playPauseBtn.addEventListener('click', togglePlay);
  centerPlayBtn.addEventListener('click', togglePlay);

  muteBtn.addEventListener('click', () => {
    video.muted = !video.muted;
    broadcastState();
  });

  volumeSlider.addEventListener('input', () => {
    const v = parseFloat(volumeSlider.value);
    video.volume = v;
    video.muted = v === 0;
    broadcastState();
  });

  fullscreenBtn.addEventListener('click', toggleFullscreen);
  pipBtn.addEventListener('click', togglePiP);

  qualitySelect.addEventListener('change', () => {
    if (!hls) return;
    const val = Number(qualitySelect.value);
    hls.currentLevel = val;
  });

  goLiveBtn.addEventListener('click', () => {
    const edge = getLiveEdge();
    if (edge && isFinite(edge)) {
      try { video.currentTime = edge; } catch (e) {}
      video.play().catch(() => {});
    }
  });

  playerFavBtn.addEventListener('click', () => {
    if (currentChannel) toggleFavorite(currentChannel);
  });

  video.addEventListener('click', () => {
    if (isTouchDevice) {
      togglePlay();
      return;
    }
    if (clickTimer) {
      clearTimeout(clickTimer);
      clickTimer = null;
      return;
    }
    clickTimer = setTimeout(() => {
      clickTimer = null;
      togglePlay();
    }, 220);
  });

  if (!isTouchDevice) {
    video.addEventListener('dblclick', () => {
      if (clickTimer) {
        clearTimeout(clickTimer);
        clickTimer = null;
      }
      toggleFullscreen();
    });
  }

  video.addEventListener('play', () => {
    updatePlayPauseUI();
    showUI();
    broadcastState();
  });
  video.addEventListener('pause', () => {
    updatePlayPauseUI();
    playerContainer.classList.remove('ui-hidden');
    clearTimeout(uiTimer);
    broadcastState();
  });
  video.addEventListener('playing', () => {
    overlay.classList.add('hidden');
    updatePlayPauseUI();
    showUI();
  });
  video.addEventListener('waiting', () => {
    overlayText.textContent = 'Буферизация...';
    overlay.classList.remove('hidden');
    updatePlayPauseUI();
  });
  video.addEventListener('timeupdate', updateLiveUI);
  video.addEventListener('volumechange', () => {
    updateVolumeUI();
    broadcastState();
  });
  video.addEventListener('error', () => {
    if (hls) return;
    overlayText.textContent = 'Ошибка воспроизведения.';
    overlay.classList.remove('hidden');
    updatePlayPauseUI();
  });

  playerContainer.addEventListener('mousemove', () => showUI());
  playerContainer.addEventListener('mouseleave', () => {
    if (!video.paused) playerContainer.classList.add('ui-hidden');
  });
  playerContainer.addEventListener('touchstart', () => showUI(true), { passive: true });

  window.addEventListener('keydown', (e) => {
    const tag = (document.activeElement && document.activeElement.tagName || '').toUpperCase();
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
    } else if (e.code === 'KeyM') {
      video.muted = !video.muted;
    } else if (e.code === 'KeyF') {
      toggleFullscreen();
    } else if (e.code === 'ArrowUp') {
      e.preventDefault();
      video.volume = Math.min(1, video.volume + 0.05);
      video.muted = false;
    } else if (e.code === 'ArrowDown') {
      e.preventDefault();
      video.volume = Math.max(0, video.volume - 0.05);
    }
  });
}

function showUI(force = false) {
  const now = Date.now();
  if (!force && now - lastShowUi < 100) return;
  lastShowUi = now;
  playerContainer.classList.remove('ui-hidden');
  clearTimeout(uiTimer);
  if (video.paused || force) return;
  uiTimer = setTimeout(() => {
    if (!video.paused) playerContainer.classList.add('ui-hidden');
  }, 3000);
}

function togglePlay() {
  if (video.paused || video.ended) {
    video.play().catch(() => {});
  } else {
    video.pause();
  }
}

function toggleFullscreen() {
  const el = playerContainer;
  if (!document.fullscreenElement) {
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (typeof video.webkitEnterFullscreen === 'function') {
      try { video.webkitEnterFullscreen(); } catch (e) {}
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    }
  } else {
    if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  }
}

async function togglePiP() {
  if (!document.pictureInPictureEnabled) return;
  try {
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
    } else {
      await video.requestPictureInPicture();
    }
  } catch (e) {
    console.warn('PiP error:', e);
  }
}

function updatePlayPauseUI() {
  const paused = video.paused || video.ended;
  playPauseBtn.innerHTML = paused ? SVG_ICONS.play : SVG_ICONS.pause;
  const overlayHidden = overlay.classList.contains('hidden');
  centerPlayBtn.classList.toggle('hidden', !(paused && overlayHidden));
}

function updateVolumeUI() {
  const muted = video.muted || video.volume === 0;
  muteBtn.innerHTML = muted ? SVG_ICONS.volumeOff : SVG_ICONS.volumeOn;
  volumeSlider.value = muted ? 0 : video.volume;
}

function getLiveEdge() {
  try {
    if (video.seekable && video.seekable.length > 0) {
      return video.seekable.end(video.seekable.length - 1);
    }
  } catch (e) {}
  if (hls && typeof hls.liveSyncPosition === 'number') return hls.liveSyncPosition;
  return video.duration || 0;
}

function isLiveStream() {
  if (hls && hls.levels && hls.levels.length > 0 && hls.liveSyncPosition != null) return true;
  return !isFinite(video.duration);
}

function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}

function updateLiveUI() {
  const live = isLiveStream();
  liveBadge.classList.toggle('hidden', !live);

  let text;
  if (!live) {
    text = formatTime(video.currentTime) + ' / ' + formatTime(video.duration);
  } else {
    text = 'LIVE';
  }
  if (text !== lastLiveText) {
    timeLabel.textContent = text;
    lastLiveText = text;
  }

  let showGoLive = false;
  if (live) {
    const edge = getLiveEdge();
    showGoLive = edge > 0 && video.currentTime < edge - 10;
  }
  if (showGoLive !== lastGoLiveVisible) {
    goLiveBtn.classList.toggle('hidden', !showGoLive);
    lastGoLiveVisible = showGoLive;
  }
}

function populateQuality(hlsInstance) {
  qualitySelect.innerHTML = '';
  if (!hlsInstance.levels || hlsInstance.levels.length <= 1) {
    qualitySelect.classList.add('hidden');
    return;
  }
  qualitySelect.add(new Option('Авто', -1));
  hlsInstance.levels.forEach((lvl, i) => {
    const label = lvl.height ? lvl.height + 'p' : (Math.round(lvl.bitrate / 1000) + ' кбит/с');
    qualitySelect.add(new Option(label, i));
  });
  qualitySelect.value = hlsInstance.currentLevel >= 0 ? String(hlsInstance.currentLevel) : '-1';
  qualitySelect.classList.remove('hidden');
}

function destroyHls() {
  if (hls) {
    try { hls.destroy(); } catch (e) {}
    hls = null;
  }
  video.removeAttribute('src');
  video.load();
}

function renderFavorites() {
  if (favorites.length === 0) {
    favoritesBlock.classList.add('hidden');
    favoritesList.innerHTML = '';
    return;
  }
  favoritesBlock.classList.remove('hidden');
  favCount.textContent = '(' + favorites.length + ')';
  favoritesList.innerHTML = '';
  const fragment = document.createDocumentFragment();

  favorites.forEach(fav => {
    const item = document.createElement('div');
    item.className = 'fav-item' + (currentChannel && currentChannel.url === fav.url ? ' active' : '');
    item.dataset.url = fav.url;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'fav-item-name';
    nameSpan.textContent = fav.name || 'Канал';
    nameSpan.title = fav.name || '';

    const delBtn = document.createElement('button');
    delBtn.className = 'fav-del-btn';
    delBtn.title = 'Убрать из избранного';
    delBtn.textContent = '★';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeFavorite(fav.url);
    });

    item.appendChild(nameSpan);
    item.appendChild(delBtn);
    item.addEventListener('click', () => playChannelObject(fav));
    fragment.appendChild(item);
  });

  favoritesList.appendChild(fragment);
}

function updatePlayerFavoriteBtn() {
  if (!currentChannel) {
    playerFavBtn.textContent = '☆';
    playerFavBtn.classList.remove('active');
    playerFavBtn.title = 'В избранное';
    return;
  }
  const fav = isFavorite(currentChannel.url);
  playerFavBtn.textContent = fav ? '★' : '☆';
  playerFavBtn.classList.toggle('active', fav);
  playerFavBtn.title = fav ? 'Убрать из избранного' : 'В избранное';
}

function toggleFavorite(ch) {
  if (!ch || !ch.url) return;
  if (isFavorite(ch.url)) {
    removeFavorite(ch.url);
  } else {
    favorites.push({ name: ch.name || 'Канал', url: ch.url });
    saveFavorites();
    renderFavorites();
    updateChannelFavButtons();
    updatePlayerFavoriteBtn();
    broadcastState();
  }
}

function removeFavorite(url) {
  favorites = favorites.filter(f => f.url !== url);
  saveFavorites();
  renderFavorites();
  updateChannelFavButtons();
  updatePlayerFavoriteBtn();
  broadcastState();
}

function updateChannelFavButtons() {
  const nodes = channelListEl.querySelectorAll('.channel-item');
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    const url = el.dataset.url;
    if (!url) continue;
    const fav = isFavorite(url);
    const btn = el.querySelector('.fav-btn');
    if (!btn) continue;
    btn.textContent = fav ? '★' : '☆';
    btn.title = fav ? 'Убрать из избранного' : 'В избранное';
    btn.classList.toggle('active', fav);
  }
}

function updateActiveChannelClasses() {
  const nodes = channelListEl.querySelectorAll('.channel-item');
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    el.classList.toggle('active', !!currentChannel && el.dataset.url === currentChannel.url);
  }
  const favNodes = favoritesList.querySelectorAll('.fav-item');
  for (let i = 0; i < favNodes.length; i++) {
    const el = favNodes[i];
    el.classList.toggle('active', !!currentChannel && el.dataset.url === currentChannel.url);
  }
}

function renderChannelList(filter = '') {
  const q = filter.trim().toLowerCase();
  const filtered = [];
  for (let i = 0; i < channels.length; i++) {
    const ch = channels[i];
    if (!q || ch.name.toLowerCase().includes(q)) {
      filtered.push({ ch, idx: i });
    }
  }

  channelListEl.innerHTML = '';
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'channel-item empty';
    empty.textContent = channels.length === 0 ? 'Нет каналов' : 'Каналы не найдены';
    channelListEl.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < filtered.length; i++) {
    const { ch, idx } = filtered[i];
    const fav = isFavorite(ch.url);

    const div = document.createElement('div');
    div.className = 'channel-item' + (currentChannel && ch.url === currentChannel.url ? ' active' : '');
    div.dataset.url = ch.url;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'channel-name';
    nameSpan.textContent = ch.name;
    nameSpan.title = ch.name;

    const favBtn = document.createElement('button');
    favBtn.className = 'fav-btn' + (fav ? ' active' : '');
    favBtn.title = fav ? 'Убрать из избранного' : 'В избранное';
    favBtn.textContent = fav ? '★' : '☆';
    favBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite(ch);
    });

    div.appendChild(nameSpan);
    div.appendChild(favBtn);
    div.addEventListener('click', () => playChannel(idx));
    fragment.appendChild(div);
  }

  channelListEl.appendChild(fragment);
}

function startPlayback(ch) {
  const token = ++playbackToken;

  nowPlayingEl.textContent = ch.name;
  playerChannelName.textContent = ch.name;
  overlayText.textContent = 'Загрузка: ' + ch.name;
  overlay.classList.remove('hidden');
  qualitySelect.innerHTML = '';
  qualitySelect.classList.add('hidden');
  goLiveBtn.classList.add('hidden');
  centerPlayBtn.classList.add('hidden');
  playerContainer.classList.remove('ui-hidden');
  clearTimeout(uiTimer);
  lastLiveText = null;
  lastGoLiveVisible = null;

  destroyHls();

  const showError = (msg) => {
    if (token !== playbackToken) return;
    overlayText.textContent = msg;
    overlay.classList.remove('hidden');
    updatePlayPauseUI();
  };

  const attemptPlay = () => {
    if (token !== playbackToken) return;
    video.play().then(() => {
      if (token !== playbackToken) return;
      overlay.classList.add('hidden');
      updatePlayPauseUI();
    }).catch(() => {
      if (token !== playbackToken) return;
      overlay.classList.add('hidden');
      updatePlayPauseUI();
    });
  };

  const nativeHls = video.canPlayType('application/vnd.apple.mpegurl');

  if (nativeHls) {
    video.src = ch.url;
    video.addEventListener('loadedmetadata', () => {
      if (token !== playbackToken) return;
      attemptPlay();
    }, { once: true });
    video.addEventListener('error', () => {
      showError('Поток недоступен. Попробуйте другой канал.');
    }, { once: true });
    return;
  }

  ensureHls().then((HlsLib) => {
    if (token !== playbackToken) return;
    if (!HlsLib || !HlsLib.isSupported()) {
      showError('Ваш браузер не поддерживает HLS.');
      return;
    }

    hls = new HlsLib({
      enableWorker: true,
      lowLatencyMode: false,
      backBufferLength: 60,
      capLevelToPlayerSize: true,
    });
    hls.loadSource(ch.url);
    hls.attachMedia(video);

    hls.on(HlsLib.Events.MANIFEST_PARSED, () => {
      if (token !== playbackToken) return;
      populateQuality(hls);
      attemptPlay();
    });

    hls.on(HlsLib.Events.ERROR, (event, data) => {
      if (token !== playbackToken) return;
      if (!data.fatal) return;
      if (data.type === HlsLib.ErrorTypes.NETWORK_ERROR) {
        showError('Поток недоступен. Попробуйте другой канал или загрузите другой плейлист.');
      } else if (data.type === HlsLib.ErrorTypes.MEDIA_ERROR) {
        try { hls.recoverMediaError(); } catch (e) { showError('Ошибка воспроизведения.'); }
      } else {
        showError('Не удалось воспроизвести поток.');
      }
    });
  }).catch(() => {
    showError('Не удалось загрузить модуль воспроизведения. Проверьте интернет.');
  });
}

function playChannel(index) {
  if (index < 0 || index >= channels.length) return;
  currentIndex = index;
  currentChannel = {
    name: channels[index].name,
    url: channels[index].url,
    tvgId: channels[index].tvgId,
  };
  startPlayback(currentChannel);
  updateActiveChannelClasses();
  updatePlayerFavoriteBtn();
  updateEPG();
  broadcastState();
}

function playChannelObject(ch) {
  if (!ch || !ch.url) return;
  const idx = channels.findIndex(c => c.url === ch.url);
  currentIndex = idx;
  currentChannel = { name: ch.name || 'Канал', url: ch.url, tvgId: ch.tvgId || null };
  startPlayback(currentChannel);
  updateActiveChannelClasses();
  updatePlayerFavoriteBtn();
  updateEPG();
  broadcastState();
}

function showPlayer() {
  loaderScreen.classList.add('hidden');
  playerScreen.classList.remove('hidden');
  renderFavorites();
  updatePlaylistMeta();
  renderChannelList(searchInput.value);
  updatePlayerFavoriteBtn();
  if (channels.length > 0) {
    playChannel(0);
  }
  startEpgTimers();
}

function showLoader() {
  destroyHls();
  playbackToken++;
  currentChannel = null;
  currentIndex = -1;
  channels = [];
  channelListEl.innerHTML = '';
  playlistMeta.textContent = '';
  nowPlayingEl.textContent = '—';
  playerChannelName.textContent = '—';
  epgTitle.textContent = '—';
  epgTime.textContent = '';
  overlayText.textContent = 'Загрузка...';
  overlay.classList.remove('hidden');
  centerPlayBtn.classList.add('hidden');
  liveBadge.classList.remove('hidden');
  qualitySelect.innerHTML = '';
  qualitySelect.classList.add('hidden');
  goLiveBtn.classList.add('hidden');
  playerScreen.classList.add('hidden');
  loaderScreen.classList.remove('hidden');
  renderFavorites();
}

function updatePlaylistMeta() {
  if (channels.length === 0) {
    playlistMeta.textContent = '';
    return;
  }
  playlistMeta.textContent = `Каналов: ${channels.length}`;
}

function loadPlaylistText(text, sourceLabel, saveToStorage = true) {
  const parsed = parseM3U(text);
  if (parsed.length === 0) {
    setStatus('Не удалось найти каналы в плейлисте. Проверьте формат файла.', 'error');
    return false;
  }

  channels = parsed;
  currentIndex = -1;
  currentChannel = null;

  if (saveToStorage) {
    try {
      localStorage.setItem(LS_PLAYLIST, JSON.stringify({
        text,
        source: sourceLabel,
      }));
    } catch (e) {
      console.warn('Не удалось сохранить плейлист в localStorage:', e);
    }
  }

  setStatus(`Загружено каналов: ${channels.length}`, 'success');
  showPlayer();
  return true;
}

async function fetchMainPlaylist() {
  if (mainPlaylistCache) return mainPlaylistCache;
  const res = await fetch(MAIN_PLAYLIST_URL);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const text = await res.text();
  mainPlaylistCache = text;
  return text;
}

async function checkMainPlaylist() {
  try {
    const text = await fetchMainPlaylist();
    const count = (text.match(/#EXTINF/g) || []).length;
    if (count > 0) {
      mainPlaylistCount.textContent = `(${count} каналов)`;
    }
  } catch (e) {
    console.warn('Не удалось получить количество каналов основного плейлиста:', e);
  }
}

loadMainPlaylistBtn.addEventListener('click', async () => {
  loadMainPlaylistBtn.disabled = true;
  setStatus('Загружаю основной плейлист...');
  try {
    const text = await fetchMainPlaylist();
    loadPlaylistText(text, 'main', true);
  } catch (e) {
    console.error(e);
    mainPlaylistCache = null;
    setStatus('Не удалось загрузить основной плейлист. Проверьте интернет или попробуйте загрузить файл.', 'error');
  } finally {
    loadMainPlaylistBtn.disabled = false;
  }
});

playlistFileInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  setStatus('Читаю файл...');
  try {
    const text = await file.text();
    loadPlaylistText(text, 'file:' + file.name, true);
  } catch (err) {
    console.error(err);
    setStatus('Не удалось прочитать файл.', 'error');
  }
  playlistFileInput.value = '';
});

loadUrlBtn.addEventListener('click', async () => {
  const url = playlistUrlInput.value.trim();
  if (!url) {
    setStatus('Введите ссылку на плейлист.', 'error');
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    setStatus('Ссылка должна начинаться с http:// или https://', 'error');
    return;
  }

  loadUrlBtn.disabled = true;
  setStatus('Загружаю плейлист по ссылке...');
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) {
      throw new Error('HTTP ' + res.status);
    }
    const text = await res.text();
    loadPlaylistText(text, 'url:' + url, true);
  } catch (err) {
    console.error(err);
    setStatus(
      'Не удалось загрузить по ссылке. Возможные причины: сайт блокирует запросы (CORS), ссылка недоступна или формат не подходит. Скачайте файл и загрузите его вручную.',
      'error'
    );
  } finally {
    loadUrlBtn.disabled = false;
  }
});

changePlaylistBtn.addEventListener('click', () => {
  if (confirm('Сменить плейлист? Текущий список каналов будет убран. Избранное сохранится.')) {
    localStorage.removeItem(LS_PLAYLIST);
    showLoader();
  }
});

let searchTimer = null;
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => renderChannelList(searchInput.value), 120);
});

prevBtn.addEventListener('click', () => {
  if (channels.length === 0) return;
  let idx;
  if (currentIndex <= 0) idx = channels.length - 1;
  else idx = currentIndex - 1;
  playChannel(idx);
});

nextBtn.addEventListener('click', () => {
  if (channels.length === 0) return;
  let idx;
  if (currentIndex < 0 || currentIndex >= channels.length - 1) idx = 0;
  else idx = currentIndex + 1;
  playChannel(idx);
});

function generateTvPeerId() {
  return 'tv-' + Math.random().toString(36).substring(2, 10);
}

function createPeer(peerId) {
  if (peer) {
    try { peer.destroy(); } catch (e) {}
  }

  peer = new Peer(peerId, { debug: 1 });

  peer.on('open', (id) => {
    tvPeerId = id;
    localStorage.setItem(LS_TV_PEER_ID, id);
  });

  peer.on('connection', (conn) => {
    remoteConnection = conn;
    setupConnection(conn);
  });

  peer.on('error', (err) => {
    console.error('Peer error:', err);
    if (err.type === 'unavailable-id') {
      localStorage.removeItem(LS_TV_PEER_ID);
      remoteStatus.innerHTML = '<div class="remote-hint">Ошибка: ID занят. Попробуйте снова.</div>';
      remoteStatus.classList.add('error');
      remoteToggleBtn.textContent = '📱 Подключить пульт';
    }
  });

  peer.on('disconnected', () => {
    peer.reconnect();
  });
}

function setupConnection(conn) {
  conn.on('open', () => {
    remoteConnected = true;
    remoteToggleBtn.textContent = '✕ Отключить пульт';
    remoteStatus.innerHTML = `
      <div class="remote-code-display">
        <div class="remote-code-label">Код для подключения:</div>
        <div class="remote-code-value">${tvPeerId}</div>
        <div class="remote-link-wrap">
          <a href="${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}remote.html?code=${tvPeerId}" target="_blank" class="remote-link">
            ${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}remote.html?code=${tvPeerId}
          </a>
          <button type="button" class="remote-copy-btn" id="copyRemoteLink">📋</button>
        </div>
        <div class="remote-connected-count">✓ Пульт подключен!</div>
      </div>
    `;
    remoteStatus.classList.add('active');
    remoteStatus.classList.remove('error');

    document.getElementById('copyRemoteLink').addEventListener('click', () => {
      const url = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}remote.html?code=${tvPeerId}`;
      navigator.clipboard.writeText(url).then(() => {
        const btn = document.getElementById('copyRemoteLink');
        btn.textContent = '✓';
        setTimeout(() => btn.textContent = '📋', 1500);
      });
    });

    broadcastState();
  });

  conn.on('data', (data) => {
    handleRemoteCommand(data);
  });

  conn.on('close', () => {
    remoteConnected = false;
    remoteConnection = null;
    remoteStatus.innerHTML = `
      <div class="remote-code-display">
        <div class="remote-code-label">Код для подключения:</div>
        <div class="remote-code-value">${tvPeerId}</div>
        <div class="remote-hint">Пульт отключен. Ожидание переподключения...</div>
      </div>
    `;
  });

  conn.on('error', (err) => {
    console.error('Connection error:', err);
  });
}

function connectRemote() {
  remoteToggleBtn.disabled = true;
  remoteToggleBtn.textContent = 'Подключение...';
  remoteStatus.classList.remove('hidden');
  remoteStatus.textContent = 'Инициализация...';
  remoteStatus.className = 'remote-status';

  const savedId = localStorage.getItem(LS_TV_PEER_ID);
  const newId = savedId || generateTvPeerId();

  createPeer(newId);

  remoteToggleBtn.disabled = false;
  remoteToggleBtn.textContent = '✕ Отключить пульт';
  remoteStatus.innerHTML = `
    <div class="remote-code-display">
      <div class="remote-code-label">Код для подключения:</div>
      <div class="remote-code-value">${newId}</div>
      <div class="remote-link-wrap">
        <a href="${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}remote.html?code=${newId}" target="_blank" class="remote-link">
          ${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}remote.html?code=${newId}
        </a>
        <button type="button" class="remote-copy-btn" id="copyRemoteLink">📋</button>
      </div>
      <div class="remote-hint">Откройте ссылку на телефоне или введите код вручную</div>
    </div>
  `;
  remoteStatus.classList.add('active');

  setTimeout(() => {
    const copyBtn = document.getElementById('copyRemoteLink');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const url = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}remote.html?code=${newId}`;
        navigator.clipboard.writeText(url).then(() => {
          copyBtn.textContent = '✓';
          setTimeout(() => copyBtn.textContent = '📋', 1500);
        });
      });
    }
  }, 100);
}

function disconnectRemote() {
  if (remoteConnection) {
    try { remoteConnection.close(); } catch (e) {}
    remoteConnection = null;
  }
  if (peer) {
    try { peer.destroy(); } catch (e) {}
    peer = null;
  }
  remoteConnected = false;
  localStorage.removeItem(LS_TV_PEER_ID);
  remoteToggleBtn.textContent = '📱 Подключить пульт';
  remoteStatus.classList.add('hidden');
}

function initRemoteControl() {
  remoteToggleBtn.addEventListener('click', () => {
    if (peer && peer.open && remoteConnected) {
      disconnectRemote();
      return;
    }
    connectRemote();
  });

  const savedPeerId = localStorage.getItem(LS_TV_PEER_ID);
  if (savedPeerId) {
    tvPeerId = savedPeerId;
    remoteToggleBtn.textContent = '✕ Отключить пульт';
    remoteStatus.classList.remove('hidden');
    remoteStatus.innerHTML = `
      <div class="remote-code-display">
        <div class="remote-code-label">Код для подключения:</div>
        <div class="remote-code-value">${savedPeerId}</div>
        <div class="remote-hint">Ожидание подключения пульта...</div>
      </div>
    `;
    remoteStatus.classList.add('active');
    createPeer(savedPeerId);
  }
}

function handleRemoteCommand(cmd) {
  if (!cmd || !cmd.action) return;

  switch (cmd.action) {
    case 'play_pause':
      togglePlay();
      break;
    case 'volume_set':
      if (typeof cmd.value === 'number') {
        video.volume = Math.max(0, Math.min(1, cmd.value));
        video.muted = video.volume === 0;
      }
      break;
    case 'volume_up':
      video.volume = Math.min(1, video.volume + 0.05);
      video.muted = false;
      break;
    case 'volume_down':
      video.volume = Math.max(0, video.volume - 0.05);
      break;
    case 'mute':
      video.muted = !video.muted;
      break;
    case 'channel_next':
      if (channels.length === 0) return;
      playChannel(currentIndex >= channels.length - 1 ? 0 : currentIndex + 1);
      break;
    case 'channel_prev':
      if (channels.length === 0) return;
      playChannel(currentIndex <= 0 ? channels.length - 1 : currentIndex - 1);
      break;
    case 'channel_by_url':
      if (cmd.url) {
        const idx = channels.findIndex(c => c.url === cmd.url);
        if (idx !== -1) playChannel(idx);
      }
      break;
    case 'fullscreen':
      toggleFullscreen();
      break;
    case 'pip':
      togglePiP();
      break;
    case 'search':
      searchInput.value = cmd.query || '';
      renderChannelList(cmd.query || '');
      break;
    case 'get_state':
      broadcastState();
      break;
    case 'toggle_favorite':
      if (currentChannel) toggleFavorite(currentChannel);
      break;
  }
}

function broadcastState() {
  if (!remoteConnection || !remoteConnection.open) return;

  const state = {
    action: 'state_update',
    playing: !video.paused,
    volume: video.volume,
    muted: video.muted,
    currentChannel: currentChannel ? {
      name: currentChannel.name,
      url: currentChannel.url,
      index: currentIndex
    } : null,
    channelCount: channels.length,
    channels: channels.map((c, i) => ({
      name: c.name,
      url: c.url,
      index: i,
      isFavorite: isFavorite(c.url)
    })),
    favorites: favorites.map(f => ({ name: f.name, url: f.url }))
  };

  try {
    remoteConnection.send(state);
  } catch (e) {
    console.warn('Failed to send state:', e);
  }
}

favorites = loadFavorites();
initPlayerUI();
initRemoteControl();
renderFavorites();
checkMainPlaylist();

(function restoreSavedPlaylist() {
  try {
    const raw = localStorage.getItem(LS_PLAYLIST);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || !data.text) return;
    const parsed = parseM3U(data.text);
    if (parsed.length > 0) {
      channels = parsed;
      showPlayer();
    }
  } catch (e) {
    console.warn('Не удалось восстановить сохранённый плейлист:', e);
  }
})();