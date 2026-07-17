import { z } from "zod";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { createRouter, publicQuery } from "../procedures";
import { getDb } from "../queries/connection";
import { ayahs, surahs } from "@db/schema";

export const quranRouter = createRouter({
  listSurahs: publicQuery.query(async () => {
    return getDb()
      .select()
      .from(surahs)
      .where(eq(surahs.isActive, true))
      .orderBy(asc(surahs.number));
  }),

  getAyahs: publicQuery
    .input(
      z.object({
        surahNumber: z.number().int().min(1).max(114),
        from: z.number().int().min(1),
        to: z.number().int().min(1).max(286),
      }),
    )
    .query(async ({ input }) => {
      const rows = await getDb()
        .select()
        .from(ayahs)
        .where(
          and(
            eq(ayahs.surahNumber, input.surahNumber),
            gte(ayahs.ayahNumber, input.from),
            lte(ayahs.ayahNumber, input.to),
          ),
        )
        .orderBy(asc(ayahs.ayahNumber));
      return rows;
    }),
});
