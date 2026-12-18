import { once } from 'node:events';
import process from 'node:process';
import WebSocket from 'ws';

// Eigener Event-Loop, damit der Server schon während des Bursts accept() ausführen kann.
const port = Number(process.argv[2]);
const count = Number(process.argv[3]);
const sockets = Array.from({ length: count }, () => new WebSocket(`ws://127.0.0.1:${port}`));

try {
  await Promise.all(sockets.map((socket) => once(socket, 'open')));
  const confirmation = once(process, 'message');
  process.send(sockets.filter((socket) => socket.readyState === WebSocket.OPEN).length);
  await confirmation;
  await Promise.all(
    sockets.map((socket) => {
      const closed = once(socket, 'close');
      socket.close();
      return closed;
    }),
  );
} finally {
  for (const socket of sockets) socket.terminate();
  process.disconnect();
}
