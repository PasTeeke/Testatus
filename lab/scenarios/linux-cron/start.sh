#!/bin/bash
service cron start 2>/dev/null || cron 2>/dev/null || true
