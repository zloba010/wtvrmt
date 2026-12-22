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
const MQTT_BROKER = 'wss://broker.hivemq.com:8884/mqtt';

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
const LS_REMOTE_CODE = 'kizamiaWebTVRemoteCode';

const isTouchDevice = window.matchMedia('(hover: none)').matches || 'ontouchstart' in window;

let channels = [];
let currentIndex = -1;
let currentChannel = null;
let hls = null;
let favorites = [];
let mainPlaylistCache = null;
let playbackToken = 0;

let mqttClient = null;
let remoteCode = '';
let remoteConnected = false;
let topicCmd = '';
let topicState = '';
let isConnecting = false; // Блокировка от двойного подключения

function loadFavorites() {
  try {
    const raw = localStorage.getItem(LS_FAVORITES);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(x => x && typeof x.url === 'string' && x.url);
  } catch (e) { return []; }
}

function saveFavorites() {
  try { localStorage.setItem(LS_FAVORITES, JSON.stringify(favorites)); } catch (e) {}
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
  let inQuotes = false, lastComma = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ',' && !inQuotes) lastComma = i;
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
      current = { name: extractExtInfName(line), url: '', tvgId: (line.match(/tvg-id="([^"]+)"/) || [])[1] || null };
    } else if (/^https?:\/\//i.test(line) && current) {
      current.url = line;
      result.push(current);
      current = null;
    }
  }
  return result.filter(c => c.url);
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
    s.onerror = () => { hlsLoaderPromise = null; reject(new Error('Не удалось загрузить hls.js')); };
    document.head.appendChild(s);
  });
  return hlsLoaderPromise;
}

let uiTimer = null, clickTimer = null, lastShowUi = 0, lastLiveText = null, lastGoLiveVisible = null;

function initPlayerUI() {
  playPauseBtn.innerHTML = SVG_ICONS.play;
  centerPlayBtn.innerHTML = SVG_ICONS.play;
  muteBtn.innerHTML = SVG_ICONS.volumeOn;
  fullscreenBtn.innerHTML = SVG_ICONS.fullscreen;

  if (document.pictureInPictureEnabled && typeof video.requestPictureInPicture === 'function') {
    pipBtn.classList.remove('hidden');
  }

  playPauseBtn.addEventListener('click', togglePlay);
  centerPlayBtn.addEventListener('click', togglePlay);
  muteBtn.addEventListener('click', () => { video.muted = !video.muted; broadcastState(); });
  volumeSlider.addEventListener('input', () => { video.volume = parseFloat(volumeSlider.value); video.muted = video.volume === 0; broadcastState(); });
  fullscreenBtn.addEventListener('click', toggleFullscreen);
  pipBtn.addEventListener('click', togglePiP);
  qualitySelect.addEventListener('change', () => { if (hls) hls.currentLevel = Number(qualitySelect.value); });
  goLiveBtn.addEventListener('click', () => {
    const edge = (video.seekable && video.seekable.length > 0) ? video.seekable.end(video.seekable.length - 1) : (hls ? hls.liveSyncPosition : video.duration);
    if (edge && isFinite(edge)) { video.currentTime = edge; video.play().catch(() => {}); }
  });
  playerFavBtn.addEventListener('click', () => { if (currentChannel) toggleFavorite(currentChannel); });

  video.addEventListener('click', () => {
    if (isTouchDevice) { togglePlay(); return; }
    if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; return; }
    clickTimer = setTimeout(() => { clickTimer = null; togglePlay(); }, 220);
  });

  if (!isTouchDevice) {
    video.addEventListener('dblclick', () => { if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; } toggleFullscreen(); });
  }

  video.addEventListener('play', () => { updatePlayPauseUI(); showUI(); broadcastState(); });
  video.addEventListener('pause', () => { updatePlayPauseUI(); playerContainer.classList.remove('ui-hidden'); clearTimeout(uiTimer); broadcastState(); });
  video.addEventListener('playing', () => { overlay.classList.add('hidden'); updatePlayPauseUI(); showUI(); });
  video.addEventListener('waiting', () => { overlayText.textContent = 'Буферизация...'; overlay.classList.remove('hidden'); updatePlayPauseUI(); });
  video.addEventListener('timeupdate', updateLiveUI);
  video.addEventListener('volumechange', () => { updateVolumeUI(); broadcastState(); });
  video.addEventListener('error', () => { if (hls) return; overlayText.textContent = 'Ошибка воспроизведения.'; overlay.classList.remove('hidden'); updatePlayPauseUI(); });

  playerContainer.addEventListener('mousemove', () => showUI());
  playerContainer.addEventListener('mouseleave', () => { if (!video.paused) playerContainer.classList.add('ui-hidden'); });
  playerContainer.addEventListener('touchstart', () => showUI(true), { passive: true });

  window.addEventListener('keydown', (e) => {
    const tag = (document.activeElement && document.activeElement.tagName || '').toUpperCase();
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.code === 'KeyM') { video.muted = !video.muted; }
    else if (e.code === 'KeyF') { toggleFullscreen(); }
    else if (e.code === 'ArrowUp') { e.preventDefault(); video.volume = Math.min(1, video.volume + 0.05); video.muted = false; }
    else if (e.code === 'ArrowDown') { e.preventDefault(); video.volume = Math.max(0, video.volume - 0.05); }
  });
}

function showUI(force = false) {
  const now = Date.now();
  if (!force && now - lastShowUi < 100) return;
  lastShowUi = now;
  playerContainer.classList.remove('ui-hidden');
  clearTimeout(uiTimer);
  if (video.paused || force) return;
  uiTimer = setTimeout(() => { if (!video.paused) playerContainer.classList.add('ui-hidden'); }, 3000);
}

function togglePlay() { video.paused || video.ended ? video.play().catch(() => {}) : video.pause(); }

function toggleFullscreen() {
  const el = playerContainer;
  if (!document.fullscreenElement) {
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    else if (typeof video.webkitEnterFullscreen === 'function') try { video.webkitEnterFullscreen(); } catch (e) {}
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
  } else {
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
  }
}

async function togglePiP() {
  if (!document.pictureInPictureEnabled) return;
  try {
    if (document.pictureInPictureElement) await document.exitPictureInPicture();
    else await video.requestPictureInPicture();
  } catch (e) { console.warn('PiP error:', e); }
}

function updatePlayPauseUI() {
  const paused = video.paused || video.ended;
  playPauseBtn.innerHTML = paused ? SVG_ICONS.play : SVG_ICONS.pause;
  centerPlayBtn.classList.toggle('hidden', !(paused && overlay.classList.contains('hidden')));
}

function updateVolumeUI() {
  const muted = video.muted || video.volume === 0;
  muteBtn.innerHTML = muted ? SVG_ICONS.volumeOff : SVG_ICONS.volumeOn;
  volumeSlider.value = muted ? 0 : video.volume;
}

function isLiveStream() {
  if (hls && hls.levels && hls.levels.length > 0 && hls.liveSyncPosition != null) return true;
  return !isFinite(video.duration);
}

function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}

function updateLiveUI() {
  const live = isLiveStream();
  liveBadge.classList.toggle('hidden', !live);
  const text = !live ? formatTime(video.currentTime) + ' / ' + formatTime(video.duration) : 'LIVE';
  if (text !== lastLiveText) { timeLabel.textContent = text; lastLiveText = text; }
  
  let showGoLive = false;
  if (live) {
    const edge = (video.seekable && video.seekable.length > 0) ? video.seekable.end(video.seekable.length - 1) : (hls ? hls.liveSyncPosition : video.duration);
    showGoLive = edge > 0 && video.currentTime < edge - 10;
  }
  if (showGoLive !== lastGoLiveVisible) { goLiveBtn.classList.toggle('hidden', !showGoLive); lastGoLiveVisible = showGoLive; }
}

function populateQuality(hlsInstance) {
  qualitySelect.innerHTML = '';
  if (!hlsInstance.levels || hlsInstance.levels.length <= 1) { qualitySelect.classList.add('hidden'); return; }
  qualitySelect.add(new Option('Авто', -1));
  hlsInstance.levels.forEach((lvl, i) => {
    qualitySelect.add(new Option(lvl.height ? lvl.height + 'p' : (Math.round(lvl.bitrate / 1000) + ' кбит/с'), i));
  });
  qualitySelect.value = hlsInstance.currentLevel >= 0 ? String(hlsInstance.currentLevel) : '-1';
  qualitySelect.classList.remove('hidden');
}

function destroyHls() {
  if (hls) { try { hls.destroy(); } catch (e) {} hls = null; }
  video.removeAttribute('src');
  video.load();
}

function renderFavorites() {
  if (favorites.length === 0) { favoritesBlock.classList.add('hidden'); favoritesList.innerHTML = ''; return; }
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
    const delBtn = document.createElement('button');
    delBtn.className = 'fav-del-btn';
    delBtn.textContent = '★';
    delBtn.addEventListener('click', (e) => { e.stopPropagation(); removeFavorite(fav.url); });
    item.appendChild(nameSpan);
    item.appendChild(delBtn);
    item.addEventListener('click', () => playChannelObject(fav));
    fragment.appendChild(item);
  });
  favoritesList.appendChild(fragment);
}

function updatePlayerFavoriteBtn() {
  if (!currentChannel) { playerFavBtn.textContent = '☆'; playerFavBtn.classList.remove('active'); return; }
  const fav = isFavorite(currentChannel.url);
  playerFavBtn.textContent = fav ? '★' : '☆';
  playerFavBtn.classList.toggle('active', fav);
}

function toggleFavorite(ch) {
  if (!ch || !ch.url) return;
  if (isFavorite(ch.url)) removeFavorite(ch.url);
  else {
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
  channelListEl.querySelectorAll('.channel-item').forEach(el => {
    const url = el.dataset.url;
    if (!url) return;
    const fav = isFavorite(url);
    const btn = el.querySelector('.fav-btn');
    if (btn) { btn.textContent = fav ? '★' : '☆'; btn.classList.toggle('active', fav); }
  });
}

function updateActiveChannelClasses() {
  channelListEl.querySelectorAll('.channel-item').forEach(el => el.classList.toggle('active', !!currentChannel && el.dataset.url === currentChannel.url));
  favoritesList.querySelectorAll('.fav-item').forEach(el => el.classList.toggle('active', !!currentChannel && el.dataset.url === currentChannel.url));
}

function renderChannelList(filter = '') {
  const q = filter.trim().toLowerCase();
  const filtered = [];
  for (let i = 0; i < channels.length; i++) {
    if (!q || channels[i].name.toLowerCase().includes(q)) filtered.push({ ch: channels[i], idx: i });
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
    const favBtn = document.createElement('button');
    favBtn.className = 'fav-btn' + (fav ? ' active' : '');
    favBtn.textContent = fav ? '★' : '☆';
    favBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleFavorite(ch); });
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
    video.play().then(() => { if (token === playbackToken) { overlay.classList.add('hidden'); updatePlayPauseUI(); } }).catch(() => {
      if (token === playbackToken) { overlay.classList.add('hidden'); updatePlayPauseUI(); }
    });
  };

  if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = ch.url;
    video.addEventListener('loadedmetadata', () => { if (token === playbackToken) attemptPlay(); }, { once: true });
    video.addEventListener('error', () => { if (token === playbackToken) showError('Поток недоступен.'); }, { once: true });
    return;
  }

  ensureHls().then((HlsLib) => {
    if (token !== playbackToken || !HlsLib || !HlsLib.isSupported()) {
      if (!HlsLib) showError('Ваш браузер не поддерживает HLS.');
      return;
    }
    hls = new HlsLib({ enableWorker: true, lowLatencyMode: false, backBufferLength: 60, capLevelToPlayerSize: true });
    hls.loadSource(ch.url);
    hls.attachMedia(video);
    hls.on(HlsLib.Events.MANIFEST_PARSED, () => { if (token === playbackToken) { populateQuality(hls); attemptPlay(); } });
    hls.on(HlsLib.Events.ERROR, (event, data) => {
      if (token !== playbackToken || !data.fatal) return;
      if (data.type === HlsLib.ErrorTypes.NETWORK_ERROR) showError('Поток недоступен.');
      else if (data.type === HlsLib.ErrorTypes.MEDIA_ERROR) { try { hls.recoverMediaError(); } catch (e) { showError('Ошибка воспроизведения.'); } }
      else showError('Не удалось воспроизвести поток.');
    });
  }).catch(() => { showError('Не удалось загрузить модуль воспроизведения.'); });
}

function playChannel(index) {
  if (index < 0 || index >= channels.length) return;
  currentIndex = index;
  currentChannel = { name: channels[index].name, url: channels[index].url, tvgId: channels[index].tvgId };
  startPlayback(currentChannel);
  updateActiveChannelClasses();
  updatePlayerFavoriteBtn();
  broadcastState();
}

function playChannelObject(ch) {
  if (!ch || !ch.url) return;
  const idx = channels.findIndex(c => c.url === ch.url);
  if (idx !== -1) { currentIndex = idx; currentChannel = { name: ch.name || 'Канал', url: ch.url, tvgId: ch.tvgId || null }; startPlayback(currentChannel); updateActiveChannelClasses(); updatePlayerFavoriteBtn(); broadcastState(); }
}

function showPlayer() {
  loaderScreen.classList.add('hidden');
  playerScreen.classList.remove('hidden');
  renderFavorites();
  updatePlaylistMeta();
  renderChannelList(searchInput.value);
  updatePlayerFavoriteBtn();
  if (channels.length > 0) playChannel(0);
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
  playlistMeta.textContent = channels.length === 0 ? '' : `Каналов: ${channels.length}`;
}

function loadPlaylistText(text, sourceLabel, saveToStorage = true) {
  const parsed = parseM3U(text);
  if (parsed.length === 0) { setStatus('Не удалось найти каналы в плейлисте.', 'error'); return false; }
  channels = parsed;
  currentIndex = -1;
  currentChannel = null;
  if (saveToStorage) {
    try { localStorage.setItem(LS_PLAYLIST, JSON.stringify({ text, source: sourceLabel })); } catch (e) {}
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
    if (count > 0) mainPlaylistCount.textContent = `(${count} каналов)`;
  } catch (e) { console.warn('Не удалось получить основной плейлист:', e); }
}

loadMainPlaylistBtn.addEventListener('click', async () => {
  loadMainPlaylistBtn.disabled = true;
  setStatus('Загружаю основной плейлист...');
  try {
    const text = await fetchMainPlaylist();
    loadPlaylistText(text, 'main', true);
  } catch (e) {
    mainPlaylistCache = null;
    setStatus('Не удалось загрузить основной плейлист.', 'error');
  } finally { loadMainPlaylistBtn.disabled = false; }
});

playlistFileInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  setStatus('Читаю файл...');
  try {
    const text = await file.text();
    loadPlaylistText(text, 'file:' + file.name, true);
  } catch (err) { setStatus('Не удалось прочитать файл.', 'error'); }
  playlistFileInput.value = '';
});

loadUrlBtn.addEventListener('click', async () => {
  const url = playlistUrlInput.value.trim();
  if (!url || !/^https?:\/\//i.test(url)) {
    setStatus('Введите корректную ссылку (http:// или https://)', 'error');
    return;
  }
  loadUrlBtn.disabled = true;
  setStatus('Загружаю плейлист по ссылке...');
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    loadPlaylistText(await res.text(), 'url:' + url, true);
  } catch (err) {
    setStatus('Не удалось загрузить по ссылке (возможно, блокировка CORS). Скачайте файл и загрузите вручную.', 'error');
  } finally { loadUrlBtn.disabled = false; }
});

changePlaylistBtn.addEventListener('click', () => {
  if (confirm('Сменить плейлист? Текущий список будет убран. Избранное сохранится.')) {
    localStorage.removeItem(LS_PLAYLIST);
    showLoader();
  }
});

let searchTimer = null;
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => renderChannelList(searchInput.value), 120);
});

prevBtn.addEventListener('click', () => { if (channels.length === 0) return; playChannel(currentIndex <= 0 ? channels.length - 1 : currentIndex - 1); });
nextBtn.addEventListener('click', () => { if (channels.length === 0) return; playChannel(currentIndex < 0 || currentIndex >= channels.length - 1 ? 0 : currentIndex + 1); });

// ═══════════════════════════════════════════════════════════
// ── ПУЛЬТ УПРАВЛЕНИЯ (MQTT) ──
// ═══════════════════════════════════════════════════════════

function generateRemoteCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function getRemoteBaseUrl() {
  const path = window.location.pathname;
  const dir = path.substring(0, path.lastIndexOf('/') + 1);
  return window.location.origin + dir + 'remote.html';
}

function startNewConnection(code) {
  isConnecting = true;
  remoteCode = code;
  topicCmd = 'kizamia/tv/' + code + '/cmd';
  topicState = 'kizamia/tv/' + code + '/state';

  const clientId = 'tv-' + code + '-' + Math.random().toString(16).substring(2, 8);

  console.log('[TV] Connecting to MQTT broker:', MQTT_BROKER);
  console.log('[TV] Client ID:', clientId);
  console.log('[TV] Subscribing to topic:', topicCmd);

  mqttClient = mqtt.connect(MQTT_BROKER, {
    clientId: clientId,
    clean: true,
    keepalive: 60,
    reconnectPeriod: 5000,
    connectTimeout: 15000
  });

  mqttClient.on('connect', () => {
    isConnecting = false;
    console.log('[TV] ✓ Connected to broker');
    mqttClient.subscribe(topicCmd, { qos: 1 }, (err) => {
      if (err) {
        console.error('[TV] Subscribe error:', err);
        return;
      }
      console.log('[TV] ✓ Subscribed to', topicCmd);
      remoteConnected = true;
      updateRemoteUIConnected();
      broadcastState();
    });
  });

  mqttClient.on('message', (topic, message) => {
    if (topic !== topicCmd) return;
    try {
      const data = JSON.parse(message.toString());
      console.log('[TV] Received command:', data.action);
      handleRemoteCommand(data);
    } catch (e) {
      console.warn('[TV] Parse message error:', e);
    }
  });

  mqttClient.on('error', (err) => {
    isConnecting = false;
    console.error('[TV] MQTT error:', err);
    updateRemoteUIError('Ошибка соединения с брокером');
  });

  mqttClient.on('offline', () => {
    console.warn('[TV] MQTT offline');
    remoteConnected = false;
    updateRemoteUIError('Соединение потеряно, переподключение...');
  });

  mqttClient.on('reconnect', () => {
    console.log('[TV] MQTT reconnecting...');
    const el = remoteStatus.querySelector('.remote-connected-count');
    if (el) el.textContent = '🔄 Переподключение...';
  });
}

function connectMqtt(code) {
  if (isConnecting) {
    console.log('[TV] Connection already in progress, ignoring...');
    return;
  }

  if (mqttClient) {
    console.log('[TV] Closing existing connection before new one...');
    mqttClient.end(true, {}, () => {
      mqttClient = null;
      remoteConnected = false;
      setTimeout(() => startNewConnection(code), 300); // Небольшая задержка для гарантированного закрытия сокета
    });
  } else {
    startNewConnection(code);
  }
}

function disconnectMqtt() {
  if (mqttClient) { 
    mqttClient.end(true); 
    mqttClient = null; 
  }
  remoteConnected = false;
  remoteCode = '';
  topicCmd = '';
  topicState = '';
  isConnecting = false;
  localStorage.removeItem(LS_REMOTE_CODE);
  remoteToggleBtn.textContent = '📱 Подключить пульт';
  remoteStatus.classList.add('hidden');
}

function updateRemoteUIConnected() {
  remoteToggleBtn.textContent = '✕ Отключить пульт';
  const remoteUrl = getRemoteBaseUrl() + '?code=' + remoteCode;
  remoteStatus.classList.remove('hidden', 'error');
  remoteStatus.classList.add('active');
  remoteStatus.innerHTML = `
    <div class="remote-code-display">
      <div class="remote-code-label">Код для подключения:</div>
      <div class="remote-code-value">${remoteCode}</div>
      <div class="remote-link-wrap">
        <a href="${remoteUrl}" target="_blank" class="remote-link">${remoteUrl}</a>
        <button type="button" class="remote-copy-btn" id="copyRemoteLink">📋</button>
      </div>
      <div class="remote-connected-count">✓ Ожидание пульта...</div>
    </div>
  `;
  document.getElementById('copyRemoteLink').addEventListener('click', () => {
    navigator.clipboard.writeText(remoteUrl).then(() => {
      const btn = document.getElementById('copyRemoteLink');
      btn.textContent = '✓';
      setTimeout(() => btn.textContent = '📋', 1500);
    });
  });
}

function updateRemoteUIError(msg) {
  remoteStatus.classList.add('error');
  const el = remoteStatus.querySelector('.remote-connected-count');
  if (el) el.textContent = '⚠ ' + msg;
}

function updateRemoteUIRemoteConnected() {
  const el = remoteStatus.querySelector('.remote-connected-count');
  if (el) { el.textContent = '✓ Пульт подключен!'; el.style.color = '#2e7d32'; }
}

function initRemoteControl() {
  remoteToggleBtn.addEventListener('click', () => {
    if (mqttClient && remoteConnected) { disconnectMqtt(); return; }
    const code = generateRemoteCode();
    localStorage.setItem(LS_REMOTE_CODE, code);
    connectMqtt(code);
  });

  const savedCode = localStorage.getItem(LS_REMOTE_CODE);
  if (savedCode) connectMqtt(savedCode);
}

function handleRemoteCommand(cmd) {
  if (!cmd || !cmd.action) return;

  if (cmd.action === 'hello') {
    console.log('[TV] Received hello, sending state');
    updateRemoteUIRemoteConnected();
    broadcastState();
    return;
  }

  switch (cmd.action) {
    case 'play_pause': togglePlay(); break;
    case 'volume_set':
      if (typeof cmd.value === 'number') { video.volume = Math.max(0, Math.min(1, cmd.value)); video.muted = video.volume === 0; }
      break;
    case 'volume_up': video.volume = Math.min(1, video.volume + 0.05); video.muted = false; break;
    case 'volume_down': video.volume = Math.max(0, video.volume - 0.05); break;
    case 'mute': video.muted = !video.muted; break;
    case 'channel_next': if (channels.length === 0) return; playChannel(currentIndex >= channels.length - 1 ? 0 : currentIndex + 1); break;
    case 'channel_prev': if (channels.length === 0) return; playChannel(currentIndex <= 0 ? channels.length - 1 : currentIndex - 1); break;
    case 'channel_by_url':
      if (cmd.url) {
        const idx = channels.findIndex(c => c.url === cmd.url);
        if (idx !== -1) playChannel(idx);
      }
      break;
    case 'fullscreen': toggleFullscreen(); break;
    case 'pip': togglePiP(); break;
    case 'search':
      searchInput.value = cmd.query || '';
      renderChannelList(cmd.query || '');
      break;
    case 'get_state': broadcastState(); break;
    case 'toggle_favorite': if (currentChannel) toggleFavorite(currentChannel); break;
  }
}

function broadcastState() {
  if (!mqttClient || !remoteConnected || !topicState) return;
  const state = {
    action: 'state_update',
    playing: !video.paused,
    volume: video.volume,
    muted: video.muted,
    currentChannel: currentChannel ? { name: currentChannel.name, url: currentChannel.url, index: currentIndex } : null,
    channelCount: channels.length,
    channels: channels.map((c, i) => ({ name: c.name, url: c.url, index: i, isFavorite: isFavorite(c.url) })),
    favorites: favorites.map(f => ({ name: f.name, url: f.url }))
  };
  try { mqttClient.publish(topicState, JSON.stringify(state), { qos: 0 }); } catch (e) { console.warn('Failed to publish state:', e); }
}

// ── Старт ──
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
    if (parsed.length > 0) { channels = parsed; showPlayer(); }
  } catch (e) { console.warn('Не удалось восстановить плейлист:', e); }
})();
