import type { Role } from '@/lib/types';

export const OWNER_ONLY_ROUTES = [
  '/financeiro',
  '/relatorios',
  '/executivo',
  '/configuracoes',
  '/usuarios',
];

export const OWNER_ONLY_ACTIONS = [
  'delete',
  'alter_cost',
  'view_profit',
];

export function canAccessRoute(
  role: Role | null | undefined,
  pathname: string
): boolean {
  if (!role) return false;
  if (role === 'owner') return true;
  return !OWNER_ONLY_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(route + '/')
  );
}

export function isOwnerOnlyRoute(pathname: string): boolean {
  return OWNER_ONLY_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(route + '/')
  );
}
