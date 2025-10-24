import Sarus from '@anephenix/sarus';

const URL_WS = 'ws://localhost:9001';

let wsInstance = null;

export function getWebSocket(noteOpened, parseMessage, noteClosed, throwError) {
  if (wsInstance) return wsInstance;

  wsInstance = new Sarus({
    url: URL_WS,
    reconnect: {
      auto: true,
      maxRetries: Infinity,
      delay: { min: 1000, max: 10000, multiplier: 1.5 },
    },
    heartbeat: { interval: 15000 },
    eventListeners: {
        open: [noteOpened],
        message: [parseMessage],
        close: [noteClosed],
        error: [throwError],
    },
  });

  // wsInstance.on("open", () => console.log("[WS] connected"));
  // wsInstance.on("close", () => console.warn("[WS] closed"));
  // wsInstance.on("message", (msg) => console.log("[WS] message", msg));

  return wsInstance;
}

export const sendMessage = (message) => {
    if (wsInstance) {
        wsInstance.send(JSON.stringify(message));
    }
};

