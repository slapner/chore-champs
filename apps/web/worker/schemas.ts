import { z } from "zod";
import { AVATARS, ICONS, KID_COLORS } from "../shared/contract.ts";
import { isValidTimeZone } from "./time.ts";

const text = (max: number) => z.string().trim().min(1).max(max);
const pin = z.string().regex(/^\d{4}$/, "PIN must be exactly 4 digits");
const timeZone = z.string().min(1).max(64).refine(isValidTimeZone, "Unknown IANA time zone");
const icon = z.enum(ICONS);
const colorValues = Object.values(KID_COLORS) as string[];
const color = z
  .string()
  .transform((s) => s.toUpperCase())
  .refine((s) => colorValues.includes(s), "color must be one of KID_COLORS");
const sortOrder = z.number().int().min(0).max(10_000);

export const SetupReq = z.object({ familyName: text(40), pin, timeZone });
export const LoginReq = z.object({ pin: z.string().max(16) });
export const FamilyPatch = z.object({ name: text(40).optional(), soundsOn: z.boolean().optional(), timeZone: timeZone.optional() });
export const PinChange = z.object({ currentPin: z.string().max(16), newPin: pin });

export const KidCreate = z.object({ name: text(24), avatar: z.enum(AVATARS), color });
export const KidPatch = z.object({ name: text(24).optional(), avatar: z.enum(AVATARS).optional(), color: color.optional(), sortOrder: sortOrder.optional() });

const points = z.number().int().min(1).max(10_000);
export const ChoreCreate = z.object({ title: text(40), points, kind: z.enum(["earn", "deduct"]), icon });
export const ChorePatch = z.object({
  title: text(40).optional(), points: points.optional(), kind: z.enum(["earn", "deduct"]).optional(),
  icon: icon.optional(), active: z.boolean().optional(), sortOrder: sortOrder.optional(),
});

const cost = z.number().int().min(1).max(1_000_000);
export const RewardCreate = z.object({ title: text(40), cost, icon });
export const RewardPatch = z.object({
  title: text(40).optional(), cost: cost.optional(), icon: icon.optional(), active: z.boolean().optional(), sortOrder: sortOrder.optional(),
});

const AwardItem = z
  .object({
    choreId: z.string().min(1).max(64).optional(),
    delta: z.number().int().min(-10_000).max(10_000).refine((n) => n !== 0, "delta must be non-zero").optional(),
    reason: z.string().trim().max(60).optional(),
    count: z.number().int().min(1).max(20).optional(),
  })
  .refine((i) => (i.choreId === undefined) !== (i.delta === undefined), "each item needs exactly one of choreId or delta");
export const AwardReq = z.object({ kidId: z.string().min(1).max(64), items: z.array(AwardItem).min(1).max(20) });
export const RedeemReq = z.object({ kidId: z.string().min(1).max(64), rewardId: z.string().min(1).max(64) });

export const LedgerQuery = z.object({
  kidId: z.string().min(1).max(64).optional(),
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const PairClaim = z.object({ code: z.string().max(16), name: text(40) });
