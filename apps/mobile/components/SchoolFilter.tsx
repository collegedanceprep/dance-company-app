import { useState } from "react"
import { View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet } from "react-native"
import { Search, ChevronDown, ChevronUp } from "lucide-react-native"
import { SPACING, RADIUS } from "@/constants/theme"
import { useColors } from "@/lib/theme-context"
import { UNIVERSITY_ALIASES } from "@/lib/universities"
import { SchoolLogo } from "@/components/SchoolLogo"

export function SchoolSelectButton({ value, open, onPress }: { value: string; open: boolean; onPress: () => void }) {
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  return (
    <TouchableOpacity
      style={[styles.select, open && { borderColor: COLORS.plum }]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`Filter by school: ${value || "All schools"}`}
      accessibilityState={{ expanded: open }}
    >
      <SchoolLogo name={value} size={28} />
      <Text style={styles.selectText} numberOfLines={1}>{value || "All schools"}</Text>
      {open ? <ChevronUp size={18} color={COLORS.textMuted} /> : <ChevronDown size={18} color={COLORS.textMuted} />}
    </TouchableOpacity>
  )
}

export function SchoolDropdown({ schools, people, value, onSelect }: { schools: string[]; people: { university: string }[]; value: string; onSelect: (school: string) => void }) {
  const COLORS = useColors()
  const styles = makeStyles(COLORS)
  const [search, setSearch] = useState("")
  const q = search.toLowerCase().trim()
  const matches = schools.filter((u) => !q || `${u} ${UNIVERSITY_ALIASES[u] ?? ""}`.toLowerCase().includes(q))
  return (
    <View style={styles.dropdown}>
      <View style={styles.dropdownSearch}>
        <Search size={16} color={COLORS.textMuted} />
        <TextInput style={styles.searchInput} value={search} onChangeText={setSearch} placeholder="Search schools" placeholderTextColor={COLORS.textMuted} autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing" accessibilityLabel="Search schools" />
      </View>
      <FlatList
        data={q ? matches : ["", ...matches]}
        keyExtractor={(item) => item || "all"}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingBottom: 100 }}
        ListEmptyComponent={<Text style={styles.empty}>No schools match "{search.trim()}"</Text>}
        ListFooterComponent={<Text style={styles.disclaimer}>College Dance Prep is not affiliated with or endorsed by any of these schools. Logos are trademarks of their respective institutions and are shown for identification only.</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity style={[styles.row, item === value && { backgroundColor: COLORS.primaryLight }]} onPress={() => onSelect(item)} activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ selected: item === value }}>
            <SchoolLogo name={item} size={36} />
            <Text style={styles.name} numberOfLines={1}>{item || "All schools"}</Text>
            <Text style={styles.count}>{item ? people.filter((p) => p.university === item).length : people.length}</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  )
}

function makeStyles(COLORS: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    select: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, marginHorizontal: SPACING.md, marginTop: SPACING.xs, marginBottom: SPACING.xs, paddingHorizontal: SPACING.sm, height: 44, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
    selectText: { flex: 1, fontSize: 14, fontWeight: "600", color: COLORS.text },
    dropdown: { flex: 1, marginHorizontal: SPACING.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, overflow: "hidden" },
    dropdownSearch: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, paddingHorizontal: SPACING.sm, borderBottomWidth: 1, borderBottomColor: COLORS.border },
    searchInput: { flex: 1, height: 40, fontSize: 14, color: COLORS.text },
    row: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, paddingHorizontal: SPACING.sm, paddingVertical: 8 },
    name: { flex: 1, fontSize: 15, fontWeight: "600", color: COLORS.text },
    count: { fontSize: 12, color: COLORS.textMuted },
    empty: { textAlign: "center", color: COLORS.textMuted, padding: SPACING.md },
    disclaimer: { textAlign: "center", color: COLORS.textMuted, fontSize: 11, lineHeight: 15, padding: SPACING.md },
  })
}
