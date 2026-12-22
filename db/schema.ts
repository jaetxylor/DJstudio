import {sqliteTable, text,integer, real, primaryKey,index} from "drizzle-orm/sqlite-core";
export const rooms=sqliteTable('rooms',{
 code:text('code').primaryKey(), secret:text('secret').notNull(), updated:integer('updated').notNull(),
 locked:integer('locked').notNull().default(0),
 // Vibe Cam: when it started asking, when the pair went on screen, when the high five landed.
 cam:integer('cam'),shown:integer('shown'),five:integer('five')
},t=>[index('expiration').on(t.updated)]);
export const fans=sqliteTable('fans',{
 code:text('code').notNull().references(()=>rooms.code,{onDelete:'cascade'}),slot:integer('slot').notNull(),secret:text('secret').notNull(),name:text('name').notNull(),look:integer('look'),x:real('x').notNull(),z:real('z').notNull(),action:text('action'),until:integer('until').notNull().default(0),muted:integer('muted').notNull().default(0),last:integer('last').notNull(),
 cam:text('cam'),tap:real('tap')
},t=>[primaryKey({columns:[t.code,t.slot]})]);
export const frames=sqliteTable('frames',{
 code:text('code').notNull().references(()=>rooms.code,{onDelete:'cascade'}),slot:integer('slot').notNull(),seq:integer('seq').notNull(),data:text('data').notNull(),meta:text('meta').notNull()
},t=>[primaryKey({columns:[t.code,t.slot]})]);
