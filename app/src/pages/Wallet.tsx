import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Banknote,
  Coins,
  CreditCard,
  ExternalLink,
  ImageIcon,
  Info,
  Loader2,
  Receipt,
  Upload,
  Wallet as WalletIcon,
} from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { cn } from "@/lib/utils";
import {
  PAYMENT_TYPE_LABELS,
  TRANSACTION_STATUS_LABELS,
  TRANSACTION_TYPE_LABELS,
} from "@contracts/types";
import { errMsg } from "@/lib/errors";

type Method = {
  id: string;
  name: string;
  type: string;
  instructions: string | null;
  config: Record<string, string> | null;
  minAmount: string;
  maxAmount: string | null;
  platformFeePercent: string;
};

async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const max = 1000;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/jpeg", 0.72);
  if (url.length > 1_900_000) throw new Error("الصورة كبيرة جداً حتى بعد الضغط — جرّب صورة أصغر");
  return url;
}

function statusColor(status: string) {
  switch (status) {
    case "completed":
      return "bg-olive-100 text-olive-800 hover:bg-olive-100 dark:bg-olive-800/40 dark:text-olive-100";
    case "pending_verification":
      return "bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-800/40 dark:text-amber-100";
    case "pending":
      return "bg-brand-100 text-brand-800 hover:bg-brand-100 dark:bg-brand-800/40 dark:text-brand-100";
    case "failed":
    case "cancelled":
      return "bg-red-100 text-red-800 hover:bg-red-100 dark:bg-red-800/40 dark:text-red-100";
    default:
      return "";
  }
}

export default function Wallet() {
  const { user, wallet, isLoading, refresh } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [amount, setAmount] = useState("10");
  const [selected, setSelected] = useState<Method | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [wAmount, setWAmount] = useState("");
  const [wDetails, setWDetails] = useState("");
  const [wMethod, setWMethod] = useState<string>("");
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: methods } = trpc.payments.activeMethods.useQuery(undefined, { enabled: Boolean(user) });
  const { data: txRows, refetch: refetchTx } = trpc.payments.myTransactions.useQuery(
    { limit: 30 },
    { enabled: Boolean(user) },
  );
  const { data: stripeCfg } = trpc.payments.stripeConfigured.useQuery();

  const checkout = trpc.payments.createStripeCheckout.useMutation({
    onSuccess: (res) => {
      if (res.url) window.location.href = res.url;
    },
    onError: (e) =>
      toast.error(
        e.message === "STRIPE_NOT_CONFIGURED"
          ? "Stripe غير مُعدّ في الخادم بعد — أضف STRIPE_SECRET_KEY أو استخدم طريقة دفع أخرى"
          : errMsg(e),
      ),
  });
  const confirmStripe = trpc.payments.confirmStripeDeposit.useMutation();
  const submitReceipt = trpc.payments.submitReceipt.useMutation({
    onSuccess: async () => {
      toast.success("تم رفع الإيصال — معاملتك الآن بانتظار التحقق");
      setSelected(null);
      setReceipt(null);
      setAmount("10");
      await refresh();
      refetchTx();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const withdrawal = trpc.payments.requestWithdrawal.useMutation({
    onSuccess: async () => {
      toast.success("تم إرسال طلب السحب — ستراجعه الإدارة");
      setWithdrawOpen(false);
      setWAmount("");
      setWDetails("");
      await refresh();
      refetchTx();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  // معالجة العودة من Stripe
  useEffect(() => {
    const sessionId = params.get("stripe_session");
    const cancelled = params.get("stripe_cancelled");
    if (sessionId) {
      confirmStripe
        .mutateAsync({ sessionId })
        .then(async (res) => {
          toast.success(
            res.alreadyCredited
              ? "تمت معالجة هذا الدفع مسبقاً"
              : `✅ أُضيف ${res.amount} توكن إلى رصيدك المدفوع`,
          );
          await refresh();
          refetchTx();
        })
        .catch((e) => toast.error(errMsg(e)))
        .finally(() => setParams({}, { replace: true }));
    } else if (cancelled) {
      toast.info("أُلغيت عملية الدفع");
      setParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  if (!isLoading && !user) {
    navigate("/login");
    return null;
  }

  const free = Number(wallet?.freeBalance ?? 0);
  const paid = Number(wallet?.paidBalance ?? 0);
  const isTeacher = user?.userType === "teacher";

  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    setCompressing(true);
    try {
      const url = await compressImage(f);
      setReceipt(url);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setCompressing(false);
    }
  };

  const handlePay = () => {
    if (!selected) return;
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      toast.error("أدخل مبلغاً صحيحاً");
      return;
    }
    if (selected.type === "stripe") {
      checkout.mutate({ amountUsd: amt });
    } else {
      if (!receipt) {
        toast.error("ارفع صورة الإيصال أولاً");
        return;
      }
      submitReceipt.mutate({ paymentMethodId: selected.id, amount: amt, receiptDataUrl: receipt });
    }
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <h1 className="flex items-center gap-2 text-2xl font-black text-brand-900 dark:text-brand-50">
          <WalletIcon className="h-7 w-7 text-brand-600" />
          المحفظة والرصيد
        </h1>

        {/* البطاقات */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="overflow-hidden rounded-3xl border-0">
            <div className="gradient-olive p-6 text-white">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-bold text-white/90">
                  <Coins className="h-5 w-5" /> الرصيد المجاني
                </span>
                <Badge className="rounded-full bg-white/20 text-white hover:bg-white/20">غير قابل للسحب</Badge>
              </div>
              <p className="mt-3 text-5xl font-black tabular-nums">{free.toFixed(0)}</p>
              <p className="text-sm text-white/80">توكن · لجلسات التسميع الآلي فقط · لا تنتهي صلاحيتها</p>
            </div>
            <CardContent className="p-4 text-xs text-muted-foreground">
              يُخصم من هذا الرصيد أولاً عند كل جلسة تسميع (10/25/50 توكن حسب طول المقطع)
            </CardContent>
          </Card>

          <Card className="overflow-hidden rounded-3xl border-0">
            <div className="gradient-brand p-6 text-white">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-bold text-white/90">
                  <Banknote className="h-5 w-5" /> الرصيد المدفوع
                </span>
                <Badge className="rounded-full bg-white/20 text-white hover:bg-white/20">قابل للسحب</Badge>
              </div>
              <p className="mt-3 text-5xl font-black tabular-nums">{paid.toFixed(2)}$</p>
              <p className="text-sm text-white/80">للحصص مع المعلمين ولشحن التوكن الإضافي</p>
            </div>
            <CardContent className="flex items-center justify-between p-4">
              <span className="text-xs text-muted-foreground">كل 1$ عبر Stripe = 100 توكن مدفوع</span>
              {isTeacher && (
                <Button size="sm" variant="outline" className="gap-1 rounded-full" onClick={() => setWithdrawOpen(true)}>
                  <ArrowUpFromLine className="h-4 w-4" /> طلب سحب
                </Button>
              )}
            </CardContent>
          </Card>
        </div>

        {/* الشحن */}
        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg font-bold">
              <ArrowDownToLine className="h-5 w-5 text-brand-600" />
              شحن الرصيد المدفوع
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="max-w-xs space-y-1.5">
              <Label htmlFor="amount">المبلغ (بالدولار)</Label>
              <Input
                id="amount"
                type="number"
                min={1}
                dir="ltr"
                className="h-12 rounded-xl text-left text-lg font-bold"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(methods ?? []).map((m) => (
                <button
                  key={m.id}
                  onClick={() => { setSelected(m); setReceipt(null); }}
                  className={cn(
                    "rounded-2xl border-2 p-4 text-right transition-all",
                    selected?.id === m.id
                      ? "border-brand-500 bg-brand-50 dark:bg-brand-800/30"
                      : "border-border hover:border-brand-300",
                  )}
                >
                  <span className="flex items-center gap-2 font-bold">
                    {m.type === "stripe" ? <CreditCard className="h-5 w-5 text-brand-600" /> : <Banknote className="h-5 w-5 text-olive-600" />}
                    {m.name}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {PAYMENT_TYPE_LABELS[m.type] ?? m.type} · حد أدنى {Number(m.minAmount).toFixed(0)}$
                    {Number(m.platformFeePercent) > 0 && ` · عمولة ${m.platformFeePercent}%`}
                  </span>
                </button>
              ))}
            </div>

            {selected && selected.type !== "stripe" && (
              <div className="space-y-4 rounded-2xl border border-olive-200 bg-olive-50/60 p-5 dark:border-olive-800 dark:bg-olive-900/20">
                <div className="flex items-start gap-2 text-sm">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-olive-600" />
                  <div>
                    <p className="font-bold">تعليمات الدفع — {selected.name}</p>
                    <p className="mt-1 leading-relaxed">{selected.instructions}</p>
                    {selected.config && (
                      <div className="mt-2 grid gap-1 text-xs">
                        {Object.entries(selected.config).map(([k, v]) => (
                          <p key={k}>
                            <b>{k === "accountNumber" ? "رقم الحساب" : k === "walletNumber" ? "رقم المحفظة" : k === "beneficiary" ? "المستفيد" : k === "branch" ? "الفرع" : k}:</b>{" "}
                            <span dir="ltr" className="font-mono">{v}</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>إيصال الدفع (صورة)</Label>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => pickFile(e.target.files?.[0])}
                  />
                  {receipt ? (
                    <div className="flex items-center gap-3">
                      <img src={receipt} alt="الإيصال" className="h-20 w-20 rounded-xl border object-cover" />
                      <Button variant="outline" size="sm" className="rounded-full" onClick={() => fileRef.current?.click()}>
                        تغيير الصورة
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-24 w-full gap-2 rounded-2xl border-dashed"
                      onClick={() => fileRef.current?.click()}
                      disabled={compressing}
                    >
                      {compressing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
                      {compressing ? "جارٍ ضغط الصورة…" : "اضغط لرفع الإيصال (PNG/JPG/WebP)"}
                    </Button>
                  )}
                </div>
              </div>
            )}

            {selected && selected.type === "stripe" && !stripeCfg?.configured && (
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/20 dark:text-amber-100">
                Stripe غير مُعدّ في الخادم حالياً (STRIPE_SECRET_KEY) — استخدم الكريمي أو جوالي للشحن الفوري.
              </p>
            )}

            <Button
              className="h-12 gap-2 rounded-xl px-8 text-base font-bold"
              disabled={!selected || checkout.isPending || submitReceipt.isPending}
              onClick={handlePay}
            >
              {(checkout.isPending || submitReceipt.isPending) && <Loader2 className="h-5 w-5 animate-spin" />}
              {selected?.type === "stripe"
                ? `متابعة الدفع الآمن (${amount || 0}$)`
                : selected
                  ? "لقد قمت بالدفع — إرسال الإيصال"
                  : "اختر طريقة الدفع"}
            </Button>
          </CardContent>
        </Card>

        {/* المعاملات */}
        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg font-bold">
              <Receipt className="h-5 w-5 text-brand-600" />
              سجل المعاملات
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0 pb-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">النوع</TableHead>
                  <TableHead className="text-right">المبلغ</TableHead>
                  <TableHead className="text-right">الطريقة</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">التاريخ</TableHead>
                  <TableHead className="text-right">الإيصال</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!txRows?.length && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                      لا معاملات بعد
                    </TableCell>
                  </TableRow>
                )}
                {txRows?.map(({ tx, methodName }) => (
                  <TableRow key={tx.id}>
                    <TableCell className="font-bold">{TRANSACTION_TYPE_LABELS[tx.type] ?? tx.type}</TableCell>
                    <TableCell className="tabular-nums" dir="ltr">
                      {tx.type === "withdrawal" || tx.type === "booking_payment" || tx.type === "session_charge" ? "−" : "+"}
                      {Number(tx.amount).toFixed(tx.type === "session_charge" ? 0 : 2)}
                      {tx.type === "session_charge" ? " توكن" : "$"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{methodName ?? "—"}</TableCell>
                    <TableCell>
                      <Badge className={statusColor(tx.status)}>{TRANSACTION_STATUS_LABELS[tx.status] ?? tx.status}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(tx.createdAt).toLocaleString("ar")}
                    </TableCell>
                    <TableCell>
                      {tx.receiptUrl ? (
                        <a href={tx.receiptUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:underline dark:text-brand-300">
                          <ImageIcon className="h-3.5 w-3.5" /> عرض
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* نافذة السحب */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent className="rounded-3xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowUpFromLine className="h-5 w-5 text-brand-600" />
              طلب سحب الأرباح
            </DialogTitle>
            <DialogDescription>
              الرصيد المتاح للسحب: {paid.toFixed(2)}$ — تراجع الإدارة الطلب خلال 24 ساعة
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>المبلغ ($)</Label>
              <Input type="number" dir="ltr" min={5} className="h-12 rounded-xl text-left" value={wAmount} onChange={(e) => setWAmount(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>طريقة الاستلام</Label>
              <div className="grid gap-2">
                {(methods ?? []).filter((m) => m.type !== "stripe").map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setWMethod(m.id)}
                    className={cn(
                      "rounded-xl border-2 p-3 text-right text-sm font-bold",
                      wMethod === m.id ? "border-brand-500 bg-brand-50 dark:bg-brand-800/30" : "border-border",
                    )}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>تفاصيل حسابك (رقم الحساب / المحفظة)</Label>
              <Textarea rows={2} className="rounded-xl" value={wDetails} onChange={(e) => setWDetails(e.target.value)} placeholder="مثال: كريمي 3001234567 باسم…" />
            </div>
            <Button
              className="h-12 w-full rounded-xl font-bold"
              disabled={withdrawal.isPending || !wMethod || !wAmount || !wDetails}
              onClick={() => withdrawal.mutate({ paymentMethodId: wMethod, amount: Number(wAmount), accountDetails: wDetails })}
            >
              {withdrawal.isPending ? "جارٍ الإرسال…" : "إرسال طلب السحب"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
