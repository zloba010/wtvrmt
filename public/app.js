function handleRemoteCommand(cmd) {
  if (!cmd || !cmd.action) return;

  // При получении приветствия от пульта, ТВ сразу отправляет свое состояние.
  // Это и есть подтверждение реального сопряжения.
  if (cmd.action === 'hello') {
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
