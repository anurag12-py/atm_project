# NexBank ATM — Full Stack Project

A complete ATM simulation with:
- **Frontend**: HTML + CSS + JavaScript (browser UI)
- **Backend**: Node.js HTTP server (REST API bridge)
- **Engine**: C++ core (all ATM business logic)

## Architecture

```
Browser (HTML/CSS/JS)
        ↕  HTTP /api/*
Node.js Server (server.js)
        ↕  stdin/stdout JSON
C++ ATM Engine (atm_engine)
```

## Project Structure

```
atm_project/
├── package.json
├── backend/
│   └── server.js          ← Node.js HTTP + C++ bridge
├── cpp_engine/
│   └── atm_engine.cpp     ← C++ ATM core logic
└── frontend/
    ├── index.html          ← ATM UI
    ├── css/
    │   └── style.css       ← Dark terminal styles
    └── js/
        ├── api.js          ← API client + fallback demo
        ├── ui.js           ← UI helpers, keypad, loader
        └── app.js          ← Screen state machine
```

## Setup & Run

### 1. Compile the C++ engine

**Linux / macOS:**
```bash
cd cpp_engine
g++ -o atm_engine atm_engine.cpp -std=c++14
```

**Windows (MinGW):**
```bash
cd cpp_engine
g++ -o atm_engine.exe atm_engine.cpp -std=c++14
```
> Update the `CPP_ENGINE` path in `backend/server.js` to `atm_engine.exe` on Windows.

### 2. Start the Node.js server

```bash
node backend/server.js
```

### 3. Open the ATM

Visit: **http://localhost:3000**

---

## Demo Accounts

| Card | PIN  | Name          | Balance     |
|------|------|---------------|-------------|
| 1234 | 0000 | Alex Johnson  | Rs. 5420.00 |
| 5678 | 1111 | Sam Rivera    | Rs. 2150.75 |
| 9012 | 2222 | Morgan Lee    | Rs. 9800.00 |

---

## Features

- Login with card number + PIN (3 attempt lockout)
- Check Balance (current + savings)
- Withdraw Cash (multiples of Rs.100, Rs.50,000 limit)
- Deposit Cash (up to Rs.2,00,000)
- Fund Transfer between accounts (Rs.1,00,000 limit)
- Mini Statement (last 8 transactions)
- Change PIN
- Session timeout (60 seconds)
- **Offline fallback**: Works in demo mode if server is unreachable

---

## How Technologies Work Together

| Layer      | Technology | Role |
|------------|------------|------|
| View       | HTML       | ATM screen & button structure |
| Style      | CSS        | Dark theme, colored keys, animations |
| Logic      | JavaScript | Screen state machine, API calls |
| API        | Node.js    | HTTP server, routes requests to C++ |
| Core       | C++        | PIN validation, balance, transactions |
