# Fault Tracker (Full-Stack)
Local development setup for Fault-Tracker System (Node.js + Express + SQLite + frontend)

## Requirements
- Node.js (v16+ recommended)
- npm

## Start backend
cd backend
npm install
node server.js
# or npm run dev (if you have nodemon)

Backend runs on http://localhost:5174 by default

## Start frontend
Open frontend/index.html in browser OR serve it from a static server.
The frontend expects the backend at http://localhost:5174/api when opened locally.

## Default credentials
- admin / admin (admin role)
- Technicians are created from admin panel
