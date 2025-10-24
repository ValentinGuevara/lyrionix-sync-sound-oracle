import uWS, { type TemplatedApp, type WebSocket } from 'uWebSockets.js'
import { highResNowDate, highResNowMs, scheduleAt } from './utils/highres-time.js';
import { log } from './utils/logger.js';
import { register,  
    activeConnections,
    messagesSent,
    messagesReceived,
    driftGauge,
    driftStddev,
    pingLatency,
    resyncEvents } from './utils/metrics.js';
import { redisManager } from './utils/redis.js';

interface UserData {
  id: string
}

const PORT = 9001
const clients = new Set<WebSocket<UserData>>()
const SERVER_ID = process.env.SERVER_ID || `server-${crypto.randomUUID().slice(0, 8)}`

const app: TemplatedApp = uWS.App()

let scheduledStart: number = 1767225600;
let positionInterval: NodeJS.Timeout;
let driftValues = [];
let redisConnected: boolean = false;

const broadcastAllClients = async (data: any) => {
  const message = JSON.stringify(data);
  
  // Local broadcast to connected clients
  app.publish('sync', message);
  messagesSent.inc();
  
  // Redis broadcast to other server instances
  if (redisConnected) {
    const redisMessage = JSON.stringify({
      ...data,
      serverId: SERVER_ID,
      timestamp: Date.now()
    });
    await redisManager.publish('websocket:sync', redisMessage);
  }
  
  console.log('📡 Broadcast:', message);
}

const playPosition = () => {
  if (positionInterval) clearInterval(positionInterval);
  positionInterval = setInterval(() => {
    const nowSec = Date.now() / 1000;
    const elapsed = nowSec - scheduledStart;
    broadcastAllClients({ type: 'position', elapsed });
  }, 500); // every 0.5s
}

app.ws<UserData>('/*', {
  open: (ws) => {
    ws.getUserData().id = crypto.randomUUID()
    clients.add(ws)
    activeConnections.inc()
    ws.subscribe('sync')
    log(`Client connected (${clients.size} total)`)
  },

  message: (ws, message, isBinary) => {
    const msg = Buffer.from(message).toString()
    log(`Received from ${ws.getUserData().id}: ${msg}`)

    messagesReceived.inc()

    const parsed = JSON.parse(msg);
    if (parsed.type === "request_start_time") {
      ws.send(JSON.stringify({ type: "scheduled", startAt: scheduledStart }));
      return;
    } else if (parsed.type === "ping") {
      ws.send(JSON.stringify({ 
        type: "pong", 
        serverTime: Date.now() 
      }));
      // Calculate latency if sentAt or timestamp is available
      const sentTime = parsed.sentAt || parsed.timestamp;
      if (sentTime && typeof sentTime === 'number') {
        const latency = Date.now() - sentTime;
        if (latency >= 0 && latency < 10000) { // Sanity check: latency should be 0-10 seconds
          pingLatency.observe(latency);
        }
      }
      return;
    } else if (parsed.type === "drift_report") {
        driftValues.push(parsed.drift);
        if (driftValues.length > 100) driftValues.shift(); // garder 100 dernières valeurs

        const avg =
          driftValues.reduce((a, b) => a + b, 0) / driftValues.length;
        const variance =
          driftValues.reduce((a, b) => a + Math.pow(b - avg, 2), 0) /
          driftValues.length;

        driftGauge.set(avg);
        driftStddev.set(Math.sqrt(variance));
        return;
      } else if (parsed.type === "resync") {
        resyncEvents.inc();
        broadcastAllClients({ type: "resync_all", at: Date.now() });
      }

    ws.send(`Server received: ${msg}`)
  },

  close: (ws) => {
    clients.delete(ws)
    activeConnections.dec()
    log(`Client disconnected (${clients.size} left)`)
  },
})

app.post('/schedule', (res, req) => {
  const timeParam = req.getQuery("time");
  if (!timeParam) {
    res.writeStatus("400 Bad Request").end("Missing ?time=<timestamp>");
    return;
  }

  const parsed = Number(timeParam);
  if (isNaN(parsed)) {
    res.writeStatus("400 Bad Request").end("Invalid timestamp");
    return;
  }

  scheduledStart = parsed;

  playPosition();

  broadcastAllClients({ type: "scheduled", startAt: parsed });

  log(`Scheduling music at ${new Date(parsed * 1000).toISOString()}`);

  res.end("Scheduled");
});

app.get("/metrics", async (res, req) => {
  try {
    res.writeHeader("Content-Type", register.contentType);
    res.end(await register.metrics());
  } catch (err) {
    res.writeStatus("500 Internal Server Error").end("Error collecting metrics");
  }
});

app.get("/health", async (res, req) => {
  try {
    res.end("OK");
  } catch (err) {
    res.writeStatus("500 Internal Server Error").end("KO");
  }
});

app.get("/cluster", (res, req) => {
  try {
    if (!redisConnected) {
      res.writeStatus("503 Service Unavailable").end("Redis not connected");
      return;
    }
    
    const clusterInfo = {
      currentServer: {
        id: SERVER_ID,
        port: PORT,
        connectedClients: clients.size,
        redisConnected: redisConnected
      },
      message: "Redis integration active - cluster info available via Redis keys"
    };
    
    res.writeHeader("Content-Type", "application/json");
    res.end(JSON.stringify(clusterInfo, null, 2));
  } catch (err) {
    res.writeStatus("500 Internal Server Error").end("Error getting cluster info");
  }
});

// Initialize Redis connection
const initializeRedis = async () => {
  try {
    await redisManager.connect();
    redisConnected = true;
    
    // Subscribe to Redis messages from other server instances
    await redisManager.subscribe('websocket:sync', (message) => {
      try {
        const data = JSON.parse(message);
        
        // Ignore messages from this server instance
        if (data.serverId === SERVER_ID) {
          return;
        }
        
        log(`📨 Redis: Received message from server ${data.serverId}`);
        
        // Broadcast to local clients
        const { serverId, timestamp, ...messageData } = data;
        app.publish('sync', JSON.stringify(messageData));
        messagesSent.inc();
        
      } catch (error) {
        log(`❌ Redis: Error parsing message - ${error}`);
      }
    });
    
    // Store server instance info in Redis
    await redisManager.set(`server:${SERVER_ID}`, JSON.stringify({
      id: SERVER_ID,
      port: PORT,
      connectedClients: clients.size,
      lastSeen: Date.now()
    }), 60); // TTL: 60 seconds
    
    log(`✅ Redis: Server ${SERVER_ID} registered`);
    
  } catch (error) {
    log(`❌ Redis: Failed to initialize - ${error}`);
    redisConnected = false;
  }
};

app.listen(PORT, async (token) => {
  if (token) {
    log(`✅ WebSocket server listening on port ${PORT}`)
    log(`🆔 Server ID: ${SERVER_ID}`)
    
    // Initialize Redis after server starts
    await initializeRedis();
  } else {
    log(`❌ Failed to listen on port ${PORT}`)
  }
})

// Heartbeat for clients
setInterval(() => {
  const date = new Date();
  log(`Currently ${clients.size} connected client(s)`);
  if(clients.size === 0) return;
  for (const client of clients) {
    log(`Pinging client ${client.getUserData().id}`);
    log(`Server heartbeat: ${date.toISOString()}`);
    client.send(JSON.stringify({ t: highResNowMs(), startTime: scheduledStart }) );
  }
}, 20000);

// Redis heartbeat to keep server instance alive
setInterval(async () => {
  if (redisConnected) {
    await redisManager.set(`server:${SERVER_ID}`, JSON.stringify({
      id: SERVER_ID,
      port: PORT,
      connectedClients: clients.size,
      lastSeen: Date.now()
    }), 60); // TTL: 60 seconds
  }
}, 10000); // Update every 10 seconds
