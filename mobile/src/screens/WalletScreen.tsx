import React, { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "../../App";
import { api } from "../services/api";

export const WalletScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const [wallet, setWallet] = useState<any>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const [txs, setTxs] = useState<any[]>([]);
  const [withdrawCoins, setWithdrawCoins] = useState("");
  const [upiId, setUpiId] = useState("");

  const load = async () => {
    try {
      const [w, p, t] = await Promise.all([api.getWallet(), api.getCoinPackages(), api.getTransactions()]);
      setWallet(w.data);
      setPackages(p.data.results || p.data || []);
      setTxs(t.data.results || t.data || []);
    } catch {}
  };

  useEffect(() => {
    load();
  }, []);

  const buyCoins = async (pkgId?: string, coins?: number) => {
    try {
      await api.purchaseCoins(pkgId ? { package_id: pkgId } : { coins });
      Alert.alert("Coins Added!", "Your wallet balance has been updated (1 Coin = ₹1.00).");
      load();
    } catch (e: any) {
      Alert.alert("Error", e.response?.data?.detail || "Purchase failed");
    }
  };

  const requestWithdraw = async () => {
    const coins = parseInt(withdrawCoins, 10);
    if (!coins || coins < 100 || !upiId.trim()) {
      return Alert.alert("Invalid", "Minimum 100 Coins (₹100.00) and valid UPI ID required.");
    }
    try {
      await api.requestWithdrawal({ coins, upi_id: upiId.trim() });
      Alert.alert("Withdrawal Requested", `₹${coins}.00 payout queued to ${upiId}`);
      setWithdrawCoins("");
      load();
    } catch (e: any) {
      Alert.alert("Error", e.response?.data?.detail || "Withdrawal failed");
    }
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.bg }]}>
      <Text style={[styles.header, { color: theme.text }]}>Coin Wallet (1 Coin = ₹1.00)</Text>

      <View style={[styles.balanceCard, { backgroundColor: theme.card, borderColor: theme.accent }]}>
        <Text style={{ color: theme.subtext }}>Available Balance</Text>
        <Text style={[styles.bigNum, { color: theme.accent }]}>{wallet?.coin_balance || 0} Coins</Text>
        <Text style={{ color: theme.success, fontSize: 18, fontWeight: "800" }}>
          = ₹{wallet?.inr_equivalent || "0.00"} INR
        </Text>
        <Text style={{ color: theme.subtext, marginTop: 8 }}>
          Total Earned: {wallet?.total_earned_coins || 0} Coins (₹{wallet?.earned_inr_equivalent || "0.00"})
        </Text>
      </View>

      <Text style={[styles.section, { color: theme.text }]}>Buy Coins</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {packages.map((p) => (
          <TouchableOpacity
            key={p.id}
            onPress={() => buyCoins(p.id)}
            style={[styles.pkgCard, { backgroundColor: theme.card, borderColor: theme.primary }]}
          >
            <Text style={{ color: theme.text, fontWeight: "800" }}>{p.coins} Coins</Text>
            <Text style={{ color: theme.primary, fontWeight: "700" }}>₹{p.price_inr}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          onPress={() => buyCoins(undefined, 100)}
          style={[styles.pkgCard, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          <Text style={{ color: theme.text, fontWeight: "800" }}>Quick +100</Text>
          <Text style={{ color: theme.primary, fontWeight: "700" }}>₹100.00</Text>
        </TouchableOpacity>
      </View>

      <Text style={[styles.section, { color: theme.text }]}>Creator Payout / Withdraw (Min ₹100)</Text>
      <TextInput
        value={withdrawCoins}
        onChangeText={setWithdrawCoins}
        keyboardType="numeric"
        placeholder="Coins to withdraw (1 Coin = ₹1)"
        placeholderTextColor={theme.subtext}
        style={[styles.input, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
      />
      <TextInput
        value={upiId}
        onChangeText={setUpiId}
        placeholder="UPI ID (e.g. name@upi)"
        placeholderTextColor={theme.subtext}
        style={[styles.input, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
      />
      <TouchableOpacity onPress={requestWithdraw} style={[styles.btn, { backgroundColor: theme.success }]}>
        <Text style={{ color: "#fff", fontWeight: "800" }}>Withdraw INR</Text>
      </TouchableOpacity>

      <Text style={[styles.section, { color: theme.text }]}>Recent Transactions</Text>
      {txs.map((t) => (
        <View key={t.id} style={[styles.txRow, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={{ color: theme.text, fontWeight: "700" }}>{t.tx_type.toUpperCase()}</Text>
          <Text style={{ color: t.coins >= 0 ? theme.success : theme.danger, fontWeight: "700" }}>
            {t.coins >= 0 ? `+${t.coins}` : t.coins} Coins (₹{t.inr_amount})
          </Text>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  header: { fontSize: 22, fontWeight: "800", marginBottom: 12 },
  balanceCard: { borderWidth: 1.5, borderRadius: 16, padding: 18, marginBottom: 16 },
  bigNum: { fontSize: 30, fontWeight: "900", marginVertical: 4 },
  section: { fontSize: 16, fontWeight: "700", marginVertical: 10 },
  pkgCard: { borderWidth: 1, borderRadius: 12, padding: 14, minWidth: "46%" },
  input: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 10 },
  btn: { padding: 14, borderRadius: 12, alignItems: "center", marginBottom: 14 },
  txRow: { borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 8, flexDirection: "row", justifyContent: "space-between" },
});
