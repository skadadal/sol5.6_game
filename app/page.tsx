"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const GLYPHS = ["●", "▲", "■", "+", "×"] as const;
const STARTING_GATE = [...GLYPHS];
const HIT_LINE = 82;

type GameStatus = "ready" | "playing" | "paused" | "over";

type Drop = {
  id: number;
  lane: number;
  symbol: (typeof GLYPHS)[number];
  y: number;
  speed: number;
};

function rotateGate(items: readonly string[], direction: "left" | "right") {
  if (direction === "left") return [...items.slice(1), items[0]];
  return [items[items.length - 1], ...items.slice(0, -1)];
}

export default function Home() {
  const [status, setStatus] = useState<GameStatus>("ready");
  const [gate, setGate] = useState<string[]>(STARTING_GATE);
  const [drops, setDrops] = useState<Drop[]>([]);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [lives, setLives] = useState(3);
  const [streak, setStreak] = useState(0);
  const [level, setLevel] = useState(1);
  const [flash, setFlash] = useState<"hit" | "miss" | null>(null);

  const gateRef = useRef<string[]>(STARTING_GATE);
  const statusRef = useRef<GameStatus>("ready");
  const livesRef = useRef(3);
  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const catchesRef = useRef(0);
  const levelRef = useRef(1);
  const dropIdRef = useRef(0);
  const spawnClockRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateStatus = useCallback((next: GameStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  useEffect(() => {
    const saved = Number(window.localStorage.getItem("glyphshift-best"));
    if (Number.isFinite(saved)) setBest(saved);
  }, []);

  const signal = useCallback((kind: "hit" | "miss") => {
    setFlash(kind);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlash(null), 160);
    if ("vibrate" in navigator) navigator.vibrate(kind === "hit" ? 18 : [35, 30, 35]);
  }, []);

  const endGame = useCallback((finalScore: number) => {
    updateStatus("over");
    setDrops([]);
    if (finalScore > best) {
      setBest(finalScore);
      window.localStorage.setItem("glyphshift-best", String(finalScore));
    }
  }, [best, updateStatus]);

  const startGame = useCallback(() => {
    const freshGate = [...STARTING_GATE];
    gateRef.current = freshGate;
    livesRef.current = 3;
    scoreRef.current = 0;
    streakRef.current = 0;
    catchesRef.current = 0;
    levelRef.current = 1;
    spawnClockRef.current = 620;
    lastFrameRef.current = null;
    setGate(freshGate);
    setDrops([]);
    setScore(0);
    setLives(3);
    setStreak(0);
    setLevel(1);
    updateStatus("playing");
  }, [updateStatus]);

  const shift = useCallback((direction: "left" | "right") => {
    if (statusRef.current !== "playing") return;
    const next = rotateGate(gateRef.current, direction);
    gateRef.current = next;
    setGate(next);
  }, []);

  const togglePause = useCallback(() => {
    if (statusRef.current === "playing") {
      updateStatus("paused");
    } else if (statusRef.current === "paused") {
      lastFrameRef.current = null;
      updateStatus("playing");
    }
  }, [updateStatus]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (["ArrowLeft", "a", "A"].includes(event.key)) {
        event.preventDefault();
        shift("left");
      }
      if (["ArrowRight", "d", "D"].includes(event.key)) {
        event.preventDefault();
        shift("right");
      }
      if (event.key === " " || event.key === "p" || event.key === "P") {
        event.preventDefault();
        togglePause();
      }
      if (event.key === "Enter" && ["ready", "over"].includes(statusRef.current)) {
        startGame();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shift, startGame, togglePause]);

  useEffect(() => {
    let animationFrame = 0;

    const frame = (time: number) => {
      if (statusRef.current === "playing") {
        if (lastFrameRef.current === null) lastFrameRef.current = time;
        const delta = Math.min((time - lastFrameRef.current) / 1000, 0.05);
        lastFrameRef.current = time;
        spawnClockRef.current += delta * 1000;

        const currentLevel = levelRef.current;
        const spawnEvery = Math.max(470, 1080 - (currentLevel - 1) * 62);
        const shouldSpawn = spawnClockRef.current >= spawnEvery;
        if (shouldSpawn) spawnClockRef.current = 0;

        setDrops((currentDrops) => {
          const moved = currentDrops.map((drop) => ({
            ...drop,
            y: drop.y + drop.speed * delta,
          }));

          const survivors: Drop[] = [];
          let hitCount = 0;
          let missCount = 0;

          for (const drop of moved) {
            if (drop.y < HIT_LINE) {
              survivors.push(drop);
            } else if (gateRef.current[drop.lane] === drop.symbol) {
              hitCount += 1;
            } else {
              missCount += 1;
            }
          }

          if (hitCount) {
            for (let i = 0; i < hitCount; i += 1) {
              streakRef.current += 1;
              catchesRef.current += 1;
              const multiplier = Math.min(5, 1 + Math.floor(streakRef.current / 5));
              scoreRef.current += 10 * multiplier;
            }
            const nextLevel = 1 + Math.floor(catchesRef.current / 8);
            levelRef.current = nextLevel;
            setScore(scoreRef.current);
            setStreak(streakRef.current);
            setLevel(nextLevel);
            signal("hit");
          }

          if (missCount) {
            streakRef.current = 0;
            livesRef.current = Math.max(0, livesRef.current - missCount);
            setStreak(0);
            setLives(livesRef.current);
            signal("miss");
            if (livesRef.current <= 0) {
              queueMicrotask(() => endGame(scoreRef.current));
              return [];
            }
          }

          if (shouldSpawn) {
            const lane = Math.floor(Math.random() * GLYPHS.length);
            const symbol = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
            survivors.push({
              id: dropIdRef.current++,
              lane,
              symbol,
              y: -8,
              speed: Math.min(39, 20 + currentLevel * 1.65),
            });
          }

          return survivors;
        });
      } else {
        lastFrameRef.current = null;
      }
      animationFrame = window.requestAnimationFrame(frame);
    };

    animationFrame = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(animationFrame);
  }, [endGame, signal]);

  useEffect(() => () => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
  }, []);

  const handleBoardPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (statusRef.current !== "playing") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    shift(event.clientX < bounds.left + bounds.width / 2 ? "left" : "right");
  };

  return (
    <main className={`game-shell ${flash ? `flash-${flash}` : ""}`}>
      <section className="game-card" aria-label="Glyphshift game">
        <header className="topbar">
          <div>
            <p className="eyebrow">ENDLESS GLYPH PUZZLE</p>
            <h1>GLYPH<span>SHIFT</span></h1>
          </div>
          <button
            className="icon-button"
            onClick={togglePause}
            disabled={status === "ready" || status === "over"}
            aria-label={status === "paused" ? "Resume game" : "Pause game"}
          >
            {status === "paused" ? "▶" : "Ⅱ"}
          </button>
        </header>

        <div className="stats" aria-live="polite">
          <div><span>SCORE</span><strong>{String(score).padStart(4, "0")}</strong></div>
          <div><span>STREAK</span><strong>×{Math.min(5, 1 + Math.floor(streak / 5))}</strong></div>
          <div><span>LEVEL</span><strong>{String(level).padStart(2, "0")}</strong></div>
          <div className="lives"><span>LIVES</span><strong>{"◆".repeat(lives)}{"◇".repeat(3 - lives)}</strong></div>
        </div>

        <div className="board" onPointerDown={handleBoardPointer}>
          <div className="lane-grid" aria-hidden="true">
            {GLYPHS.map((glyph) => <i key={glyph} />)}
          </div>

          <div className="fall-zone" aria-hidden="true">
            {drops.map((drop) => (
              <div
                className="falling-glyph"
                key={drop.id}
                style={{ left: `${drop.lane * 20 + 10}%`, top: `${drop.y}%` }}
              >
                {drop.symbol}
              </div>
            ))}
          </div>

          <div className="impact-line"><span>MATCH LINE</span></div>

          <div className="gate" aria-label={`Current gate: ${gate.join(", ")}`}>
            {gate.map((glyph, index) => (
              <div className="gate-cell" key={`${glyph}-${index}`}>{glyph}</div>
            ))}
          </div>

          {status !== "playing" && (
            <div className="overlay">
              {status === "ready" && (
                <>
                  <p className="overlay-kicker">A NEW ONE-THUMB GAME</p>
                  <h2>Shift the row.<br />Catch the match.</h2>
                  <p>Rotate the five-symbol gate so every falling glyph meets its twin. Miss three and the run is over.</p>
                  <div className="mini-demo" aria-hidden="true"><span>▲</span><b>↓</b><span>▲</span></div>
                  <button className="start-button" onClick={startGame}>START SHIFT <span>↗</span></button>
                  <small>Tap screen halves or use A / D</small>
                </>
              )}
              {status === "paused" && (
                <>
                  <p className="overlay-kicker">RUN HELD</p>
                  <h2>PAUSED</h2>
                  <button className="start-button" onClick={togglePause}>KEEP SHIFTING <span>▶</span></button>
                </>
              )}
              {status === "over" && (
                <>
                  <p className="overlay-kicker">GATE BROKEN</p>
                  <h2>{score}</h2>
                  <p>Your best is <strong>{Math.max(best, score)}</strong>. Every five catches raises the score multiplier.</p>
                  <button className="start-button" onClick={startGame}>SHIFT AGAIN <span>↻</span></button>
                  <small>Press Enter for another run</small>
                </>
              )}
            </div>
          )}
        </div>

        <div className="controls">
          <button onClick={() => shift("left")} disabled={status !== "playing"} aria-label="Shift symbols left">
            <span>←</span> SHIFT LEFT
          </button>
          <button onClick={() => shift("right")} disabled={status !== "playing"} aria-label="Shift symbols right">
            SHIFT RIGHT <span>→</span>
          </button>
        </div>

        <footer>
          <span>BEST {String(best).padStart(4, "0")}</span>
          <span className="status-dot"><i /> {status === "playing" ? "LIVE" : status.toUpperCase()}</span>
          <span>v1.0</span>
        </footer>
      </section>
    </main>
  );
}
