import { useState } from "react";
import { CheckCircle2, ImageIcon, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AdminLayout } from "./AdminLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  TRANSACTION_STATUS_LABELS,
  TRANSACTION_TYPE_LABELS,
} from "@contracts/types";
import { errMsg } from "@/lib/errors";

type TxRow = {
  tx: {
    id: string;
    type: string;
    amount: string;
    status: string;
    receiptUrl: string | null;
    createdAt: Date;
    metadata: Record<string, unknown> | null;
  };
  fullName: string | null;
  email: string;
  methodName: string | null;
};

export default function AdminTransactions() {
  const [status, setStatus] = useState<"all" | "pending" | "completed" | "failed" | "cancelled" | "pending_verification">("pending_verification");
  const [receiptView, setReceiptView] = useState<TxRow | null>(null);
  const utils = trpc.useUtils();

  const { data: rows, isLoading } = trpc.admin.listTransactions.useQuery({ status, type: "all" });
  const verify = trpc.admin.verifyReceipt.useMutation({
    onSuccess: () => {
      utils.admin.listTransactions.invalidate();
      utils.admin.stats.invalidate();
      setReceiptView(null);
      toast.success("تم تحديث المعاملة");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const processWithdrawal = trpc.admin.processWithdrawal.useMutation({
    onSuccess: () => {
      utils.admin.listTransactions.invalidate();
      utils.admin.stats.invalidate();
      toast.success("تمت معالجة السحب");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <AdminLayout>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-black text-brand-900 dark:text-brand-50">المعاملات المالية</h1>
          <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
            <SelectTrigger className="w-48 rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pending_verification">بانتظار التحقق</SelectItem>
              <SelectItem value="pending">قيد الانتظار</SelectItem>
              <SelectItem value="completed">مكتملة</SelectItem>
              <SelectItem value="failed">فاشلة/مرفوضة</SelectItem>
              <SelectItem value="cancelled">ملغاة</SelectItem>
              <SelectItem value="all">الكل</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Card className="rounded-2xl">
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">المستخدم</TableHead>
                  <TableHead className="text-right">النوع</TableHead>
                  <TableHead className="text-right">المبلغ</TableHead>
                  <TableHead className="text-right">الطريقة</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">التاريخ</TableHead>
                  <TableHead className="text-right">إجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center">جارٍ التحميل…</TableCell>
                  </TableRow>
                )}
                {!isLoading && !rows?.length && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">لا معاملات</TableCell>
                  </TableRow>
                )}
                {rows?.map((row) => (
                  <TableRow key={row.tx.id}>
                    <TableCell>
                      <p className="text-sm font-bold">{row.fullName ?? "—"}</p>
                      <p className="text-[11px] text-muted-foreground" dir="ltr">{row.email}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{TRANSACTION_TYPE_LABELS[row.tx.type] ?? row.tx.type}</Badge>
                    </TableCell>
                    <TableCell className="font-bold tabular-nums" dir="ltr">
                      {Number(row.tx.amount).toFixed(2)}$
                    </TableCell>
                    <TableCell className="text-sm">{row.methodName ?? "—"}</TableCell>
                    <TableCell>
                      <Badge
                        className={
                          row.tx.status === "completed"
                            ? "bg-olive-100 text-olive-800 hover:bg-olive-100 dark:bg-olive-800/40 dark:text-olive-100"
                            : row.tx.status === "pending_verification"
                              ? "bg-amber-100 text-amber-800 hover:bg-amber-100"
                              : row.tx.status === "pending"
                                ? "bg-brand-100 text-brand-800 hover:bg-brand-100 dark:bg-brand-800/40 dark:text-brand-100"
                                : "bg-red-100 text-red-800 hover:bg-red-100"
                        }
                      >
                        {TRANSACTION_STATUS_LABELS[row.tx.status] ?? row.tx.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(row.tx.createdAt).toLocaleString("ar")}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {row.tx.status === "pending_verification" && row.tx.receiptUrl && (
                          <Button size="sm" variant="outline" className="gap-1 rounded-full" onClick={() => setReceiptView(row)}>
                            <ImageIcon className="h-3.5 w-3.5" /> مراجعة الإيصال
                          </Button>
                        )}
                        {row.tx.type === "withdrawal" && row.tx.status === "pending" && (
                          <>
                            <Button
                              size="sm"
                              className="gap-1 rounded-full"
                              onClick={() => processWithdrawal.mutate({ transactionId: row.tx.id, decision: "completed" })}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> تنفيذ
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1 rounded-full text-red-600"
                              onClick={() => processWithdrawal.mutate({ transactionId: row.tx.id, decision: "failed" })}
                            >
                              <XCircle className="h-3.5 w-3.5" /> رفض وإرجاع
                            </Button>
                          </>
                        )}
                        {row.tx.type === "withdrawal" && row.tx.metadata?.accountDetails ? (
                          <p className="w-full text-[11px] text-muted-foreground">
                            إلى: {String(row.tx.metadata.accountDetails)}
                          </p>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* مراجعة الإيصال */}
      <Dialog open={Boolean(receiptView)} onOpenChange={(o) => !o && setReceiptView(null)}>
        <DialogContent className="rounded-3xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>مراجعة إيصال الدفع</DialogTitle>
          </DialogHeader>
          {receiptView && (
            <div className="space-y-4">
              <div className="rounded-xl bg-muted p-3 text-sm">
                <p><b>{receiptView.fullName}</b> — {receiptView.methodName}</p>
                <p>المبلغ المطلوب اعتماده: <b dir="ltr">{Number(receiptView.tx.amount).toFixed(2)}$</b></p>
              </div>
              <img
                src={receiptView.tx.receiptUrl ?? ""}
                alt="إيصال الدفع"
                className="max-h-80 w-full rounded-xl border object-contain"
              />
              <div className="flex gap-3">
                <Button
                  className="h-11 flex-1 gap-1 rounded-xl font-bold"
                  onClick={() => verify.mutate({ transactionId: receiptView.tx.id, decision: "completed" })}
                  disabled={verify.isPending}
                >
                  <CheckCircle2 className="h-4 w-4" /> قبول وإيداع الرصيد
                </Button>
                <Button
                  variant="outline"
                  className="h-11 flex-1 gap-1 rounded-xl font-bold text-red-600"
                  onClick={() => verify.mutate({ transactionId: receiptView.tx.id, decision: "failed" })}
                  disabled={verify.isPending}
                >
                  <XCircle className="h-4 w-4" /> رفض الإيصال
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
