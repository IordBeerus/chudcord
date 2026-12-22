#!/bin/bash
# Supervisor for the discord-server mini service (port 3033).
# Restarts it automatically if the process ever exits/crashes, so the web
# client never strands users on an "Internal Server Error" page.
cd "$(dirname "$0")"
while true; do
    bun run dev >> /home/z/my-project/discord-server.log 2>&1
    code=$?
    echo "[supervisor] discord-server exited (code=$code) at $(date), restarting in 1s..." >> /home/z/my-project/discord-server.log
    sleep 1
done
