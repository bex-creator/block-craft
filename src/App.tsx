import { useEffect } from "react";
import { startGame } from "./game/boot";

/** The game owns the full viewport (markup lives in index.html); App just boots the engine once. */
export default function App() {
  useEffect(() => {
    startGame();
  }, []);
  return null;
}
