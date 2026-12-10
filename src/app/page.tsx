import { redirect } from "next/navigation";

// "/" is rewritten to the static game (see next.config.ts); this is only a fallback.
export default function HomePage() {
  redirect("/game/index.html");
}
