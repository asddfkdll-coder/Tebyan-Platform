import { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router";
import { Toaster } from "sonner";
import Home from "./pages/Home";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import AdminLogin from "./pages/admin/AdminLogin";
import { Logo } from "@/components/Logo";

const Onboarding = lazy(() => import("./pages/Onboarding"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Recite = lazy(() => import("./pages/Recite"));
const Teachers = lazy(() => import("./pages/Teachers"));
const Wallet = lazy(() => import("./pages/Wallet"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminUsers = lazy(() => import("./pages/admin/AdminUsers"));
const AdminTeachers = lazy(() => import("./pages/admin/AdminTeachers"));
const AdminTransactions = lazy(() => import("./pages/admin/AdminTransactions"));
const AdminPayments = lazy(() => import("./pages/admin/AdminPayments"));
const AdminContent = lazy(() => import("./pages/admin/AdminContent"));

function PageLoader() {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-4 bg-background">
      <Logo size="lg" to={null} />
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
    </div>
  );
}

function NotFound() {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <Logo size="lg" to={null} />
      <h1 className="text-4xl font-black text-brand-900 dark:text-brand-50">404</h1>
      <p className="text-muted-foreground">الصفحة التي تبحث عنها غير موجودة</p>
      <a href="/" className="font-bold text-brand-600 hover:underline dark:text-brand-300">
        العودة للرئيسية
      </a>
    </div>
  );
}

export default function App() {
  return (
    <>
      <Toaster position="top-center" richColors dir="rtl" />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/recite" element={<Recite />} />
          <Route path="/teachers" element={<Teachers />} />
          <Route path="/wallet" element={<Wallet />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/users" element={<AdminUsers />} />
          <Route path="/admin/teachers" element={<AdminTeachers />} />
          <Route path="/admin/transactions" element={<AdminTransactions />} />
          <Route path="/admin/payments" element={<AdminPayments />} />
          <Route path="/admin/content" element={<AdminContent />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  );
}
