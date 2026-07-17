import { useState, type FormEvent } from "react";
import { CreditCard, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AdminLayout } from "./AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { trpc } from "@/providers/trpc";
import { PAYMENT_TYPE_LABELS } from "@contracts/types";
import { errMsg } from "@/lib/errors";

type MethodRow = {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
  instructions: string | null;
  config: Record<string, string> | null;
  platformFeePercent: string;
  minAmount: string;
  maxAmount: string | null;
  sortOrder: number;
  txCount: number;
  txTotal: number;
};

const METHOD_TYPES = ["stripe", "krem", "jawali", "bank_transfer", "mobile_wallet", "cash", "custom"] as const;

function MethodForm({
  open,
  onClose,
  editing,
}: {
  open: boolean;
  onClose: () => void;
  editing: MethodRow | null;
}) {
  const utils = trpc.useUtils();
  const [name, setName] = useState(editing?.name ?? "");
  const [type, setType] = useState<(typeof METHOD_TYPES)[number]>((editing?.type as typeof METHOD_TYPES[number]) ?? "bank_transfer");
  const [instructions, setInstructions] = useState(editing?.instructions ?? "");
  const [fee, setFee] = useState(editing ? String(Number(editing.platformFeePercent)) : "0");
  const [minAmount, setMinAmount] = useState(editing ? String(Number(editing.minAmount)) : "0");
  const [maxAmount, setMaxAmount] = useState(editing?.maxAmount ? String(Number(editing.maxAmount)) : "");
  const [sortOrder, setSortOrder] = useState(editing ? String(editing.sortOrder) : "0");
  const [accountNumber, setAccountNumber] = useState(editing?.config?.accountNumber ?? editing?.config?.walletNumber ?? "");
  const [beneficiary, setBeneficiary] = useState(editing?.config?.beneficiary ?? "");
  const [extra, setExtra] = useState(editing?.config?.branch ?? "");

  const create = trpc.admin.createPaymentMethod.useMutation({
    onSuccess: () => {
      utils.admin.listPaymentMethods.invalidate();
      toast.success("أُضيفت طريقة الدفع وأصبحت متاحة للمستخدمين فوراً");
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const update = trpc.admin.updatePaymentMethod.useMutation({
    onSuccess: () => {
      utils.admin.listPaymentMethods.invalidate();
      toast.success("تم تحديث طريقة الدفع");
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const config: Record<string, string> = {};
    if (accountNumber) config[type === "jawali" || type === "mobile_wallet" ? "walletNumber" : "accountNumber"] = accountNumber;
    if (beneficiary) config.beneficiary = beneficiary;
    if (extra) config.branch = extra;

    if (editing) {
      update.mutate({
        id: editing.id,
        name,
        instructions: instructions || null,
        config: Object.keys(config).length ? config : null,
        platformFeePercent: Number(fee) || 0,
        minAmount: Number(minAmount) || 0,
        maxAmount: maxAmount ? Number(maxAmount) : null,
        sortOrder: Number(sortOrder) || 0,
      });
    } else {
      create.mutate({
        name,
        type,
        instructions: instructions || undefined,
        config: Object.keys(config).length ? config : undefined,
        platformFeePercent: Number(fee) || 0,
        minAmount: Number(minAmount) || 0,
        maxAmount: maxAmount ? Number(maxAmount) : null,
        sortOrder: Number(sortOrder) || 0,
      });
    }
  };

  const pending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-brand-600" />
            {editing ? "تعديل طريقة دفع" : "إضافة طريقة دفع جديدة"}
          </DialogTitle>
          <DialogDescription>تظهر الطريقة للمستخدمين فور إضافتها وتفعيلها</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>اسم الطريقة</Label>
              <Input required className="rounded-xl" placeholder="مثال: بنك الكريمي — فرع صنعاء" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>النوع</Label>
              <Select value={type} onValueChange={(v) => setType(v as typeof type)} disabled={Boolean(editing)}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {METHOD_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{PAYMENT_TYPE_LABELS[t]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>تعليمات الدفع للمستخدم</Label>
            <Textarea rows={3} className="rounded-xl" placeholder="إلى أين يحوّل المستخدم، وماذا يفعل بعدها…" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>رقم الحساب/المحفظة</Label>
              <Input dir="ltr" className="rounded-xl text-left" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>اسم المستفيد</Label>
              <Input className="rounded-xl" value={beneficiary} onChange={(e) => setBeneficiary(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>الفرع/ملاحظة</Label>
              <Input className="rounded-xl" value={extra} onChange={(e) => setExtra(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-4 grid-cols-2 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label>عمولة %</Label>
              <Input type="number" step="0.1" min={0} max={100} dir="ltr" className="rounded-xl text-left" value={fee} onChange={(e) => setFee(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>الحد الأدنى $</Label>
              <Input type="number" min={0} dir="ltr" className="rounded-xl text-left" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>الحد الأقصى $</Label>
              <Input type="number" min={0} dir="ltr" className="rounded-xl text-left" placeholder="بلا حد" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>الترتيب</Label>
              <Input type="number" dir="ltr" className="rounded-xl text-left" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
            </div>
          </div>

          <Button type="submit" className="h-12 w-full rounded-xl font-bold" disabled={pending}>
            {pending ? "جارٍ الحفظ…" : editing ? "حفظ التعديلات" : "إضافة الطريقة"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminPayments() {
  const utils = trpc.useUtils();
  const { data: methods, isLoading } = trpc.admin.listPaymentMethods.useQuery();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MethodRow | null>(null);
  const [deleting, setDeleting] = useState<MethodRow | null>(null);

  const toggle = trpc.admin.togglePaymentMethod.useMutation({
    onSuccess: () => {
      utils.admin.listPaymentMethods.invalidate();
      toast.success("تم التحديث");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = trpc.admin.deletePaymentMethod.useMutation({
    onSuccess: () => {
      utils.admin.listPaymentMethods.invalidate();
      setDeleting(null);
      toast.success("حُذفت الطريقة");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <AdminLayout>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-black text-brand-900 dark:text-brand-50">إدارة طرق الدفع</h1>
          <Button className="gap-2 rounded-xl font-bold" onClick={() => { setEditing(null); setFormOpen(true); }}>
            <Plus className="h-4 w-4" /> إضافة طريقة دفع
          </Button>
        </div>

        <Card className="rounded-2xl">
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">الاسم</TableHead>
                  <TableHead className="text-right">النوع</TableHead>
                  <TableHead className="text-right">عمولة %</TableHead>
                  <TableHead className="text-right">الحدود</TableHead>
                  <TableHead className="text-right">المعاملات</TableHead>
                  <TableHead className="text-right">الإجمالي</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">إجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={8} className="py-10 text-center">جارٍ التحميل…</TableCell>
                  </TableRow>
                )}
                {methods?.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-bold">{m.name}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{PAYMENT_TYPE_LABELS[m.type] ?? m.type}</Badge>
                    </TableCell>
                    <TableCell className="tabular-nums">{Number(m.platformFeePercent)}%</TableCell>
                    <TableCell className="text-xs tabular-nums" dir="ltr">
                      {Number(m.minAmount).toFixed(0)}$ — {m.maxAmount ? `${Number(m.maxAmount).toFixed(0)}$` : "∞"}
                    </TableCell>
                    <TableCell className="tabular-nums">{m.txCount}</TableCell>
                    <TableCell className="tabular-nums" dir="ltr">{m.txTotal.toFixed(2)}$</TableCell>
                    <TableCell>
                      {m.isActive ? (
                        <Badge className="bg-olive-100 text-olive-800 hover:bg-olive-100 dark:bg-olive-800/40 dark:text-olive-100">مفعّلة</Badge>
                      ) : (
                        <Badge variant="outline">معطّلة</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" className="h-8 w-8 rounded-full" title="تعديل" onClick={() => { setEditing(m); setFormOpen(true); }}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8 rounded-full" title={m.isActive ? "تعطيل" : "تفعيل"} onClick={() => toggle.mutate({ id: m.id, isActive: !m.isActive })}>
                          <Power className={`h-4 w-4 ${m.isActive ? "text-olive-600" : "text-muted-foreground"}`} />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8 rounded-full text-red-600" title="حذف" onClick={() => setDeleting(m)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {formOpen && <MethodForm open={formOpen} onClose={() => setFormOpen(false)} editing={editing} />}

      <AlertDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>حذف «{deleting?.name}»؟</AlertDialogTitle>
            <AlertDialogDescription>
              لا يمكن حذف طريقة لها معاملات مسجلة ({deleting?.txCount ?? 0} معاملة هنا) — في هذه الحالة عطّلها بدلاً من ذلك.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">إلغاء</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-red-600 hover:bg-red-700"
              onClick={() => deleting && del.mutate({ id: deleting.id })}
            >
              حذف نهائي
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
