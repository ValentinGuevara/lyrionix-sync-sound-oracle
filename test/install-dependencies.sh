#!/bin/bash

# Install dependencies for WebSocket load testing

echo "🔧 Installing WebSocket load testing dependencies..."

# Check if npm is available
if ! command -v npm > /dev/null 2>&1; then
    echo "❌ npm is not installed. Please install Node.js first:"
    echo "   brew install node"
    echo "   or visit: https://nodejs.org/"
    exit 1
fi

# Install wscat globally
echo "📦 Installing wscat..."
if npm install -g wscat; then
    echo "✅ wscat installed successfully"
else
    echo "❌ Failed to install wscat"
    exit 1
fi

# Check if wscat is now available
if command -v wscat > /dev/null 2>&1; then
    echo "✅ wscat is ready to use"
    echo ""
    echo "🚀 You can now run the load test script:"
    echo "   ./test-websocket-load.sh --help"
else
    echo "❌ wscat installation failed"
    exit 1
fi
