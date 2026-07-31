'use client';

import { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { Building2, Upload, MapPin, Clock, Globe, ImageIcon, Loader2 } from 'lucide-react';
import type { CompanySettings } from '@/lib/types';
import { supabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { Checkbox } from '@/components/ui/checkbox';

interface CompanyTabProps {
  settings: CompanySettings;
  onSave: (
    updates: Partial<CompanySettings>,
    tab: string
  ) => Promise<{ error: string | null }>;
}

const WEEKDAYS = [
  { value: 'seg', label: 'Seg' },
  { value: 'ter', label: 'Ter' },
  { value: 'qua', label: 'Qua' },
  { value: 'qui', label: 'Qui' },
  { value: 'sex', label: 'Sex' },
  { value: 'sab', label: 'Sáb' },
  { value: 'dom', label: 'Dom' },
];

export function CompanyTab({ settings, onSave }: CompanyTabProps) {
  const [form, setForm] = useState({
    company_name: settings.company_name,
    fantasy_name: settings.fantasy_name,
    slogan: settings.slogan,
    cnpj: settings.cnpj,
    state_registration: settings.state_registration,
    phone: settings.phone,
    whatsapp_number: settings.whatsapp_number,
    email: settings.email,
    website: settings.website,
    instagram: settings.instagram,
    facebook: settings.facebook,
    tiktok: settings.tiktok,
    linkedin: settings.linkedin,
    address: settings.address,
    address_number: settings.address_number,
    district: settings.district,
    city: settings.city,
    state: settings.state,
    zip_code: settings.zip_code,
    latitude: settings.latitude ? String(settings.latitude) : '',
    longitude: settings.longitude ? String(settings.longitude) : '',
    logo_url: settings.logo_url ?? '',
    signature_url: settings.signature_url ?? '',
    stamp_url: settings.stamp_url ?? '',
    service_days: settings.service_days ?? [],
    open_time: (settings.business_hours as Record<string, string>)?.open_time ?? '',
    close_time: (settings.business_hours as Record<string, string>)?.close_time ?? '',
  });

  useEffect(() => {
    setForm({
      company_name: settings.company_name,
      fantasy_name: settings.fantasy_name,
      slogan: settings.slogan,
      cnpj: settings.cnpj,
      state_registration: settings.state_registration,
      phone: settings.phone,
      whatsapp_number: settings.whatsapp_number,
      email: settings.email,
      website: settings.website,
      instagram: settings.instagram,
      facebook: settings.facebook,
      tiktok: settings.tiktok,
      linkedin: settings.linkedin,
      address: settings.address,
      address_number: settings.address_number,
      district: settings.district,
      city: settings.city,
      state: settings.state,
      zip_code: settings.zip_code,
      latitude: settings.latitude ? String(settings.latitude) : '',
      longitude: settings.longitude ? String(settings.longitude) : '',
      logo_url: settings.logo_url ?? '',
      signature_url: settings.signature_url ?? '',
      stamp_url: settings.stamp_url ?? '',
      service_days: settings.service_days ?? [],
      open_time: (settings.business_hours as Record<string, string>)?.open_time ?? '',
      close_time: (settings.business_hours as Record<string, string>)?.close_time ?? '',
    });
  }, [settings]);

  function toggleDay(day: string) {
    setForm((prev) => ({
      ...prev,
      service_days: prev.service_days.includes(day)
        ? prev.service_days.filter((d) => d !== day)
        : [...prev.service_days, day],
    }));
  }

  async function handleSave() {
    const { error } = await onSave(
      {
        company_name: form.company_name,
        fantasy_name: form.fantasy_name,
        slogan: form.slogan,
        cnpj: form.cnpj,
        state_registration: form.state_registration,
        phone: form.phone,
        whatsapp_number: form.whatsapp_number,
        email: form.email,
        website: form.website,
        instagram: form.instagram,
        facebook: form.facebook,
        tiktok: form.tiktok,
        linkedin: form.linkedin,
        address: form.address,
        address_number: form.address_number,
        district: form.district,
        city: form.city,
        state: form.state,
        zip_code: form.zip_code,
        latitude: form.latitude ? Number(form.latitude) : null,
        longitude: form.longitude ? Number(form.longitude) : null,
        logo_url: form.logo_url || null,
        signature_url: form.signature_url || null,
        stamp_url: form.stamp_url || null,
        service_days: form.service_days,
        business_hours: { open_time: form.open_time, close_time: form.close_time },
      },
      'empresa'
    );
    if (error) {
      toast.error('Erro ao salvar', { description: error });
    } else {
      toast.success('Dados da empresa salvos');
    }
  }

  return (
    <div className="space-y-4">
      {/* Identity */}
      <Card className="border-border/60 bg-card/40">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            <CardTitle className="text-base">Identidade da Empresa</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Logo / Signature / Stamp uploads */}
          <div className="grid gap-4 sm:grid-cols-3">
            <UploadField
              label="Logo da Empresa"
              value={form.logo_url}
              onChange={(v) => setForm({ ...form, logo_url: v })}
              placeholder="URL do logo"
            />
            <UploadField
              label="Assinatura Digital"
              value={form.signature_url}
              onChange={(v) => setForm({ ...form, signature_url: v })}
              placeholder="URL da assinatura"
            />
            <UploadField
              label="Carimbo"
              value={form.stamp_url}
              onChange={(v) => setForm({ ...form, stamp_url: v })}
              placeholder="URL do carimbo"
            />
          </div>

          <Separator />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome da empresa" value={form.company_name} onChange={(v) => setForm({ ...form, company_name: v })} />
            <Field label="Nome fantasia" value={form.fantasy_name} onChange={(v) => setForm({ ...form, fantasy_name: v })} />
          </div>
          <Field label="Slogan" value={form.slogan} onChange={(v) => setForm({ ...form, slogan: v })} placeholder="Ex: Tecnologia que conecta pessoas" />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="CNPJ" value={form.cnpj} onChange={(v) => setForm({ ...form, cnpj: v })} placeholder="00.000.000/0000-00" />
            <Field label="Inscrição Estadual" value={form.state_registration} onChange={(v) => setForm({ ...form, state_registration: v })} />
          </div>
        </CardContent>
      </Card>

      {/* Contact */}
      <Card className="border-border/60 bg-card/40">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-primary" />
            <CardTitle className="text-base">Contato e Redes Sociais</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Telefone" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} placeholder="(00) 0000-0000" />
            <Field label="WhatsApp" value={form.whatsapp_number} onChange={(v) => setForm({ ...form, whatsapp_number: v })} placeholder="(00) 00000-0000" />
            <Field label="E-mail" value={form.email} onChange={(v) => setForm({ ...form, email: v })} placeholder="contato@empresa.com" />
            <Field label="Site" value={form.website} onChange={(v) => setForm({ ...form, website: v })} placeholder="www.empresa.com" />
            <Field label="Instagram" value={form.instagram} onChange={(v) => setForm({ ...form, instagram: v })} placeholder="@empresa" />
            <Field label="Facebook" value={form.facebook} onChange={(v) => setForm({ ...form, facebook: v })} placeholder="/empresa" />
            <Field label="TikTok" value={form.tiktok} onChange={(v) => setForm({ ...form, tiktok: v })} placeholder="@empresa" />
            <Field label="LinkedIn" value={form.linkedin} onChange={(v) => setForm({ ...form, linkedin: v })} placeholder="/company/empresa" />
          </div>
        </CardContent>
      </Card>

      {/* Address */}
      <Card className="border-border/60 bg-card/40">
        <CardHeader>
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            <CardTitle className="text-base">Endereço</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Field label="Logradouro" value={form.address} onChange={(v) => setForm({ ...form, address: v })} placeholder="Rua, avenida..." />
            </div>
            <Field label="Número" value={form.address_number} onChange={(v) => setForm({ ...form, address_number: v })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Bairro" value={form.district} onChange={(v) => setForm({ ...form, district: v })} />
            <Field label="Cidade" value={form.city} onChange={(v) => setForm({ ...form, city: v })} />
            <Field label="Estado" value={form.state} onChange={(v) => setForm({ ...form, state: v })} placeholder="UF" maxLength={2} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="CEP" value={form.zip_code} onChange={(v) => setForm({ ...form, zip_code: v })} placeholder="00000-000" />
            <Field label="Latitude" value={form.latitude} onChange={(v) => setForm({ ...form, latitude: v })} placeholder="-23.5505" />
            <Field label="Longitude" value={form.longitude} onChange={(v) => setForm({ ...form, longitude: v })} placeholder="-46.6333" />
          </div>
        </CardContent>
      </Card>

      {/* Business hours */}
      <Card className="border-border/60 bg-card/40">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            <CardTitle className="text-base">Horário de Funcionamento</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-4">
            {WEEKDAYS.map((day) => (
              <label
                key={day.value}
                className="flex cursor-pointer items-center gap-2 text-sm"
              >
                <Checkbox
                  checked={form.service_days.includes(day.value)}
                  onCheckedChange={() => toggleDay(day.value)}
                />
                {day.label}
              </label>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Abertura" value={form.open_time} onChange={(v) => setForm({ ...form, open_time: v })} placeholder="08:00" />
            <Field label="Fechamento" value={form.close_time} onChange={(v) => setForm({ ...form, close_time: v })} placeholder="18:00" />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} className="gap-2">
          Salvar Empresa
        </Button>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  maxLength?: number;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-xs">{label}</Label>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        className="h-9"
      />
    </div>
  );
}

function UploadField({
  label,
  value,
  onChange,
  placeholder,
  bucket = 'company-logos',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  bucket?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const ext = file.name.split('.').pop() ?? 'png';
      const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from(bucket)
        .upload(path, file, { cacheControl: '3600', upsert: false });
      if (upErr) {
        toast.error('Erro no upload', { description: upErr.message });
        return;
      }
      const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(path);
      onChange(urlData.publicUrl);
      toast.success(`${label} carregado`);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <Label className="text-xs">{label}</Label>
      {value ? (
        <div className="flex h-20 items-center justify-center rounded-lg border border-border/60 bg-muted/20">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt={label}
            className="max-h-full max-w-full rounded object-contain"
          />
        </div>
      ) : (
        <div className="flex h-20 items-center justify-center rounded-lg border border-dashed border-border/60 bg-muted/10">
          <ImageIcon className="h-6 w-6 text-muted-foreground/40" />
        </div>
      )}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
        >
          {uploading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="h-3.5 w-3.5" />
          )}
          Selecionar
        </Button>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-xs text-destructive"
            onClick={() => onChange('')}
          >
            Remover
          </Button>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />
    </div>
  );
}
