import { AmbientGlow } from "@/components/AmbientGlow"
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native"
import { useRouter } from "expo-router"
import { SafeAreaView } from "react-native-safe-area-context"
import { Sparkles, Users, ChevronRight } from "lucide-react-native"
import { SPACING, RADIUS } from "@/constants/theme"
import { useColors } from "@/lib/theme-context"

export default function LandingScreen() {
  const router = useRouter()
  const COLORS = useColors()
  const styles = makeStyles(COLORS)

  return (
    <SafeAreaView style={styles.safe}>
      <AmbientGlow />
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false} bounces={false}>
        <View style={styles.logoWrap}>
          <Text style={styles.logo}>CDP</Text>
          <Text style={styles.logoSub}>College Dance Prep</Text>
        </View>

        <View style={styles.hero}>
          <Text style={styles.headline} accessibilityRole="header">Get Prepared.{"\n"}Make The Team.</Text>
          <Text style={styles.heroBody}>College Dance Prep is the #1 trusted choice for dancers serious about making their team. Pick your PrepMaster, choose a date, and join the 1,000+ dancers who have #MadeTheTeam</Text>
        </View>

        <Text style={styles.sectionLabel}>Create a new account</Text>

        <TouchableOpacity style={styles.card} onPress={() => router.push("/(auth)/sign-up")} activeOpacity={0.8} accessibilityRole="button">
          <View style={[styles.iconWrap, { backgroundColor: COLORS.primaryLight }]}><Sparkles size={24} color={COLORS.accent} /></View>
          <View style={styles.cardText}>
            <Text style={styles.cardTitle}>Sign up as a Dancer</Text>
            <Text style={styles.cardSub}>New account to book sessions</Text>
          </View>
          <ChevronRight size={20} color={COLORS.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.card} onPress={() => router.push("/(auth)/parent-sign-up")} activeOpacity={0.8} accessibilityRole="button">
          <View style={[styles.iconWrap, { backgroundColor: COLORS.primaryLight }]}><Users size={24} color={COLORS.accent} /></View>
          <View style={styles.cardText}>
            <Text style={styles.cardTitle}>Sign up as a Parent / Guardian</Text>
            <Text style={styles.cardSub}>New account to book for your dancer</Text>
          </View>
          <ChevronRight size={20} color={COLORS.textMuted} />
        </TouchableOpacity>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or</Text>
          <View style={styles.dividerLine} />
        </View>

        <Text style={styles.sectionLabel}>Already have an account?</Text>
        <TouchableOpacity style={styles.signInBtn} onPress={() => router.push("/(auth)/sign-in")} activeOpacity={0.8} accessibilityRole="button">
          <Text style={styles.signInText}>Sign In</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  )
}

function makeStyles(COLORS: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: COLORS.background },
    container: { flexGrow: 1, justifyContent: "center", paddingHorizontal: SPACING.lg, paddingVertical: SPACING.lg },
    logoWrap: { alignItems: "center", marginBottom: SPACING.lg },
    hero: { alignItems: "center", marginBottom: SPACING.xl, gap: SPACING.sm },
    headline: { fontFamily: "Sora_700Bold", fontSize: 32, lineHeight: 38, color: COLORS.text, textAlign: "center" },
    heroBody: { fontSize: 15, lineHeight: 22, color: COLORS.textSecondary, textAlign: "center" },
    logo: { fontSize: 40, fontWeight: "800", color: COLORS.primary, letterSpacing: 2 },
    logoSub: { fontSize: 13, color: COLORS.text, fontWeight: "500", marginTop: 4 },
    signInBtn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.sm, padding: SPACING.md, alignItems: "center" },
    signInText: { color: "#fff", fontSize: 16, fontWeight: "700" },
    dividerRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, marginVertical: SPACING.lg },
    dividerLine: { flex: 1, height: 1, backgroundColor: COLORS.border },
    sectionLabel: { fontSize: 14, fontWeight: "800", color: COLORS.text, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: SPACING.sm },
    dividerText: { fontSize: 13, color: COLORS.textMuted, fontWeight: "600" },
    card: { flexDirection: "row", alignItems: "center", gap: SPACING.md, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.sm },
    iconWrap: { width: 48, height: 48, borderRadius: RADIUS.full, alignItems: "center", justifyContent: "center" },
    cardText: { flex: 1 },
    cardTitle: { fontSize: 16, fontWeight: "700", color: COLORS.text },
    cardSub: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
  })
}
