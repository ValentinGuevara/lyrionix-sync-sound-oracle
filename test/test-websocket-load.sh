#!/bin/bash

# WebSocket Load Testing Script for HPA Scaling
# This script creates multiple WebSocket connections to trigger HPA scaling

# Configuration
WEBSOCKET_URL="wss://live.lyrionix.eu"
METRICS_URL="http://localhost:8080/metrics"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default values
DEFAULT_CONNECTIONS=25
DEFAULT_DURATION=300
DEFAULT_MESSAGE_INTERVAL=1

# Function to show usage
show_usage() {
    echo "WebSocket Load Testing Script for HPA Scaling"
    echo ""
    echo "Usage: $0 [OPTIONS]"
    echo ""
    echo "Options:"
    echo "  -c, --connections NUM     Number of WebSocket connections to create (default: $DEFAULT_CONNECTIONS)"
    echo "  -d, --duration SECONDS    Duration to keep connections alive (default: $DEFAULT_DURATION)"
    echo "  -i, --interval SECONDS    Message sending interval (default: $DEFAULT_MESSAGE_INTERVAL)"
    echo "  -u, --url URL            WebSocket URL (default: $WEBSOCKET_URL)"
    echo "  -m, --metrics            Show metrics during test"
    echo "  -h, --help               Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0 -c 30 -d 600          # Create 30 connections for 10 minutes"
    echo "  $0 -c 50 -i 0.5 -m       # Create 50 connections, send messages every 0.5s, show metrics"
    echo "  $0 --connections 100     # Create 100 connections (will likely trigger scaling)"
}

# Function to log with timestamp
log() {
    echo -e "${BLUE}[$(date '+%H:%M:%S')]${NC} $1"
}

# Function to log success
log_success() {
    echo -e "${GREEN}[$(date '+%H:%M:%S')] ✅${NC} $1"
}

# Function to log error
log_error() {
    echo -e "${RED}[$(date '+%H:%M:%S')] ❌${NC} $1"
}

# Function to log warning
log_warning() {
    echo -e "${YELLOW}[$(date '+%H:%M:%S')] ⚠️${NC} $1"
}

# Function to check if port-forward is running
check_port_forward() {
    if [[ "$METRICS_URL" == *"localhost"* ]]; then
        if ! curl -s "$METRICS_URL" > /dev/null 2>&1; then
            log_error "WebSocket server not accessible on localhost:8080"
            log "Please run: kubectl port-forward svc/websocket-server 8080:80"
            exit 1
        fi
    fi
}

# Function to get current metrics
get_metrics() {
    if curl -s -k "$METRICS_URL" > /dev/null 2>&1; then
        local connections=$(curl -s -k "$METRICS_URL" | grep "ws_active_connections_total" | awk '{print $2}' | head -1)
        local messages_sent=$(curl -s -k "$METRICS_URL" | grep "ws_messages_sent_total" | awk '{print $2}' | head -1)
        local messages_received=$(curl -s -k "$METRICS_URL" | grep "ws_messages_received_total" | awk '{print $2}' | head -1)
        
        echo "📊 Current Metrics:"
        echo "   Active Connections: ${connections:-0}"
        echo "   Messages Sent: ${messages_sent:-0}"
        echo "   Messages Received: ${messages_received:-0}"
    else
        log_warning "Could not fetch metrics"
    fi
}

# Function to get HPA status
get_hpa_status() {
    if command -v kubectl > /dev/null 2>&1; then
        echo "🎯 HPA Status:"
        kubectl get hpa websocket-server-hpa 2>/dev/null || log_warning "Could not get HPA status"
    fi
}

# Function to create WebSocket connection
create_websocket_connection() {
    local connection_id=$1
    local duration=$2
    local message_interval=$3
    
    # Create a temporary script for this connection using wscat
    local script_file="/tmp/ws_connection_${connection_id}.sh"
    
    cat > "$script_file" << EOF
#!/bin/bash

# Connection ${connection_id} - WebSocket load test
echo "Connection ${connection_id} starting..."

# Use wscat to connect and send messages
{
    # Send initial connection message
    echo "{\\"type\\":\\"connect\\",\\"connectionId\\":${connection_id},\\"timestamp\\":\$(date +%s)000}"
    
    # Send periodic messages with timeout
    count=0
    max_messages=\$(( ${duration} / ${message_interval} ))
    
    while [ \$count -lt \$max_messages ]; do
        echo "{\\"type\\":\\"ping\\",\\"sentAt\\":\$(date +%s)000,\\"timestamp\\":\$(date +%s)000,\\"connectionId\\":${connection_id}}"
        sleep ${message_interval}
        count=\$((count + 1))
    done
    
    # Send final disconnect message
    echo "{\\"type\\":\\"disconnect\\",\\"connectionId\\":${connection_id},\\"timestamp\\":\$(date +%s)000}"
    
} | wscat -c '$WEBSOCKET_URL' -w ${message_interval} &

wscat_pid=\$!
echo "\$wscat_pid" > "/tmp/ws_pid_${connection_id}"

# Wait for duration, then force cleanup
sleep ${duration}

# Force kill wscat process and any child processes
kill -TERM \$wscat_pid 2>/dev/null
sleep 2
kill -KILL \$wscat_pid 2>/dev/null

# Clean up any remaining wscat processes for this connection
pkill -f "wscat.*live.lyrionix.eu.*${connection_id}" 2>/dev/null

echo "Connection ${connection_id} closed after ${duration}s"
rm -f "/tmp/ws_pid_${connection_id}"
EOF

    chmod +x "$script_file"
    
    # Run the connection in background
    "$script_file" &
    local pid=$!
    echo "$pid" > "/tmp/ws_main_pid_${connection_id}"
    
    # Clean up script file after a delay
    (sleep 10 && rm -f "$script_file") &
}

# Function to cleanup connections
cleanup_connections() {
    log "Cleaning up connections..."
    
    # Kill all wscat processes related to our test
    pkill -f "wscat.*live.lyrionix.eu" 2>/dev/null
    sleep 2
    pkill -9 -f "wscat.*live.lyrionix.eu" 2>/dev/null
    
    # Clean up PID files
    for pid_file in /tmp/ws_*_pid_*; do
        if [ -f "$pid_file" ]; then
            local pid=$(cat "$pid_file")
            if kill -0 "$pid" 2>/dev/null; then
                kill -TERM "$pid" 2>/dev/null
                sleep 1
                kill -KILL "$pid" 2>/dev/null
            fi
            rm -f "$pid_file"
        fi
    done
    
    # Clean up script files
    rm -f /tmp/ws_connection_*.sh
    
    # Final check for any remaining wscat processes
    local remaining=$(ps aux | grep "wscat.*live.lyrionix.eu" | grep -v grep | wc -l)
    if [ "$remaining" -gt 0 ]; then
        log_warning "Found $remaining remaining wscat processes, force killing..."
        pkill -9 -f "wscat.*live.lyrionix.eu" 2>/dev/null
    fi
}

# Function to monitor connections
monitor_connections() {
    local total_connections=$1
    local duration=$2
    local show_metrics=$3
    
    log "Monitoring $total_connections connections for ${duration}s..."
    
    local start_time=$(date +%s)
    local end_time=$((start_time + duration))
    
    while [ $(date +%s) -lt $end_time ]; do
        local current_time=$(date +%s)
        local elapsed=$((current_time - start_time))
        local remaining=$((end_time - current_time))
        
        local active_pids=0
        for pid_file in /tmp/ws_main_pid_*; do
            if [ -f "$pid_file" ]; then
                local pid=$(cat "$pid_file")
                if kill -0 "$pid" 2>/dev/null; then
                    ((active_pids++))
                fi
            fi
        done
        
        echo -ne "\r${BLUE}[$(date '+%H:%M:%S')]${NC} Active: $active_pids/$total_connections | Elapsed: ${elapsed}s | Remaining: ${remaining}s"
        
        if [ "$show_metrics" = "true" ] && [ $((elapsed % 10)) -eq 0 ]; then
            echo ""
            get_metrics
            get_hpa_status
            echo ""
        fi
        
        sleep 1
    done
    
    echo ""
    log "Monitoring completed"
}

# Parse command line arguments
CONNECTIONS=$DEFAULT_CONNECTIONS
DURATION=$DEFAULT_DURATION
MESSAGE_INTERVAL=$DEFAULT_MESSAGE_INTERVAL
SHOW_METRICS=false

while [[ $# -gt 0 ]]; do
    case $1 in
        -c|--connections)
            CONNECTIONS="$2"
            shift 2
            ;;
        -d|--duration)
            DURATION="$2"
            shift 2
            ;;
        -i|--interval)
            MESSAGE_INTERVAL="$2"
            shift 2
            ;;
        -u|--url)
            WEBSOCKET_URL="$2"
            shift 2
            ;;
        -m|--metrics)
            SHOW_METRICS=true
            shift
            ;;
        -h|--help)
            show_usage
            exit 0
            ;;
        *)
            log_error "Unknown option: $1"
            show_usage
            exit 1
            ;;
    esac
done

# Validate inputs
if ! [[ "$CONNECTIONS" =~ ^[0-9]+$ ]] || [ "$CONNECTIONS" -lt 1 ]; then
    log_error "Connections must be a positive integer"
    exit 1
fi

if ! [[ "$DURATION" =~ ^[0-9]+$ ]] || [ "$DURATION" -lt 1 ]; then
    log_error "Duration must be a positive integer"
    exit 1
fi

if ! [[ "$MESSAGE_INTERVAL" =~ ^[0-9]*\.?[0-9]+$ ]] || (( $(echo "$MESSAGE_INTERVAL <= 0" | bc -l) )); then
    log_error "Message interval must be a positive number"
    exit 1
fi

# Check if wscat is available
if ! command -v wscat > /dev/null 2>&1; then
    log_error "wscat is not installed"
    log "Please install wscat:"
    log "  npm install -g wscat"
    log "  or"
    log "  brew install wscat"
    exit 1
fi

# Check if bc is available for float comparison
if ! command -v bc > /dev/null 2>&1; then
    log_warning "bc command not found, using basic validation"
fi

# Check port-forward (skip for now since we're using production WebSocket)
# if [[ "$METRICS_URL" == *"localhost"* ]]; then
#     check_port_forward
# fi

# Setup cleanup on exit
trap cleanup_connections EXIT INT TERM

# Function to handle script interruption
handle_interrupt() {
    log_warning "Script interrupted, cleaning up..."
    cleanup_connections
    exit 1
}

# Setup interrupt handler
trap handle_interrupt INT TERM

# Show configuration
log "Starting WebSocket Load Test"
log "Connections: $CONNECTIONS"
log "Duration: ${DURATION}s"
log "Message Interval: ${MESSAGE_INTERVAL}s"
log "WebSocket URL: $WEBSOCKET_URL"
log "Show Metrics: $SHOW_METRICS"
echo ""

# Get initial metrics
log "Initial Metrics:"
get_metrics
get_hpa_status
echo ""

# Create connections
log "Creating $CONNECTIONS WebSocket connections..."
for i in $(seq 1 $CONNECTIONS); do
    create_websocket_connection $i $DURATION $MESSAGE_INTERVAL
    if [ $((i % 10)) -eq 0 ]; then
        echo -ne "\rCreated $i/$CONNECTIONS connections..."
    fi
done
echo ""

log_success "All connections created"

# Monitor connections
monitor_connections $CONNECTIONS $DURATION $SHOW_METRICS

# Final metrics
log "Final Metrics:"
get_metrics
get_hpa_status

log_success "Load test completed!"

# Final verification
remaining_connections=$(ps aux | grep "wscat.*live.lyrionix.eu" | grep -v grep | wc -l)
if [ "$remaining_connections" -eq 0 ]; then
    log_success "All WebSocket connections properly closed"
else
    log_warning "Warning: $remaining_connections connections still active"
    log "Force killing remaining connections..."
    pkill -9 -f "wscat.*live.lyrionix.eu" 2>/dev/null
fi
