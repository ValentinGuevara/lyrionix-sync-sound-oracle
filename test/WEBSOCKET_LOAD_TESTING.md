# WebSocket Load Testing for HPA Scaling

This directory contains scripts to test the WebSocket server's autoscaling capabilities using custom metrics.

## Prerequisites

1. **Port Forwarding**: Make sure the WebSocket server is accessible locally:
   ```bash
   kubectl port-forward svc/websocket-server 8080:80
   ```

2. **Dependencies**: Install required tools:
   ```bash
   ./install-dependencies.sh
   ```

## Quick Start

### Basic Load Test
Create 25 WebSocket connections for 5 minutes:
```bash
./test-websocket-load.sh
```

### Custom Load Test
Create 50 connections for 10 minutes with metrics monitoring:
```bash
./test-websocket-load.sh -c 50 -d 600 -m
```

### High Load Test (Trigger Scaling)
Create 100 connections to trigger HPA scaling:
```bash
./test-websocket-load.sh -c 100 -d 300 -i 0.5 -m
```

## Script Options

| Option | Description | Default |
|--------|-------------|---------|
| `-c, --connections NUM` | Number of WebSocket connections | 25 |
| `-d, --duration SECONDS` | Test duration in seconds | 300 |
| `-i, --interval SECONDS` | Message sending interval | 1.0 |
| `-u, --url URL` | WebSocket URL | ws://localhost:8080 |
| `-m, --metrics` | Show metrics during test | false |
| `-h, --help` | Show help message | - |

## HPA Scaling Thresholds

The HPA is configured to scale based on these metrics:

- **WebSocket Connections**: > 20 per pod
- **Message Throughput**: > 50 messages/sec per pod  
- **Client Drift**: > 100ms average per pod
- **CPU Usage**: > 70%
- **Memory Usage**: > 80%

## Monitoring During Test

### Real-time Metrics
```bash
# Watch HPA status
watch kubectl get hpa websocket-server-hpa

# Watch pod scaling
watch kubectl get pods -l app=websocket-server

# Check metrics directly
curl http://localhost:8080/metrics | grep ws_
```

### Prometheus Queries
```bash
# Active connections
curl "http://localhost:9090/api/v1/query?query=ws_active_connections_total"

# Message rate
curl "http://localhost:9090/api/v1/query?query=rate(ws_messages_sent_total[5m])"
```

## Expected Behavior

1. **Low Load** (1-20 connections): 1 pod
2. **Medium Load** (21-40 connections): 2 pods  
3. **High Load** (41-60 connections): 3 pods
4. **Very High Load** (61+ connections): 4 pods (max)

## Troubleshooting

### Connection Issues
- Ensure port-forward is running: `kubectl port-forward svc/websocket-server 8080:80`
- Check WebSocket server logs: `kubectl logs -l app=websocket-server`

### Metrics Issues
- Verify Prometheus is scraping: `kubectl get servicemonitor websocket-server`
- Check custom metrics API: `kubectl get --raw /apis/custom.metrics.k8s.io/v1beta1`

### HPA Issues
- Check HPA status: `kubectl describe hpa websocket-server-hpa`
- Verify metrics server: `kubectl get pods -n kube-system | grep metrics-server`
- Check Prometheus adapter: `kubectl get pods -n monitoring | grep prometheus-adapter`

## Example Test Scenarios

### Scenario 1: Gradual Load Increase
```bash
# Start with 10 connections
./test-websocket-load.sh -c 10 -d 60 -m

# Increase to 30 connections  
./test-websocket-load.sh -c 30 -d 60 -m

# High load with 50 connections
./test-websocket-load.sh -c 50 -d 60 -m
```

### Scenario 2: Burst Load Test
```bash
# Sudden high load
./test-websocket-load.sh -c 100 -d 120 -i 0.1 -m
```

### Scenario 3: Sustained Load Test
```bash
# Long-running test
./test-websocket-load.sh -c 40 -d 1800 -m
```

## Cleanup

The script automatically cleans up connections when finished. To manually clean up:

```bash
# Kill all WebSocket connections
pkill -f wscat
rm -f /tmp/ws_*
```
