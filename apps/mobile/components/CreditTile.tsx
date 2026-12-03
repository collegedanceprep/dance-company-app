import { Text, TouchableOpacity, View } from "react-native"
import { Check, Package, Ticket } from "lucide-react-native"
import { RADIUS } from "@/constants/theme"
import { useColors } from "@/lib/theme-context"

// Singles are colored by session length; packs get their own color. Mid tones read in light and dark mode.
const SINGLE_COLORS: Record<string, string> = { "30": "#0891b2", "45": "#8b5cf6", "60": "#ec4899", "90": "#ea580c" }
const PACK_COLOR = "#059669"

export const CREDIT_TILE_W = 156

// `compact` is the small picker version used on the booking screen; pass `selected` with it.
export function CreditTile({ name, count, status = "Active", expiry, single, onPress, compact, selected }: {
  name: string; count: number | null; status?: string; expiry?: string | null; single: boolean
  onPress?: () => void; compact?: boolean; selected?: boolean
}) {
  const COLORS = useColors()
  const color = single ? SINGLE_COLORS[name.match(/30|45|60|90/)?.[0] ?? "60"] : PACK_COLOR
  // In the picker only the chosen credit shows its color; the rest are gray.
  const gray = compact && !selected
  const tint = gray ? COLORS.textMuted : color
  const Icon = single ? Ticket : Package
  return (
    <TouchableOpacity
      style={[
        { borderWidth: 1, borderRadius: RADIUS.sm, borderColor: tint, backgroundColor: `${tint}1f` },
        compact
          // padding shrinks as the border grows so selecting a tile doesn't shift anything
          ? { width: "31.5%", gap: 2, padding: selected ? 7 : 8, borderWidth: selected ? 2 : 1, borderColor: selected ? tint : COLORS.border, backgroundColor: selected ? `${tint}33` : COLORS.surface }
          : { width: CREDIT_TILE_W, gap: 4, padding: 12 },
      ]}
      onPress={onPress} disabled={!onPress} activeOpacity={0.7}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityState={compact ? { selected: !!selected } : undefined}
      accessibilityHint={onPress && !compact ? "Books a session with this credit" : undefined}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: compact ? 15 : 20 }}>
        <Icon size={compact ? 15 : 20} color={tint} />
        {selected ? <Check size={15} color={tint} strokeWidth={3} /> : null}
        {status !== "Active" && <Text style={{ fontSize: 11, fontWeight: "700", color: COLORS.textMuted }}>{status}</Text>}
      </View>
      <Text style={{ fontSize: compact ? 13 : 17, lineHeight: compact ? 18 : 24, fontFamily: "Sora_700Bold", color: tint }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{name}</Text>
      {count !== null && <Text style={{ fontSize: compact ? 11 : 13, fontWeight: "600", color: gray ? COLORS.textMuted : COLORS.text }}>{count} {count === 1 ? "credit" : "credits"} left</Text>}
      {expiry ? <Text style={{ fontSize: 11, color: COLORS.textMuted }}>Expires {expiry}</Text> : null}
    </TouchableOpacity>
  )
}
