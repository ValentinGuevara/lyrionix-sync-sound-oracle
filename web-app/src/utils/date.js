let serverOffset = 0;

// export const syncServerTime = (ws) => {
//   const start = performance.now();
//   ws.send(JSON.stringify({ type: "ping" }));

//   return new Promise((resolve) => {
//     ws.on("message", (event) => {
//       const data = JSON.parse(event.data);
//       if (data.type === "pong") {
//         const end = performance.now();
//         const latency = (end - start) / 2;
//         const serverTime = data.serverTime + latency;
//         serverOffset = serverTime - Date.now();
//         resolve(serverOffset);
//       }
//     }, { once: true });
//   });
// }

export const syncServerTime = (ws, intervalMs = 5000) => {
  setInterval(() => {
    const t0 = Date.now();
    ws.send(JSON.stringify({ type: 'ping', t0 }));

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'pong' && typeof data.serverTime === 'number') {
        const t1 = Date.now();
        const rtt = t1 - t0;
        serverOffset = data.serverTime - (t0 + rtt / 2);
        console.log('Updated server offset:', serverOffset, 'ms');
      }
    };
  }, intervalMs);
}

export const getServerOffset = () => {
  return serverOffset;
}

export const getServerTime = () => {
  return Date.now() + serverOffset;
}

export const timestampToParts = (timestamp) => {
  const date = new Date(timestamp);

  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hours: date.getHours(),
    minutes: date.getMinutes(),
    seconds: date.getSeconds(),
  };
}