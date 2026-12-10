import { pgTable, text, serial, timestamp, boolean, integer, index } from "drizzle-orm/pg-core";

/** A multiplayer room: short code -> host. Only used for WebRTC signaling (no gameplay data passes through the server). */
export const mpRooms = pgTable("mp_rooms", {
  code: text("code").primaryKey(),
  hostToken: text("host_token").notNull(),
  hostName: text("host_name").notNull().default("Host"),
  worldName: text("world_name").notNull().default("World"),
  maxPlayers: integer("max_players").notNull().default(8),
  closed: boolean("closed").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  lastSeen: timestamp("last_seen").notNull().defaultNow(),
});

/** Short-lived signaling mailbox: offers / answers / ICE candidates addressed to a peer id. */
export const mpSignals = pgTable(
  "mp_signals",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    toId: text("to_id").notNull(),
    fromId: text("from_id").notNull(),
    kind: text("kind").notNull(),
    payload: text("payload").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("mp_signals_lookup").on(t.code, t.toId, t.id)],
);
