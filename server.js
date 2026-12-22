const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

// Отдаём статику из папки public
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

// Хранилище комнат в памяти: Map<code, { tvSocketId, remoteSocketIds: Set }>
const rooms = new Map();

// Обратный индекс: Map<socketId, { role: 'tv'|'remote', code }>
const socketIndex = new Map();

function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

io.on('connection', (socket) => {
  console.log('[+] connected:', socket.id);

  // ── ТВ создаёт комнату ──
  socket.on('tv_create_room', () => {
    // Удаляем старые комнаты этого сокета на всякий случай
    for (const [code, room] of rooms.entries()) {
      if (room.tvSocketId === socket.id) {
        rooms.delete(code);
      }
    }

    let code = generateCode();
    // Если код уже занят (крайне редко) — перегенерируем
    while (rooms.has(code)) code = generateCode();

    rooms.set(code, { tvSocketId: socket.id, remoteSocketIds: new Set() });
    socketIndex.set(socket.id, { role: 'tv', code });
    socket.join(code);

    socket.emit('room_created', { code });
    console.log(`[TV] room created: ${code}`);
  });

  // ── Пульт подключается по коду ──
  socket.on('remote_join', (code) => {
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      socket.emit('remote_error', { msg: 'Неверный формат кода' });
      return;
    }

    const room = rooms.get(code);
    if (!room) {
      socket.emit('remote_error', { msg: 'Комната не найдена или срок действия истёк' });
      return;
    }

    room.remoteSocketIds.add(socket.id);
    socketIndex.set(socket.id, { role: 'remote', code });
    socket.join(code);

    socket.emit('remote_joined', { msg: 'Подключено к ТВ!' });
    io.to(room.tvSocketId).emit('remote_count', { count: room.remoteSocketIds.size });
    console.log(`[Remote] joined room ${code} (total remotes: ${room.remoteSocketIds.size})`);
  });

  // ── Пульт отправляет команду ──
  socket.on('command', (data) => {
    const info = socketIndex.get(socket.id);
    if (!info || info.role !== 'remote') return;

    const room = rooms.get(info.code);
    if (!room) return;

    io.to(room.tvSocketId).emit('command', data);
  });

  // ── Отключение ──
  socket.on('disconnect', () => {
    const info = socketIndex.get(socket.id);
    if (!info) return;

    if (info.role === 'tv') {
      // ТВ отключился — удаляем всю комнату
      const room = rooms.get(info.code);
      if (room) {
        // Сообщаем всем пультам, что ТВ отключился
        for (const remoteId of room.remoteSocketIds) {
          io.to(remoteId).emit('tv_disconnected');
        }
        rooms.delete(info.code);
        console.log(`[TV] room ${info.code} destroyed`);
      }
    } else {
      // Пульт отключился — убираем из комнаты
      const room = rooms.get(info.code);
      if (room) {
        room.remoteSocketIds.delete(socket.id);
        io.to(room.tvSocketId).emit('remote_count', { count: room.remoteSocketIds.size });
        console.log(`[Remote] left room ${info.code} (remaining: ${room.remoteSocketIds.size})`);
      }
    }
    socketIndex.delete(socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🎬 KizamiaWebTV server running:`);
  console.log(`   TV:     http://localhost:${PORT}/`);
  console.log(`   Remote: http://localhost:${PORT}/remote.html\n`);
});