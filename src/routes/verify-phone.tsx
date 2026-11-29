import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, MessageCircle, RefreshCw } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { apiFetch } from "../lib/api";
import { Button, Input, Label } from "../components/ui";
import { AuthShell } from "../components/auth-shell";

export const Route = createFileRoute("/verify-phone")({
  head: () => ({ meta: [{ title: "עברית שוטפת — تأكيد رقم الهاتف" }] }),
  validateSearch: (search: Record<string, unknown>) => ({
    phone: typeof search["phone"] === "string" ? search["phone"] : "",
  }),
  component: VerifyPhonePage,
});

function VerifyPhonePage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { phone: initialPhone } = Route.useSearch();
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      await apiFetch("/api/auth/verify-phone", {
        method: "POST",
        body: { phone, code },
        skipAuth: true,
      });
      setSuccess(t("تم تأكيد رقمك بنجاح — جاري تحويلك لتسجيل الدخول..."));
      setTimeout(() => navigate({ to: "/login" }), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("فشل التحقق — حاول مرة أخرى"));
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setError("");
    setSuccess("");
    setResending(true);
    try {
      await apiFetch("/api/auth/resend-code", {
        method: "POST",
        body: { phone },
        skipAuth: true,
      });
      setSuccess(t("تم إرسال كود جديد على واتساب"));
      setResendCooldown(60);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("فشل إرسال الكود"));
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthShell>
      <div className="auth-card">
        <div className="mb-8 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#25D366]/10 text-[#128C7E]">
            <MessageCircle className="size-7" />
          </span>
          <h1 className="mt-4 text-2xl font-bold text-[#0d3b56]">{t("تأكيد رقم الواتساب")}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            {t("بعتنا كود مكوّن من 6 أرقام على واتساب الرقم")}{" "}
            <b dir="ltr" className="font-lat">{phone}</b>
            {" — "}{t("اكتبه هنا عشان تفعل حسابك.")}
          </p>
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-sage/30 bg-sage/10 px-4 py-3 text-sm text-sage">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          {!initialPhone && (
            <div className="space-y-2">
              <Label htmlFor="phone">{t("رقم الهاتف")}</Label>
              <Input
                id="phone"
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                placeholder="01xxxxxxxxx"
                className="text-start"
              />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="code">{t("كود التحقق")}</Label>
            <Input
              id="code"
              type="text"
              inputMode="numeric"
              dir="ltr"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ""))}
              required
              placeholder="●●●●●●"
              className="text-center font-lat text-2xl font-black tracking-[0.5em]"
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading || code.length !== 6}>
            {loading ? t("جاري التحقق...") : t("تأكيد الرقم وتفعيل الحساب")}
          </Button>
        </form>

        <div className="mt-5 flex items-center justify-between text-sm">
          <button
            type="button"
            onClick={handleResend}
            disabled={resending || resendCooldown > 0}
            className="inline-flex items-center gap-1.5 font-semibold text-brand disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${resending ? "animate-spin" : ""}`} />
            {resendCooldown > 0
              ? `${t("إعادة الإرسال بعد")} ${resendCooldown}${t(" ثانية")}`
              : t("الكود موصلش ؟؟ ابعته تاني")}
          </button>
          <Link to="/login" className="text-muted-foreground hover:underline">
            {t("رجوع لتسجيل الدخول")}
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
