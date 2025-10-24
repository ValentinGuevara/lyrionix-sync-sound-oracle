import client from "prom-client";

const register = new client.Registry();
client.collectDefaultMetrics({ register });

const activeConnections = new client.Gauge({
  name: "ws_active_connections_total",
  help: "Nombre de connexions WebSocket actives",
});
const messagesSent = new client.Counter({
  name: "ws_messages_sent_total",
  help: "Nombre total de messages envoyés aux clients",
});
const messagesReceived = new client.Counter({
  name: "ws_messages_received_total",
  help: "Nombre total de messages reçus des clients",
});
const driftGauge = new client.Gauge({
  name: "client_drift_avg_ms",
  help: "Drift moyen rapporté par les clients (ms)",
});
const driftStddev = new client.Gauge({
  name: "client_drift_stddev_ms",
  help: "Écart-type du drift (ms)",
});
const pingLatency = new client.Histogram({
  name: "ping_latency_ms",
  help: "Latence moyenne ping/pong en millisecondes",
  buckets: [10, 20, 50, 100, 200, 500],
});
const resyncEvents = new client.Counter({
  name: "resync_events_total",
  help: "Nombre de resynchronisations globales",
});

register.registerMetric(activeConnections);
register.registerMetric(messagesSent);
register.registerMetric(messagesReceived);
register.registerMetric(driftGauge);
register.registerMetric(driftStddev);
register.registerMetric(pingLatency);
register.registerMetric(resyncEvents);

export {
    register,
    activeConnections,
    messagesSent,
    messagesReceived,
    driftGauge,
    driftStddev,
    pingLatency,
    resyncEvents,
}