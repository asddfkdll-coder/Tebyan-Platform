import { trpc } from "@/providers/trpc";

export function useAuth() {
  const me = trpc.auth.me.useQuery(undefined, {
    staleTime: 30_000,
    retry: false,
  });
  const utils = trpc.useUtils();
  const logout = trpc.auth.logout.useMutation({
    onSuccess: () => {
      utils.auth.me.setData(undefined, { user: null });
      utils.invalidate();
    },
  });

  return {
    user: me.data?.user ?? null,
    wallet: me.data?.wallet ?? null,
    isLoading: me.isLoading,
    isAuthenticated: Boolean(me.data?.user),
    logout: logout.mutateAsync,
    refresh: () => utils.auth.me.invalidate(),
  };
}

export function useAdminAuth() {
  const me = trpc.adminAuth.me.useQuery(undefined, {
    staleTime: 30_000,
    retry: false,
  });
  const utils = trpc.useUtils();
  const logout = trpc.adminAuth.logout.useMutation({
    onSuccess: () => {
      utils.adminAuth.me.setData(undefined, { admin: null });
      utils.invalidate();
    },
  });

  return {
    admin: me.data?.admin ?? null,
    isLoading: me.isLoading,
    isAuthenticated: Boolean(me.data?.admin),
    logout: logout.mutateAsync,
    refresh: () => utils.adminAuth.me.invalidate(),
  };
}
