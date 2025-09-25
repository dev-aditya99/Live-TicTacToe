import { useState, useEffect, useCallback, useRef } from "react";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  collection,
  serverTimestamp,
  runTransaction,
} from "firebase/firestore";

// --- Helper Components ---

const PLAYER_COLORS = {
  X: "#4700D8", // Primary
  O: "#9900F0", // Accent
};

const MessageModal = ({ message, onClose }) => {
  if (!message) return null;
  return (
    <div className="fixed inset-0 bg-gradient-to-br from-[#4700D8] to-[#9900F0] bg-opacity-70 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-sm text-center border-4 border-[#9900F0]">
        <p className="text-xl font-semibold mb-6 text-[#4700D8]">{message}</p>
        <button
          onClick={onClose}
          className="bg-gradient-to-r from-[#4700D8] to-[#9900F0] hover:from-[#9900F0] hover:to-[#4700D8] text-white font-bold py-2 px-6 rounded-xl shadow-lg transition"
        >
          OK
        </button>
      </div>
    </div>
  );
};

const RemoteCursor = ({ player, boardRect }) => {
  if (!player.mouse || !boardRect) return null;
  const playerColor = player.symbol === "X" ? PLAYER_COLORS.X : PLAYER_COLORS.O;

  return (
    <div
      className="remote-cursor pointer-events-none absolute"
      style={{
        left: player.mouse.x - 12,
        top: player.mouse.y - 12,
        zIndex: 10,
        transition: "left 0.1s, top 0.1s",
      }}
    >
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        style={{ filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.3))" }}
      >
        <circle cx="12" cy="12" r="10" fill={playerColor} opacity="0.7" />
        <text
          x="12"
          y="16"
          textAnchor="middle"
          fontSize="14"
          fill="#fff"
          fontWeight="bold"
        >
          {player.symbol}
        </text>
      </svg>
    </div>
  );
};

// --- Main App Component ---

export default function App() {
  // --- State Management ---
  const [screen, setScreen] = useState("setup"); // 'setup' or 'game'
  const [userId, setUserId] = useState(null);
  const [gameId, setGameId] = useState(null);
  const [gameIdInput, setGameIdInput] = useState("");
  const [gameState, setGameState] = useState(null);
  const [playerSymbol, setPlayerSymbol] = useState("");
  const [message, setMessage] = useState("");

  const [firebaseInstances, setFirebaseInstances] = useState({});
  const gameUnsubscribeRef = useRef(null);
  const boardRef = useRef(null);

  // --- Firebase Initialization ---
  useEffect(() => {
    try {
      const firebaseConfig = {
        apiKey: import.meta.env.VITE_API_KEY,
        authDomain: import.meta.env.VITE_AUTH_DOMAIN,
        databaseURL: import.meta.env.VITE_DATABASE_URL,
        projectId: import.meta.env.VITE_PROJECT_ID,
        storageBucket: import.meta.env.VITE_STORAGE_BUCKET,
        messagingSenderId: import.meta.env.VITE_MESSAGING_SENDER_ID,
        appId: import.meta.env.VITE_APP_ID,
        measurementId: import.meta.env.VITE_MEASUREMENT_ID,
      };

      const appId = firebaseConfig.projectId || "default-tic-tac-toe";

      if (Object.keys(firebaseConfig).length === 0) {
        setMessage("Firebase configuration is missing.");
        return;
      }

      const app = initializeApp(firebaseConfig);
      const auth = getAuth(app);
      const db = getFirestore(app);
      setFirebaseInstances({ app, auth, db, appId });

      const authSub = onAuthStateChanged(auth, (user) => {
        if (user) {
          setUserId(user.uid);
          console.log("Authenticated with User ID:", user.uid);
        } else {
          setUserId(null);
          console.log("No user is signed in.");
        }
      });

      const authenticate = async () => {
        const token =
          typeof __initial_auth_token !== "undefined"
            ? __initial_auth_token
            : null;
        if (token) {
          await signInWithCustomToken(auth, token);
        } else {
          await signInAnonymously(auth);
        }
      };

      authenticate().catch((err) => {
        console.error("Authentication Error:", err);
        setMessage("Could not authenticate with the game server.");
      });

      return () => authSub(); // Cleanup auth listener
    } catch (error) {
      console.error("Firebase Initialization Error:", error);
      setMessage("Could not connect to the game server. Please refresh.");
    }
  }, []);


  // --- Game State Listener ---
  useEffect(() => {
    if (gameId && firebaseInstances.db) {
      const gameRef = doc(
        firebaseInstances.db,
        `/artifacts/${firebaseInstances.appId}/public/data/tic-tac-toe-games`,
        gameId
      );
      gameUnsubscribeRef.current = onSnapshot(gameRef, (doc) => {
        if (doc.exists()) {
          setGameState(doc.data());
        } else {
          setMessage("The game session has ended.");
          endGameSession();
        }
      });
    }
    return () => {
      if (gameUnsubscribeRef.current) {
        gameUnsubscribeRef.current(); // Cleanup snapshot listener
      }
    };
  }, [gameId, firebaseInstances.db, firebaseInstances.appId]);

  // --- Game Actions ---
  const createGame = async () => {
    if (!userId) {
      setMessage("Authentication not ready. Please wait a moment.");
      return;
    }
    const { db, appId } = firebaseInstances;
    const gameRef = doc(
      collection(db, `/artifacts/${appId}/public/data/tic-tac-toe-games`)
    );

    const newGame = {
      board: Array(9).fill(null),
      players: { [userId]: { symbol: "X", mouse: { x: 0, y: 0 } } },
      playerCount: 1,
      currentPlayer: userId,
      winner: null,
      isDraw: false,
      createdAt: serverTimestamp(),
    };

    try {
      await setDoc(gameRef, newGame);
      setPlayerSymbol("X");
      setGameId(gameRef.id);
      setScreen("game");
    } catch (error) {
      console.error("Error creating game:", error);
      setMessage("Failed to create a new game. Please try again.");
    }
  };

  const joinGame = async () => {
    if (!gameIdInput) {
      setMessage("Please enter a Game ID.");
      return;
    }
    if (!userId) {
      setMessage("Authentication not ready. Please wait a moment.");
      return;
    }
    const { db, appId } = firebaseInstances;
    const gameRef = doc(
      db,
      `/artifacts/${appId}/public/data/tic-tac-toe-games`,
      gameIdInput
    );

    try {
      await runTransaction(db, async (transaction) => {
        const gameDoc = await transaction.get(gameRef);
        if (!gameDoc.exists()) throw new Error("Game not found!");

        const gameData = gameDoc.data();
        if (gameData.playerCount >= 2 && !gameData.players[userId]) {
          throw new Error("This game is already full.");
        }

        if (!gameData.players[userId]) {
          transaction.update(gameRef, {
            [`players.${userId}`]: { symbol: "O", mouse: { x: 0, y: 0 } },
            playerCount: 2,
          });
          setPlayerSymbol("O");
        } else {
          setPlayerSymbol(gameData.players[userId].symbol);
        }
      });
      setGameId(gameIdInput);
      setScreen("game");
    } catch (error) {
      console.error("Error joining game: ", error);
      setMessage(error.message || "Could not join the game.");
    }
  };

  const handleCellClick = async (index) => {
    if (!gameId || !gameState) return;

    const opponentId = Object.keys(gameState.players).find(
      (id) => id !== userId
    );

    if (
      gameState.board[index] ||
      gameState.winner ||
      gameState.currentPlayer !== userId ||
      Object.keys(gameState.players).length < 2
    ) {
      return; // Invalid move
    }

    const newBoard = [...gameState.board];
    newBoard[index] = playerSymbol;
    const { winner, isDraw } = checkWinner(newBoard);

    const gameRef = doc(
      firebaseInstances.db,
      `/artifacts/${firebaseInstances.appId}/public/data/tic-tac-toe-games`,
      gameId
    );
    try {
      await updateDoc(gameRef, {
        board: newBoard,
        currentPlayer: opponentId,
        winner: winner ? userId : null,
        isDraw: isDraw,
      });
    } catch (error) {
      console.error("Error making move:", error);
      setMessage("Could not make your move.");
    }
  };

  const resetGame = async () => {
    if (!gameId || !gameState) return;
    const { db, appId } = firebaseInstances;
    const gameRef = doc(
      db,
      `/artifacts/${appId}/public/data/tic-tac-toe-games`,
      gameId
    );
    try {
      const playerIds = Object.keys(gameState.players);
      const firstPlayer = playerIds.find(
        (id) => gameState.players[id].symbol === "X"
      );
      await updateDoc(gameRef, {
        board: Array(9).fill(null),
        currentPlayer: firstPlayer,
        winner: null,
        isDraw: false,
      });
    } catch (error) {
      console.error("Error resetting game:", error);
      setMessage("Failed to reset the game.");
    }
  };

  const endGameSession = () => {
    if (gameUnsubscribeRef.current) gameUnsubscribeRef.current();
    setGameId(null);
    setGameState(null);
    setPlayerSymbol("");
    setGameIdInput("");
    setScreen("setup");
  };

  // --- Mouse & Touch Tracking ---
  const getPointerPosition = (event, rect) => {
    let x = 0, y = 0;
    if (event.touches && event.touches.length > 0) {
      x = event.touches[0].clientX - rect.left;
      y = event.touches[0].clientY - rect.top;
    } else {
      x = event.clientX - rect.left;
      y = event.clientY - rect.top;
    }
    return { x, y };
  };

  const throttledPointerMove = useCallback(
    throttle((event) => {
      if (!gameId || !userId || !boardRef.current) return;
      const rect = boardRef.current.getBoundingClientRect();
      const { x, y } = getPointerPosition(event, rect);

      const gameRef = doc(
        firebaseInstances.db,
        `/artifacts/${firebaseInstances.appId}/public/data/tic-tac-toe-games`,
        gameId
      );
      updateDoc(gameRef, { [`players.${userId}.mouse`]: { x, y } }).catch(
        (err) => {
          console.warn("Could not update pointer position:", err.message);
        }
      );
    }, 50),
    [gameId, userId, firebaseInstances.db]
  );

  // --- Render Logic ---
  const renderGameStatus = () => {
    if (!gameState) return "Loading game...";
    if (gameState.winner) {
      const winnerSymbol = gameState.players[gameState.winner].symbol;
      return (
        <span>
          <span className={`font-bold`} style={{ color: PLAYER_COLORS[winnerSymbol] }}>
            Player {winnerSymbol}
          </span>{" "}
          wins!
        </span>
      );
    }
    if (gameState.isDraw) return <span className="text-pink-600 font-bold">It's a draw!</span>;
    if (Object.keys(gameState.players).length < 2)
      return <span className="text-gray-500">Waiting for another player to join...</span>;

    const currentSymbol = gameState.players[gameState.currentPlayer].symbol;
    return gameState.currentPlayer === userId ? (
      <span>
        Your turn{" "}
        <span className="font-bold" style={{ color: PLAYER_COLORS[currentSymbol] }}>
          ({currentSymbol})
        </span>
      </span>
    ) : (
      <span>
        Opponent's turn{" "}
        <span className="font-bold" style={{ color: PLAYER_COLORS[currentSymbol] }}>
          ({currentSymbol})
        </span>
      </span>
    );
  };

  const copyGameId = () => {
    navigator.clipboard
      .writeText(gameId)
      .then(() => setMessage("Game ID copied to clipboard!"))
      .catch(() => setMessage("Failed to copy Game ID."));
  };

  return (
    <div className="bg-gradient-to-br from-[#4700D8] to-[#9900F0] min-h-screen flex items-center justify-center">
      <div id="app" className="w-full max-w-4xl mx-auto p-2 sm:p-4 md:p-6">
        <div className="bg-white rounded-3xl shadow-2xl p-4 sm:p-8 md:p-10 border-4 border-[#4700D8]">
          <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold text-center text-[#4700D8] mb-2 tracking-tight drop-shadow flex items-center justify-center gap-3">
            <img src="https://cdn-icons-png.flaticon.com/128/18936/18936008.png" alt="logo404" className="w-[36px] sm:w-[50px] border-r-2 border-[#4700D8] pr-1" /> Live Tic-Tac-Toe
          </h1>
          <p className="text-center text-[#9900F0] mb-4 sm:mb-8 text-base sm:text-lg font-medium">
            Play with a friend and see their moves in real-time.
          </p>

          <MessageModal message={message} onClose={() => setMessage("")} />

          {screen === "setup" ? (
            <div id="setup-screen">
              <div className="text-center bg-[#9900F0] bg-opacity-10 p-2 sm:p-4 rounded-xl mb-2 sm:mb-4 border border-[#9900F0]">
                <p className="text-xs sm:text-sm text-[#9900F0]">Your User ID:</p>
                <p className="font-mono text-xs bg-[#9900F0] bg-opacity-10 text-[#4700D8] rounded p-1 sm:p-2 inline-block break-all border border-[#4700D8]">
                  {userId || "Loading..."}
                </p>
              </div>
              <div className="flex flex-col md:flex-row gap-2 sm:gap-4">
                <button
                  onClick={createGame}
                  disabled={!userId}
                  className="w-full bg-gradient-to-r from-[#4700D8] to-[#9900F0] hover:from-[#9900F0] hover:to-[#4700D8] text-white font-bold py-2 sm:py-3 px-2 sm:px-4 rounded-xl transition duration-300 shadow-lg disabled:bg-[#4700D8]/50"
                >
                  Create New Game
                </button>
                <div className="flex-grow flex items-center gap-2">
                  <input
                    type="text"
                    value={gameIdInput}
                    onChange={(e) => setGameIdInput(e.target.value)}
                    placeholder="Enter Game ID to join"
                    className="w-full p-2 sm:p-3 border-2 border-[#9900F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#4700D8] transition bg-[#9900F0] bg-opacity-10 text-[#4700D8] font-semibold"
                  />
                  <button
                    onClick={joinGame}
                    disabled={!userId || !gameIdInput}
                    className="bg-gradient-to-r from-[#9900F0] to-[#4700D8] hover:from-[#4700D8] hover:to-[#9900F0] text-white font-bold py-2 sm:py-3 px-2 sm:px-4 rounded-xl transition duration-300 shadow-lg disabled:bg-[#9900F0]/50"
                  >
                    Join
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div id="game-screen">
              <div className="text-center bg-[#9900F0] bg-opacity-10 p-2 sm:p-4 rounded-xl mb-2 sm:mb-4 border border-[#9900F0]">
                <p className="text-xs sm:text-sm text-[#9900F0]">Share this Game ID:</p>
                <div className="flex items-center justify-center gap-2">
                  <p className="font-mono text-xs sm:text-sm bg-[#9900F0] bg-opacity-10 text-[#4700D8] rounded p-1 sm:p-2 inline-block break-all border border-[#4700D8]">
                    {gameId}
                  </p>
                  <button
                    onClick={copyGameId}
                    className="p-2 bg-[#9900F0] hover:bg-[#4700D8] rounded-xl shadow"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="18"
                      height="18"
                      fill="currentColor"
                      className="bi bi-clipboard"
                      viewBox="0 0 16 16"
                    >
                      <path d="M4 1.5H3a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-11a2 2 0 0 0-2-2h-1v1h1a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1h1v-1z" />
                      <path d="M9.5 1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5h3z" />
                    </svg>
                  </button>
                </div>
              </div>
              <p className="text-center text-lg sm:text-2xl font-semibold mb-4 sm:mb-6 h-8">
                {renderGameStatus()}
              </p>
              <div
                ref={boardRef}
                onMouseMove={throttledPointerMove}
                onTouchMove={throttledPointerMove}
                className="relative max-w-xs sm:max-w-md mx-auto aspect-square"
              >
                <div className="grid grid-cols-3 grid-rows-3 gap-1 sm:gap-3 w-full h-full bg-gradient-to-br from-[#4700D8] to-[#9900F0] rounded-2xl p-1 sm:p-3 shadow-inner border-4 border-[#9900F0]">
                  {gameState?.board.map((cell, index) => (
                    <div
                      key={index}
                      onClick={() => handleCellClick(index)}
                      className={`board-cell w-full h-full flex items-center justify-center text-4xl sm:text-6xl md:text-8xl font-extrabold cursor-pointer rounded-xl shadow-lg transition-all duration-150
                        ${
                          cell === "X"
                            ? "bg-[#4700D8] text-white border-4 border-[#9900F0]"
                            : cell === "O"
                            ? "bg-[#9900F0] text-white border-4 border-[#4700D8]"
                            : "bg-white hover:bg-[#9900F0] hover:bg-opacity-10 hover:scale-105"
                        }
                        ${gameState.currentPlayer === userId && !cell && !gameState.winner && !gameState.isDraw ? "hover:ring-4 hover:ring-[#4700D8]" : ""}
                      `}
                      style={{
                        boxShadow:
                          cell === "X"
                            ? "0 0 12px 2px #4700D844"
                            : cell === "O"
                            ? "0 0 12px 2px #9900F044"
                            : "0 0 6px 1px #e0e0e0",
                        transition: "box-shadow 0.2s, transform 0.2s",
                      }}
                    >
                      {cell}
                    </div>
                  ))}
                </div>
                <div id="remote-cursors-container">
                  {gameState &&
                    Object.entries(gameState.players).map(
                      ([id, player]) =>
                        id !== userId && (
                          <RemoteCursor
                            key={id}
                            player={player}
                            boardRect={boardRef.current?.getBoundingClientRect()}
                          />
                        )
                    )}
                </div>
              </div>
              <div className="text-center mt-4 sm:mt-8">
                {gameState && (gameState.winner || gameState.isDraw) && (
                  <button
                    onClick={resetGame}
                    className="bg-gradient-to-r from-[#9900F0] to-[#4700D8] hover:from-[#4700D8] hover:to-[#9900F0] text-white font-bold py-2 sm:py-3 px-4 sm:px-8 rounded-xl transition duration-300 shadow-lg"
                  >
                    Play Again
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- Utility Functions ---

function throttle(func, limit) {
  let inThrottle;
  return function (...args) {
    const context = this;
    if (!inThrottle) {
      func.apply(context, args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
}

function checkWinner(board) {
  const winningCombos = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];
  for (const combo of winningCombos) {
    const [a, b, c] = combo;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], isDraw: false };
    }
  }
  if (!board.includes(null)) {
    return { winner: null, isDraw: true };
  }
  return { winner: null, isDraw: false };
}
