// =========================
// 앱 '광고 제거' 구매를 플듀 계정에 저장 (2026-12-13, sql/app_purchases_20261213.sql)
// · 앱이 보낸 구글 영수증은 구글 서명으로 진짜인지 확인한 뒤에만 저장 (GOOGLE_PLAY_LICENSE_KEY: 플레이 콘솔 > 수익 창출 설정 > 라이선스 키)
// · 구매 1건은 계정 1개에만 저장 → 여러 계정이 나눠 쓸 수 없음
// · 환불 처리: revoked 를 true 로 바꾸면 그 계정은 광고 제거가 풀림
// =========================
import crypto from "crypto";
const PACKAGE = "kr.playduo.app", PRODUCT = "remove_ads";

export function verifyReceipt(json, signature, licenseKey) { // 맞으면 영수증 내용, 아니면 null
  try {
    if (typeof json !== "string" || typeof signature !== "string" || json.length > 4000 || signature.length > 1000) return null;
    const key = crypto.createPublicKey({ key: Buffer.from(licenseKey, "base64"), format: "der", type: "spki" });
    if (!crypto.verify("RSA-SHA1", Buffer.from(json, "utf8"), key, Buffer.from(signature, "base64"))) return null; // 구글 플레이 영수증 서명 방식이 SHA1
    const p = JSON.parse(json);
    if (p.packageName !== PACKAGE || p.productId !== PRODUCT || (p.purchaseState ?? 0) !== 0 || typeof p.purchaseToken !== "string" || !p.purchaseToken) return null;
    return p;
  } catch { return null; }
}

export function registerAppPurchases(app, sb, { getOptionalUser, requireAuth, licenseKey = process.env.GOOGLE_PLAY_LICENSE_KEY || "" }) {
  const key = String(licenseKey).replace(/\s/g, "");

  // 내 계정에 광고 제거가 있는지. ready=false 면 아직 계정 저장을 못 씀(앱은 안내 문구를 숨김)
  app.get("/app/noads/me", async (req, res) => {
    try {
      if (!key) return res.json({ ok: true, ready: false, loggedIn: false, owned: false });
      const user = await getOptionalUser(req); if (!user?.id) return res.json({ ok: true, ready: true, loggedIn: false, owned: false });
      const { data, error } = await sb.from("app_purchases").select("token_hash").eq("user_id", user.id).eq("product_id", PRODUCT).eq("revoked", false).limit(1);
      if (error) { console.error("[app/noads/me]", error.message); return res.status(500).json({ ok: false, error: "QUERY_FAIL" }); }
      res.json({ ok: true, ready: true, loggedIn: true, owned: !!data?.length });
    } catch (e) { console.error("[app/noads/me]", e?.message); res.status(500).json({ ok: false, error: "INTERNAL" }); }
  });

  app.post("/app/noads/link", requireAuth, async (req, res) => {
    try {
      if (!key) return res.status(503).json({ ok: false, error: "NOT_READY" });
      const p = verifyReceipt(req.body?.receipt, req.body?.signature, key);
      if (!p) return res.status(400).json({ ok: false, error: "BAD_RECEIPT" });
      const token_hash = crypto.createHash("sha256").update(p.purchaseToken).digest("hex");
      const { error } = await sb.from("app_purchases").insert({ token_hash, user_id: req.user.id, product_id: PRODUCT, order_id: p.orderId ? String(p.orderId).slice(0, 80) : null, purchased_at: Number(p.purchaseTime) > 0 ? new Date(Number(p.purchaseTime)).toISOString() : null });
      if (!error) return res.json({ ok: true, owned: true });
      if (String(error.code) !== "23505") { console.error("[app/noads/link]", error.message); return res.status(500).json({ ok: false, error: "INSERT_FAIL" }); }
      const { data: ex, error: e2 } = await sb.from("app_purchases").select("user_id, revoked").eq("token_hash", token_hash).maybeSingle();
      if (e2 || !ex) return res.status(500).json({ ok: false, error: "QUERY_FAIL" });
      if (ex.user_id !== req.user.id) return res.status(409).json({ ok: false, error: "LINKED_OTHER" });
      res.json({ ok: true, owned: !ex.revoked });
    } catch (e) { console.error("[app/noads/link]", e?.message); res.status(500).json({ ok: false, error: "INTERNAL" }); }
  });
}
