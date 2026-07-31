'use client';

import { useState, useCallback, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import { useAuth } from '@/lib/context/auth-context';
import type { CompanySettings } from '@/lib/types';

export function useSettings() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('company_settings')
      .select('*')
      .maybeSingle();

    if (error && error.code !== 'PGRST116') {
      console.error('Erro ao carregar configurações:', error.message);
    }

    if (data) {
      setSettings(data as CompanySettings);
    } else {
      const { data: newSettings, error } = await supabase
        .from('company_settings')
        .insert({
          company_name: '',
          warranty: { service_months: 3, device_months: 90, accessory_months: 30 },
          os_texts: {},
          print: {
            show_logo: true,
            show_qrcode: true,
            show_cnpj: true,
            show_address: true,
            show_phone: true,
            paper_size: 'a4',
          },
          finance: {
            enable_pix: true,
            enable_cash: true,
            enable_card: true,
            enable_transfer: true,
            enable_boleto: false,
          },
          preferences: {
            theme: 'dark',
            language: 'pt-BR',
            timezone: 'America/Sao_Paulo',
            currency_format: 'BRL',
            date_format: 'dd/MM/yyyy',
            default_warranty_days: 90,
            default_budget_days: 7,
            default_delivery_days: 3,
            max_contact_attempts: 3,
          },
        })
        .select('*')
        .maybeSingle();

      if (!error && newSettings) {
        setSettings(newSettings as CompanySettings);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = useCallback(
    async (updates: Partial<CompanySettings>, tab: string) => {
      setSaving(true);
      const oldData = settings;

      const { error } = await supabase
        .from('company_settings')
        .update({
          ...updates,
          updated_by: user?.id ?? null,
          updated_by_email: user?.email ?? null,
        })
        .eq('owner_id', user?.id ?? '');

      if (error) {
        setSaving(false);
        return { error: error.message };
      }

      // Log audit for each changed field
      if (oldData) {
        const auditEntries: {
          tab: string;
          field: string;
          old_value: string | null;
          new_value: string | null;
        }[] = [];
        for (const [key, newVal] of Object.entries(updates)) {
          const oldVal = (oldData as unknown as Record<string, unknown>)[key];
          const oldStr = oldVal ? JSON.stringify(oldVal) : null;
          const newStr = newVal ? JSON.stringify(newVal) : null;
          if (oldStr !== newStr) {
            auditEntries.push({
              tab,
              field: key,
              old_value: oldStr,
              new_value: newStr,
            });
          }
        }
        if (auditEntries.length > 0) {
          await supabase.from('settings_audit_log').insert(
            auditEntries.map((entry) => ({
              ...entry,
              user_id: user?.id ?? null,
              user_email: user?.email ?? null,
            }))
          );
        }
      }

      setSettings((prev) => (prev ? { ...prev, ...updates } : prev));
      setSaving(false);
      return { error: null };
    },
    [settings, user]
  );

  return { settings, loading, saving, save, reload: load };
}
