import { z } from "zod";
import { GARMENT_COLORS, GARMENT_KEYS, SIZE_KEYS, SUPPLY_KEYS } from "./cyber-art";

/** Shape of an artwork cart line as sent by the browser (the server re-checks everything and sets the price). */
export const ArtLine = z.object({
  designId: z.string().max(40),
  size: z.enum(SIZE_KEYS),
  garment: z.enum(GARMENT_KEYS),
  places: z.array(z.number().int().min(1).max(200)).min(1).max(20),
  supply: z.enum(SUPPLY_KEYS).optional(),
  color: z.enum(GARMENT_COLORS).optional(),
  upload: z.string().max(500).optional(),
  quote: z.string().max(1000).optional(),
});
