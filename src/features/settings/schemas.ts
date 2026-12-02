import { z } from "zod";
import { MANAGED_SETTING_KEYS, type ManagedSettingKey } from "@/features/settings/settings-store";

const settingsFieldsShape = Object.fromEntries(
  MANAGED_SETTING_KEYS.map((key) => [key, z.string().optional()]),
) as Record<ManagedSettingKey, z.ZodOptional<z.ZodString>>;

export const updateManagedSettingsSchema = z.object({
  settings: z.object(settingsFieldsShape, {
    error: "Objek pengaturan wajib disertakan.",
  }),
});
