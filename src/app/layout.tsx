import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "VOXELANDS — Voxel Survival Sandbox",
  description: "A Minecraft-style voxel survival sandbox with procedural biomes, caves, structures and mobs.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-black text-white select-none overflow-hidden">{children}</body>
    </html>
  );
}
