#!/bin/bash

echo "🧪 Simple WebSocket Test"
echo "========================"
echo ""

# Configuration
WEBSOCKET_URL="wss://live.lyrionix.eu"
METRICS_URL="https://live.lyrionix.eu/metrics"

echo "📡 WebSocket URL: $WEBSOCKET_URL"
echo "📊 Metrics URL: $METRICS_URL"
echo ""

# Function to fetch and display metrics
fetch_metrics() {
    echo "📊 Current Metrics:"
    echo "=================="
    curl -s "$METRICS_URL" | grep -E "(ws_|client_|ping_|resync_)" | grep -v "^#" | while read line; do
        if [[ $line =~ ^([a-zA-Z_]+)\ ([0-9.]+) ]]; then
            echo "  ${BASH_REMATCH[1]}: ${BASH_REMATCH[2]}"
        fi
    done
    echo ""
}

# Function to test WebSocket connection with wscat
test_websocket() {
    echo "🔌 Testing WebSocket connection..."
    
    if ! command -v wscat &> /dev/null; then
        echo "❌ wscat not found. Install with: npm install -g wscat"
        echo "💡 Alternative: Use the browser test file: websocket-metrics-test.html"
        return 1
    fi
    
    echo "✅ wscat found. Testing connection..."
    echo "💡 In the wscat session, try sending these messages:"
    echo "   - Hello from test!"
    echo "   - {\"type\":\"ping\",\"timestamp\":$(date +%s)000}"
    echo "   - {\"type\":\"drift\",\"drift\":10.5,\"timestamp\":$(date +%s)000}"
    echo "   - {\"type\":\"resync\",\"timestamp\":$(date +%s)000}"
    echo ""
    echo "Press Ctrl+C to exit wscat when done"
    echo ""
    
    wscat -c "$WEBSOCKET_URL"
}

# Function to monitor metrics changes
monitor_metrics() {
    echo "📊 Monitoring metrics for changes..."
    echo "Press Ctrl+C to stop monitoring"
    echo ""
    
    local initial_metrics
    initial_metrics=$(curl -s "$METRICS_URL" | grep -E "(ws_|client_|ping_|resync_)" | grep -v "^#")
    
    while true; do
        sleep 5
        local current_metrics
        current_metrics=$(curl -s "$METRICS_URL" | grep -E "(ws_|client_|ping_|resync_)" | grep -v "^#")
        
        if [ "$initial_metrics" != "$current_metrics" ]; then
            echo "🎉 Metrics changed!"
            echo "=================="
            echo "$current_metrics" | while read line; do
                if [[ $line =~ ^([a-zA-Z_]+)\ ([0-9.]+) ]]; then
                    echo "  ${BASH_REMATCH[1]}: ${BASH_REMATCH[2]}"
                fi
            done
            echo ""
            initial_metrics="$current_metrics"
        else
            echo "⏳ No changes detected..."
        fi
    done
}

# Main menu
show_menu() {
    echo "🎯 Choose a test option:"
    echo "1. Show current metrics"
    echo "2. Test WebSocket connection"
    echo "3. Monitor metrics for changes"
    echo "4. Run full test (connect + monitor)"
    echo "5. Exit"
    echo ""
    read -p "Enter your choice (1-5): " choice
    
    case $choice in
        1)
            fetch_metrics
            show_menu
            ;;
        2)
            test_websocket
            show_menu
            ;;
        3)
            monitor_metrics
            ;;
        4)
            echo "🚀 Running full test..."
            echo "1. Fetching initial metrics..."
            fetch_metrics
            echo "2. Starting WebSocket test..."
            echo "   Open another terminal and run: wscat -c $WEBSOCKET_URL"
            echo "   Send some messages, then come back here"
            echo ""
            read -p "Press Enter when ready to monitor metrics..."
            monitor_metrics
            ;;
        5)
            echo "👋 Goodbye!"
            exit 0
            ;;
        *)
            echo "❌ Invalid choice. Please try again."
            show_menu
            ;;
    esac
}

# Check if port-forward is running
if ! curl -s "$METRICS_URL" > /dev/null; then
    echo "❌ Cannot access metrics endpoint"
    echo "💡 Make sure port-forward is running:"
    echo "   kubectl port-forward svc/websocket-server 8080:80"
    echo ""
    exit 1
fi

echo "✅ Metrics endpoint accessible"
echo ""

# Show initial metrics
fetch_metrics

# Show menu
show_menu
