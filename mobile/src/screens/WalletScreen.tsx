import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useAppTheme } from "../../App";
import { api } from "../services/api";

export const WalletScreen: React.FC = () => {
  const { theme } = useAppTheme();
  const [wallet, setWallet] = useState<any>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const [txs, setTxs] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [withdrawCoins, setWithdrawCoins] = useState("");
  const [upiId, setUpiId] = useState("");
  const [customBuyCoins, setCustomBuyCoins] = useState("");
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const pendingOrderRef = useRef<string | null>(null);

  const load = async () => {
    try {
      const [w, p, t, wd] = await Promise.all([
        api.getWallet(),
        api.getCoinPackages(),
        api.getTransactions(),
        api.getWithdrawals(),
      ]);
      setWallet(w.data);
      setPackages(p.data.results || p.data || []);
      setTxs(t.data.results || t.data || []);
      setWithdrawals(wd.data.results || wd.data || []);
    } catch {}
  };

  const checkPendingOrder = async (orderId: string) => {
    setCheckingPayment(true);
    try {
      const res = await api.getRazorpayOrderStatus(orderId);
      if (res.data.status === "completed") {
        setPendingOrderId(null);
        pendingOrderRef.current = null;
        Alert.alert("Coins Added!", `🪙 +${res.data.coins} Coins added to your wallet!`);
        load();
      }
    } catch {}
    setCheckingPayment(false);
  };

  useEffect(() => {
    load();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && pendingOrderRef.current) {
        checkPendingOrder(pendingOrderRef.current);
      }
    });
    return () => sub.remove();
  }, []);

  const buyCoins = async (pkgId?: string, coins?: number) => {
    try {
      const orderRes = await api.createRazorpayOrder(pkgId ? { package_id: pkgId } : { coins });
      const { order_id, checkout_url } = orderRes.data;
      setPendingOrderId(order_id);
      pendingOrderRef.current = order_id;
      await Linking.openURL(checkout_url);
    } catch (e: any) {
      Alert.alert(
        "Payment Error",
        e?.response?.data?.detail || "Could not start Razorpay payment. Check Admin Razorpay settings."
      );
    }
  };

  const requestWithdraw = async () => {
    const coins = parseInt(withdrawCoins, 10);
    if (!coins || coins < 100 || !upiId.trim()) {
      return Alert.alert("Invalid", "Minimum 100 Gift Coins (₹100.00) and valid UPI ID required.");
    }
    try {
      await api.requestWithdrawal({ coins, upi_id: upiId.trim() });
      Alert.alert("Withdrawal Requested", `₹${coins}.00 payout sent to Admin for ${upiId.trim()}`);
      setWithdrawCoins("");
      load();
    } catch (e: any) {
      Alert.alert("Withdrawal Blocked", e?.response?.data?.detail || "Withdrawal failed");
    }
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.bg }]}>
      <Text style={[styles.header, { color: theme.text }]}>🪙 Coin Wallet (1 Coin = ₹1.00)</Text>

      <View style={[styles.balanceCard, { backgroundColor: theme.card, borderColor: theme.accent }]}>
        <Text style={{ color: theme.subtext }}>Total Coin Balance</Text>
        <Text style={[styles.bigNum, { color: theme.accent }]}>🪙 {wallet?.coin_balance || 0} Coins</Text>
        <Text style={{ color: theme.success, fontSize: 16, fontWeight: "800" }}>
          Withdrawable (Gift Coins): {wallet?.earned_coin_balance || 0} Coins (₹{wallet?.withdrawable_inr_equivalent || "0.00"})
        </Text>
        <Text style={{ color: theme.subtext, marginTop: 4, fontSize: 12 }}>
          Purchased Coins (For Gifting Only): {wallet?.purchased_coin_balance || 0} Coins
        </Text>
      </View>

      {pendingOrderId && (
        <View style={[styles.pendingCard, { backgroundColor: theme.card, borderColor: theme.primary }]}>
          <Text style={{ color: theme.text, fontWeight: "700", marginBottom: 6 }}>
            Razorpay Payment Pending Verification
          </Text>
          <TouchableOpacity
            onPress={() => checkPendingOrder(pendingOrderId)}
            style={[styles.btn, { backgroundColor: theme.primary, marginBottom: 0 }]}
          >
            {checkingPayment ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={{ color: "#fff", fontWeight: "800" }}>Verify & Add Coins</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      <Text style={[styles.section, { color: theme.text }]}>Buy Coins via Razorpay (UPI / PhonePe / QR)</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {packages.map((p) => (
          <TouchableOpacity
            key={p.id}
            onPress={() => buyCoins(p.id)}
            style={[styles.pkgCard, { backgroundColor: theme.card, borderColor: theme.primary }]}
          >
            <Text style={{ color: theme.text, fontWeight: "800" }}>🪙 {p.coins} Coins</Text>
            <Text style={{ color: theme.primary, fontWeight: "700" }}>Pay ₹{p.price_inr}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
        <TextInput
          value={customBuyCoins}
          onChangeText={setCustomBuyCoins}
          keyboardType="numeric"
          placeholder="Custom coins (e.g. 50)"
          placeholderTextColor={theme.subtext}
          style={[styles.input, { flex: 1, marginBottom: 0, backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
        />
        <TouchableOpacity
          onPress={() => {
            const c = parseInt(customBuyCoins, 10);
            if (!c || c < 1) return Alert.alert("Invalid", "Enter at least 1 Coin.");
            buyCoins(undefined, c);
          }}
          style={[styles.btn, { backgroundColor: theme.primary, marginBottom: 0, paddingHorizontal: 18 }]}
        >
          <Text style={{ color: "#fff", fontWeight: "800" }}>Pay UPI</Text>
        </TouchableOpacity>
      </View>

      <Text style={[styles.section, { color: theme.text, marginTop: 18 }]}>
        Withdraw Gift Earnings (Min ₹100)
      </Text>
      <Text style={{ color: theme.subtext, fontSize: 12, marginBottom: 8 }}>
        Only coins received as Gifts can be withdrawn. Purchased coins cannot be withdrawn.
      </Text>
      <TextInput
        value={withdrawCoins}
        onChangeText={setWithdrawCoins}
        keyboardType="numeric"
        placeholder={`Gift Coins to withdraw (Max ${wallet?.earned_coin_balance || 0})`}
        placeholderTextColor={theme.subtext}
        style={[styles.input, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
      />
      <TextInput
        value={upiId}
        onChangeText={setUpiId}
        placeholder="Your UPI ID (e.g. name@ybl / phone@paytm)"
        placeholderTextColor={theme.subtext}
        style={[styles.input, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
      />
      <TouchableOpacity onPress={requestWithdraw} style={[styles.btn, { backgroundColor: theme.success }]}>
        <Text style={{ color: "#fff", fontWeight: "800" }}>Request Withdraw to UPI</Text>
      </TouchableOpacity>

      {withdrawals.length > 0 && (
        <>
          <Text style={[styles.section, { color: theme.text }]}>My Withdrawal Requests</Text>
          {withdrawals.map((w) => (
            <View key={w.id} style={[styles.txRow, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View>
                <Text style={{ color: theme.text, fontWeight: "700" }}>₹{w.inr_amount} ({w.coins} Coins)</Text>
                <Text style={{ color: theme.subtext, fontSize: 12 }}>UPI: {w.upi_id}</Text>
              </View>
              <Text
                style={{
                  color: w.status === "paid" ? theme.success : w.status === "rejected" ? theme.danger : theme.accent,
                  fontWeight: "800",
                  textTransform: "uppercase",
                }}
              >
                {w.status}
              </Text>
            </View>
          ))}
        </>
      )}

      <Text style={[styles.section, { color: theme.text }]}>Recent Transactions</Text>
      {txs.map((t) => (
        <View key={t.id} style={[styles.txRow, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={{ color: theme.text, fontWeight: "700" }}>{t.tx_type.toUpperCase()} ({t.status})</Text>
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
  header: { fontSize: 21, fontWeight: "800", marginBottom: 12 },
  balanceCard: { borderWidth: 1.5, borderRadius: 16, padding: 18, marginBottom: 16 },
  pendingCard: { borderWidth: 1.5, borderRadius: 14, padding: 14, marginBottom: 14 },
  bigNum: { fontSize: 28, fontWeight: "900", marginVertical: 4 },
  section: { fontSize: 16, fontWeight: "700", marginVertical: 10 },
  pkgCard: { borderWidth: 1, borderRadius: 12, padding: 14, minWidth: "46%" },
  input: { borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 10 },
  btn: { padding: 14, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  txRow: { borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});
