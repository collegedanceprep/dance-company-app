import { useEffect, useMemo, useState } from "react"
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Modal, FlatList, Image } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { Plus, X, Search, GraduationCap } from "lucide-react-native"
import { SPACING, RADIUS } from "@/constants/theme"
import { useTheme } from "@/lib/theme-context"
import { getUniversityColor } from "@/lib/university-colors"
import { getUniversityLogo } from "@/lib/university-logos"
import { UNIVERSITIES, UNIVERSITY_ALIASES } from "@/lib/universities"
import { API_BASE } from "@/lib/config"
import { authClient } from "@/lib/auth-client"

const TILE_W = 140

/** Horizontally scrolling tiles of a member's dream schools, plus a multi-select picker. */
export function DreamSchools({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const { colors: COLORS } = useTheme()
  const styles = useMemo(() => makeStyles(COLORS), [COLORS])
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")

  // The server adds any new PrepMaster schools; the built-in list covers offline use.
  const [schools, setSchools] = useState(UNIVERSITIES)
  useEffect(() => {
    authClient.$fetch(`${API_BASE}/api/universities`).then(({ data }) => {
      const next = (data as any)?.schools
      if (Array.isArray(next) && next.length) setSchools(next)
    }).catch(() => {})
  }, [])

  const q = query.trim().toLowerCase()
  const filtered = q
    ? schools.filter((u) => `${u} ${UNIVERSITY_ALIASES[u] ?? ""}`.toLowerCase().includes(q))
    : schools

  function toggle(u: string) {
    onChange(value.includes(u) ? value.filter((x) => x !== u) : [...value, u])
  }
  function close() { setOpen(false); setQuery("") }

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={TILE_W + SPACING.sm} snapToAlignment="start" contentContainerStyle={styles.row} style={styles.scroll}>
        {value.map((u) => {
          const uc = getUniversityColor(u)
          const logo = getUniversityLogo(u)
          return (
            <View key={u} style={styles.tile}>
              <TouchableOpacity style={styles.remove} onPress={() => toggle(u)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel={`Remove ${u}`}>
                <X size={14} color={COLORS.textMuted} />
              </TouchableOpacity>
              <View style={[styles.logoWrap, { borderColor: uc.bg }]}>
                {logo ? <Image source={logo} style={styles.logo} resizeMode="contain" /> : <GraduationCap size={24} color={uc.bg} />}
              </View>
              <Text style={styles.name} numberOfLines={2}>{u}</Text>
            </View>
          )
        })}
        <TouchableOpacity style={[styles.tile, styles.addTile]} onPress={() => setOpen(true)} activeOpacity={0.7} accessibilityLabel="Add dream schools">
          <View style={styles.addIcon}><Plus size={18} color={COLORS.plum} /></View>
          <Text style={styles.addText}>{value.length === 0 ? "Add your dream schools" : "Add school"}</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
        <SafeAreaView style={styles.modalSafe} edges={["top", "bottom"]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Dream Schools{value.length ? ` (${value.length})` : ""}</Text>
            <TouchableOpacity onPress={close} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={styles.modalDone}>Done</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.searchWrap}>
            <Search size={16} color={COLORS.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search schools"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="while-editing"
              accessibilityLabel="Search schools"
            />
          </View>
          <FlatList
            key="dream-grid-2col"
            data={filtered}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            ListEmptyComponent={<Text style={styles.empty}>No schools match "{query.trim()}"</Text>}
            keyExtractor={(item) => item}
            numColumns={2}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={styles.grid}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const uc = getUniversityColor(item)
              const logo = getUniversityLogo(item)
              const selected = value.includes(item)
              return (
                <TouchableOpacity
                  style={[styles.gridTile, selected && styles.gridTileSelected]}
                  onPress={() => toggle(item)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={item}
                >
                  <View style={[styles.gridLogoWrap, { borderColor: uc.bg }]}>
                    {logo ? <Image source={logo} style={styles.gridLogo} resizeMode="contain" /> : <GraduationCap size={30} color={uc.bg} />}
                  </View>
                  <Text style={styles.gridName} numberOfLines={2}>{item}</Text>
                  {selected && <View style={styles.check}><Text style={styles.checkText}>✓</Text></View>}
                </TouchableOpacity>
              )
            }}
          />
          <View style={styles.disclaimerBar}>
            <Text style={styles.disclaimer}>
              College Dance Prep is not affiliated with or endorsed by any of these schools. Logos are trademarks of their respective institutions and are shown for identification only.
            </Text>
          </View>
        </SafeAreaView>
      </Modal>
    </>
  )
}

function makeStyles(COLORS: ReturnType<typeof useTheme>["colors"]) {
  return StyleSheet.create({
    scroll: { marginHorizontal: -SPACING.md },
    row: { paddingHorizontal: SPACING.md, gap: SPACING.sm },
    tile: { width: TILE_W, minHeight: 140, alignItems: "center", justifyContent: "flex-start", gap: SPACING.sm, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingHorizontal: SPACING.md, paddingTop: 25, paddingBottom: 7 },
    remove: { position: "absolute", top: 10, right: 10, zIndex: 1 },
    logoWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: "#ffffff", borderWidth: 2, alignItems: "center", justifyContent: "center" },
    logo: { width: 46, height: 46 },
    // Always two lines tall, so logos and names line up across tiles. The uneven top/bottom
    // padding on the tiles centers the usual one-line name.
    name: { height: 36, lineHeight: 18, fontSize: 14, fontWeight: "700", color: COLORS.text, textAlign: "center" },
    addTile: { borderStyle: "dashed", backgroundColor: "transparent" },
    addIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.primaryLight, alignItems: "center", justifyContent: "center" },
    addText: { height: 36, lineHeight: 18, fontSize: 14, fontWeight: "700", color: COLORS.plum, textAlign: "center" },
    modalSafe: { flex: 1, backgroundColor: COLORS.background },
    modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderBottomWidth: 1, borderBottomColor: COLORS.border },
    modalTitle: { fontSize: 17, fontWeight: "700", color: COLORS.text },
    modalDone: { fontSize: 15, fontWeight: "700", color: COLORS.plum },
    searchWrap: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, marginHorizontal: SPACING.md, marginTop: SPACING.sm, paddingHorizontal: SPACING.md, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm },
    searchInput: { flex: 1, paddingVertical: 12, fontSize: 15, color: COLORS.text },
    empty: { textAlign: "center", color: COLORS.textMuted, fontSize: 14, paddingTop: SPACING.xl },
    grid: { padding: SPACING.md, gap: SPACING.sm, paddingBottom: SPACING.xl },
    gridRow: { gap: SPACING.sm },
    gridTile: { flex: 1, alignItems: "center", justifyContent: "flex-start", minHeight: 150, gap: SPACING.sm, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingTop: 25, paddingBottom: 7, paddingHorizontal: SPACING.sm },
    gridTileSelected: { borderColor: COLORS.plum, borderWidth: 2 },
    gridLogoWrap: { width: 84, height: 84, borderRadius: 42, backgroundColor: "#ffffff", borderWidth: 2, alignItems: "center", justifyContent: "center" },
    gridLogo: { width: 60, height: 60 },
    gridName: { height: 36, lineHeight: 18, fontSize: 14, fontWeight: "700", color: COLORS.text, textAlign: "center" },
    check: { position: "absolute", top: 8, right: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: COLORS.plum, alignItems: "center", justifyContent: "center" },
    checkText: { color: "#fff", fontSize: 13, fontWeight: "800" },
    disclaimerBar: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.border, backgroundColor: COLORS.background, paddingVertical: SPACING.sm, paddingHorizontal: SPACING.md },
    disclaimer: { textAlign: "center", color: COLORS.textMuted, fontSize: 11, lineHeight: 15 },
  })
}
