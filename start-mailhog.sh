#!/bin/bash

# This script starts Mailhog container for local email testing
# Local Email Setup for FactoryCore

echo "========================================="
echo "  Starting Mailhog Local Email Server"
echo "========================================="
echo ""

# Check if Docker is running
if ! docker ps > /dev/null 2>&1; then
    echo "ERROR: Docker is not running!"
    echo "Please start Docker and run this script again."
    echo ""
    exit 1
fi

# Stop existing Mailhog container if running
echo "Checking for existing Mailhog containers..."
EXISTING=$(docker ps -q --filter "ancestor=mailhog/mailhog")
if [ ! -z "$EXISTING" ]; then
    echo "Stopping existing Mailhog container..."
    docker stop $EXISTING > /dev/null
fi

echo ""
echo "Starting fresh Mailhog container..."
CONTAINER=$(docker run -d -p 1025:1025 -p 8025:8025 --name factorycore-mailhog mailhog/mailhog 2>/dev/null)

if [ ! -z "$CONTAINER" ]; then
    sleep 2
    echo ""
    echo "========================================="
    echo "  ✓ Mailhog Started Successfully!"
    echo "========================================="
    echo ""
    echo "Container ID: $CONTAINER"
    echo ""
    echo "Email Services:"
    echo "  • SMTP: localhost:1025 (No authentication)"
    echo "  • Web UI: http://localhost:8025"
    echo ""
    echo "IMPORTANT:"
    echo "1. Open the app and go to Email Settings"
    echo "2. Enable 'Local Mode'"
    echo "3. Enter SMTP Host: localhost"
    echo "4. Enter SMTP Port: 1025"
    echo "5. Click 'Verify' to test"
    echo ""
    echo "To view emails, open: http://localhost:8025"
    echo ""
    echo "Keep this window open while using the app."
    echo "Press Ctrl+C to stop Mailhog"
    echo ""
    docker logs -f $CONTAINER
else
    echo "ERROR: Failed to start Mailhog container!"
    exit 1
fi
