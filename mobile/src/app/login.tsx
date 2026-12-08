import { useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Sparkline } from "@/components/charts";
import { AlertCircle, Logo } from "@/components/icons";
import { T } from "@/components/text";
import { Card, Divider, StatusDot, useTone } from "@/components/ui";
import { ApiError, type MarketToday } from "@/lib/api";
import { useMarketToday } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { fmtDayMonth, fmtMoney, fmtPct, fmtQuote, posNegClass, quotesNote, tradingStatus } from "@/lib/shared";
import { alpha, fonts, radius, usePalette } from "@/theme";

export default function LoginScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const market = useMarketToday();

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: p.background }} behavior="padding" automaticOffset>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32, paddingHorizontal: 20, gap: 28 }}
        keyboardShouldPersistTaps="handled"
      >
        <LoginForm />
        {market.data && <MarketTodayPanel data={market.data} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function LoginForm() {
  const p = usePalette();
  const { signIn } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [focus, setFocus] = useState<"email" | "password" | null>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  async function submit() {
    if (pending) return;
    if (!email.trim() || !password) {
      setError("Informe e-mail e senha.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Não foi possível entrar. Tente de novo.");
    } finally {
      setPending(false);
    }
  }

  const input = (name: "email" | "password") => ({
    borderWidth: 1,
    borderColor: focus === name ? p.pos : p.line,
    borderRadius: radius.input,
    backgroundColor: p.background,
    color: p.foreground,
    paddingVertical: 11,
    paddingHorizontal: 14,
    fontFamily: fonts.sans[400],
    fontSize: 15,
  });

  return (
    <View style={{ gap: 20 }}>
      <Logo size={40} withName />
      <View>
        <T size={32} w={600} style={{ letterSpacing: -0.6 }} accessibilityRole="header">Entrar</T>
        <T size={14} color="muted" style={{ marginTop: 6 }}>Acesse o painel do dia com as análises das suas ações.</T>
      </View>

      <View style={{ gap: 14 }}>
        {error && (
          <View
            accessibilityRole="alert"
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              borderWidth: 1,
              borderColor: alpha(p.neg, 0.35),
              backgroundColor: alpha(p.neg, 0.1),
              borderRadius: radius.input,
              paddingVertical: 10,
              paddingHorizontal: 12,
            }}
          >
            <AlertCircle size={16} color={p.neg} />
            <T size={13} color="neg" style={{ flex: 1 }}>{error}</T>
          </View>
        )}
        <View style={{ gap: 6 }}>
          <T size={13} w={500}>E-mail</T>
          <TextInput
            value={email}
            onChangeText={setEmail}
            onFocus={() => setFocus("email")}
            onBlur={() => setFocus(null)}
            placeholder="voce@exemplo.com"
            placeholderTextColor={p.placeholder}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            accessibilityLabel="E-mail"
            style={input("email")}
          />
        </View>
        <View style={{ gap: 6 }}>
          <T size={13} w={500}>Senha</T>
          <TextInput
            ref={passwordRef}
            value={password}
            onChangeText={setPassword}
            onFocus={() => setFocus("password")}
            onBlur={() => setFocus(null)}
            placeholder="••••••••"
            placeholderTextColor={p.placeholder}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            accessibilityLabel="Senha"
            style={input("password")}
          />
        </View>
        <Pressable
          onPress={submit}
          disabled={pending}
          accessibilityRole="button"
          accessibilityState={{ disabled: pending, busy: pending }}
          style={({ pressed }) => ({
            minHeight: 46,
            borderRadius: radius.input,
            backgroundColor: pressed ? p.brandPressed : p.brand,
            alignItems: "center",
            justifyContent: "center",
            opacity: pending ? 0.6 : 1,
            marginTop: 4,
          })}
        >
          {pending ? <ActivityIndicator color="#fff" /> : <T size={15} w={600} color="#ffffff">Entrar</T>}
        </Pressable>
      </View>
      <T size={12} color="muted" lh={1.5}>
        Acesso restrito. Usuários são criados pelo administrador.
      </T>
    </View>
  );
}

/** "Mercado de hoje": público, como no login da web. */
function MarketTodayPanel({ data }: { data: MarketToday }) {
  const status = tradingStatus();
  const { market, stocks } = data;
  if (!market.length && !stocks.length) return null;

  const ibov = market.find((q) => q.key === "ibov");
  const others = market.filter((q) => q.key !== "ibov");
  const rows = [...stocks].sort((x, y) => (y.change ?? -Infinity) - (x.change ?? -Infinity));
  const up = rows.filter((r) => (r.change ?? 0) > 0).length;
  const down = rows.filter((r) => (r.change ?? 0) < 0).length;

  return (
    <View style={{ gap: 18 }}>
      <Divider />
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <T size={18} w={600}>Mercado de hoje</T>
        <StatusDot
          status={status}
          size={12}
          label={`${status.label}${!status.open && market[0] ? `, fechamento de ${fmtDayMonth(market[0].date)}` : ""}`}
        />
      </View>

      {ibov && <IbovHighlight q={ibov} />}

      {others.length > 0 && (
        <View style={{ flexDirection: "row", gap: 10 }}>
          {others.map((q) => (
            <OtherQuote key={q.key} label={q.label} value={fmtQuote(q)} change={q.changePct} />
          ))}
        </View>
      )}

      {rows.length > 0 && (
        <Card padded={false} title="Ações acompanhadas" aside={<T size={12} color="muted">{up} em alta, {down} em queda</T>}>
          {rows.map((r) => (
            <View key={r.code}>
              <Divider />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 16 }}>
                <View style={{ width: 92 }}>
                  <T mono w={600} size={13}>{r.code}</T>
                  <T size={11} color="muted" numberOfLines={1}>{r.name}</T>
                </View>
                <View style={{ flex: 1 }}>
                  <Sparkline values={r.series} height={24} area={false} />
                </View>
                <View style={{ alignItems: "flex-end", minWidth: 84 }}>
                  <T mono size={13}>{fmtMoney(r.price, { currency: r.currency })}</T>
                  <ChangePill value={r.change} />
                </View>
              </View>
            </View>
          ))}
        </Card>
      )}

      <T size={11} color="muted">{quotesNote(market)}</T>
    </View>
  );
}

function IbovHighlight({ q }: { q: MarketToday["market"][number] }) {
  return (
    <View style={{ gap: 10 }}>
      <View>
        <T size={13} color="muted">Ibovespa</T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4, flexWrap: "wrap" }}>
          <T mono size={38} w={600} style={{ letterSpacing: -0.8 }}>{fmtQuote(q)}</T>
          <ChangePill value={q.changePct} />
        </View>
        {q.low != null && q.high != null && (
          <T mono size={12} color="muted" style={{ marginTop: 6 }}>
            Mín. {fmtQuote({ key: "ibov", close: q.low })} · Máx. {fmtQuote({ key: "ibov", close: q.high })}
          </T>
        )}
      </View>
      <Sparkline values={q.series} height={64} area={false} />
    </View>
  );
}

function OtherQuote({ label, value, change }: { label: string; value: string; change: number | null }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, borderWidth: 1, borderColor: p.line, borderRadius: radius.input, paddingVertical: 10, paddingHorizontal: 14 }}>
      <T size={12} color="muted">{label}</T>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 4, gap: 6 }}>
        <T mono size={15} w={600}>{value}</T>
        <T mono size={12} color={posNegClass(change) || "muted"}>{fmtPct(change)}</T>
      </View>
    </View>
  );
}

function ChangePill({ value }: { value: number | null }) {
  const t = useTone((value ?? 0) >= 0 ? "su" : "dn");
  if (value == null) return <T mono size={12} color="muted">—</T>;
  return (
    <View style={{ backgroundColor: t.bg, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, marginTop: 2 }}>
      <T mono size={12} w={600} color={t.fg}>{fmtPct(value)}</T>
    </View>
  );
}
