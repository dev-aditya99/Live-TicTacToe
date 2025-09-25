# Live Tic Tac Toe

A **real-time multiplayer Tic Tac Toe game** that allows two players to play together online, while also **tracking each player’s mouse or touch movements** in real time and displaying them to the other player. Built with modern web technologies and optimized for both desktop and mobile.

---

## Table of Contents

* [Features](#features)
* [Tech Stack](#tech-stack)
* [Installation](#installation)
* [Usage](#usage)
* [How It Works](#how-it-works)
* [Screenshots](#screenshots)

---

## Features

* Real-time multiplayer Tic Tac Toe.
* Track each player’s mouse or touch movements and display them to the opponent in real-time.
* Works on both desktop and mobile devices.
* Visual indicators for current player moves.
* Simple, clean, and interactive UI.

---

## Tech Stack

* **Frontend:** React, Vite, TailwindCSS (or your preferred UI framework)
* **Backend/Realtime:** Firebase Realtime Database or Firestore with real-time updates
* **Authentication:** Firebase Authentication
* **Hosting:** Vercel

---

## Installation

1. Clone the repository:

```bash
git clone https://github.com/yourusername/live-tic-tac-toe.git
cd realtime-tic-tac-toe
```

2. Install dependencies:

```bash
npm install
# or
yarn install
```

3. Set up environment variables:

Create a `.env` file in the root:

4. Start the development server:

```bash
npm run dev
# or
yarn dev
```

5. Open the app in your browser at [http://localhost:5173](http://localhost:5173)

---

## Usage

* Open the app in two browser windows (or devices).
* One player creates a game room, the other joins using the room ID.
* Play Tic Tac Toe in real-time.
* Move your mouse or touch the screen to see your pointer move for the other player.
* Watch your opponent’s pointer movements in real-time.

---

## How It Works

1. **Game State:**

   * The board state is stored in Firebase Realtime Database or Firestore.
   * Each move updates the board in real-time for both players.

2. **Cursor Tracking:**

   * Player mouse or touch positions are tracked using `mousemove` or `touchmove` events.
   * Positions are sent to the backend in real-time and broadcast to the opponent.

3. **Real-Time Updates:**

   * Both board state and cursor positions are synced using Firebase listeners (`onValue` or `onSnapshot`).

---

## Screenshots

![Gameplay](src/assets/image.png)

---

I can also create a **version with extra focus on cursor trails, animations, and real-time latency optimizations** if you want it to look very polished for production.

Developed with 💛 by **Aditya Shrma**