export type ServiceOrderStatus =
  | 'recebido'
  | 'diagnostico'
  | 'aguardando_aprovacao'
  | 'aguardando_peca'
  | 'em_reparo'
  | 'em_testes'
  | 'pronto'
  | 'entregue'
  | 'cancelada';

export type Priority = 'baixa' | 'normal' | 'alta' | 'urgente';

export type TransactionType = 'receita' | 'despesa';

export type NotificationType = 'info' | 'success' | 'warning' | 'error';

export type TechTicketStatus =
  | 'aberto'
  | 'em_andamento'
  | 'aguardando_resposta'
  | 'resolvido'
  | 'fechado';

export interface Client {
  id: string;
  owner_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  document: string | null;
  address: string | null;
  notes: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Device {
  id: string;
  owner_id: string;
  client_id: string | null;
  type: string;
  brand: string | null;
  model: string | null;
  serial: string | null;
  description: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ServiceOrder {
  id: string;
  owner_id: string;
  number: string;
  client_id: string | null;
  device_id: string | null;
  service_category_id: string | null;
  status: ServiceOrderStatus;
  priority: Priority;
  problem_reported: string | null;
  diagnosis: string | null;
  service_description: string | null;
  labor_cost: number;
  parts_cost: number;
  total_cost: number;
  received_at: string;
  approved_at: string | null;
  completed_at: string | null;
  delivered_at: string | null;
  warranty_months: number;
  warranty_expires_at: string | null;
  accessories_received: string | null;
  device_password: string | null;
  imei: string | null;
  serial_number: string | null;
  budget_approved: boolean;
  budget_approved_at: string | null;
  budget_note: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  parts_auto_cost: number;
  profit_margin: number;
  device_location: string | null;
  created_at: string;
  updated_at: string;
}

export type ReservationStatus = 'reservada' | 'consumida' | 'devolvida' | 'cancelada';

export interface OsPartReservation {
  id: string;
  owner_id: string;
  service_order_id: string;
  inventory_item_id: string;
  quantity: number;
  status: ReservationStatus;
  unit_cost: number;
  reserved_at: string;
  consumed_at: string | null;
  returned_at: string | null;
  cancelled_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OsPartReservationWithItem extends OsPartReservation {
  inventory_item?: Pick<
    InventoryItem,
    | 'id'
    | 'sku'
    | 'name'
    | 'quantity'
    | 'unit_cost'
    | 'location'
    | 'part_condition'
    | 'test_status'
    | 'compatibility'
    | 'loc_deposito'
    | 'loc_armario'
    | 'loc_gaveta'
    | 'loc_prateleira'
    | 'loc_posicao'
    | 'technical_notes'
  > | null;
}

export type PartCondition = 'nova' | 'seminova' | 'usada' | 'recondicionada';
export type TestStatus = 'nao_testada' | 'testada' | 'aguardando_teste' | 'defeituosa';
export type InventoryHistoryAction =
  | 'cadastro'
  | 'edicao'
  | 'entrada'
  | 'saida'
  | 'uso_os'
  | 'descarte';

export interface InventoryItem {
  id: string;
  owner_id: string;
  sku: string;
  name: string;
  category: string | null;
  quantity: number;
  min_stock: number;
  unit_cost: number;
  location: string | null;
  part_condition: PartCondition;
  test_status: TestStatus;
  test_date: string | null;
  tested_by: string | null;
  test_notes: string | null;
  loc_deposito: string | null;
  loc_armario: string | null;
  loc_gaveta: string | null;
  loc_prateleira: string | null;
  loc_posicao: string | null;
  technical_notes: string | null;
  compatibility: string | null;
  label_code: string | null;
  discard_status: string | null;
  discard_reason: string | null;
  discard_observation: string | null;
  discard_responsible: string | null;
  discard_date: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface InventoryHistoryEntry {
  id: string;
  owner_id: string;
  inventory_item_id: string;
  action: InventoryHistoryAction;
  user_id: string | null;
  user_email: string | null;
  description: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export type KnowledgeCategory =
  | 'procedimentos'
  | 'firmwares'
  | 'binarios'
  | 'esquemas_eletricos'
  | 'boardviews'
  | 'documentos'
  | 'videos'
  | 'audios'
  | 'links'
  | 'defeitos_conhecidos'
  | 'ferramentas'
  | 'notas_tecnicas';

export type KnowledgeItemType = 'arquivo' | 'link';

export interface KnowledgeItem {
  id: string;
  owner_id: string;
  title: string;
  category: KnowledgeCategory;
  brand: string | null;
  model: string | null;
  tags: string[] | null;
  description: string | null;
  notes: string | null;
  item_type: KnowledgeItemType;
  file_path: string | null;
  file_url: string | null;
  file_name: string | null;
  file_size: number | null;
  file_type: string | null;
  external_url: string | null;
  is_favorite: boolean;
  deleted_at?: string | null;
  deleted_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeFavorite {
  id: string;
  owner_id: string;
  knowledge_base_id: string;
  created_at: string;
}

export interface Transaction {
  id: string;
  owner_id: string;
  type: TransactionType;
  category: string | null;
  description: string;
  amount: number;
  service_order_id: string | null;
  sale_id: string | null;
  purchase_id: string | null;
  expense_id: string | null;
  revenue_id: string | null;
  payment_method: string | null;
  transaction_date: string;
  deleted_at?: string | null;
  deleted_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  owner_id: string;
  title: string;
  body: string | null;
  type: NotificationType;
  read: boolean;
  link: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  created_at: string;
}

export interface TechTicket {
  id: string;
  owner_id: string;
  number: string;
  subject: string;
  description: string | null;
  status: TechTicketStatus;
  priority: Priority;
  category: string | null;
  assigned_to: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ServiceOrderWithRelations extends ServiceOrder {
  client?: Pick<Client, 'id' | 'name' | 'phone'> | null;
  device?: Pick<Device, 'id' | 'type' | 'brand' | 'model'> | null;
}

export interface ServiceOrderDetail extends ServiceOrder {
  client?: Pick<Client, 'id' | 'name' | 'email' | 'phone'> | null;
  device?: Pick<Device, 'id' | 'type' | 'brand' | 'model' | 'serial'> | null;
}

export type MediaCategory =
  | 'recebimento'
  | 'processo'
  | 'entrega'
  | 'outros'
  | 'antes'
  | 'depois'
  | 'diagnostico'
  | 'video'
  | 'audio'
  | 'outro';
export type MediaType = 'foto' | 'video' | 'audio';

export interface ServiceOrderPhoto {
  id: string;
  owner_id: string;
  service_order_id: string;
  storage_path: string;
  file_url: string | null;
  caption: string | null;
  photo_type: MediaCategory;
  media_type: MediaType;
  file_size: number | null;
  mime_type: string | null;
  created_at: string;
}

export type ChecklistItemStatus = 'funcionando' | 'nao_funcionando' | 'nao_testado';

export interface ServiceOrderChecklist {
  id: string;
  owner_id: string;
  service_order_id: string;
  label: string;
  done: boolean;
  sort_order: number;
  category: string | null;
  item_status: ChecklistItemStatus;
  observation: string | null;
  created_at: string;
  updated_at: string;
}

export interface ServiceOrderHistory {
  id: string;
  owner_id: string;
  service_order_id: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  actor: string | null;
  note: string | null;
  created_at: string;
}

export interface DeviceWithClient extends Device {
  client?: Pick<Client, 'id' | 'name'> | null;
}

export type Role = 'owner' | 'funcionario';

export interface UserProfile {
  id: string;
  user_id: string;
  role: Role;
  full_name: string | null;
  active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  login: string;
  must_change_password: boolean;
}

export interface AuditLog {
  id: string;
  user_id: string | null;
  user_email: string | null;
  action: string;
  module: string;
  description: string | null;
  entity_type: string | null;
  entity_id: string | null;
  ip_address: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface BankData {
  bank?: string;
  agency?: string;
  account?: string;
  pix_key?: string;
  beneficiary?: string;
}

export interface WarrantySettings {
  service_months?: number;
  device_months?: number;
  accessory_months?: number;
  category_overrides?: Record<string, number>;
}

export interface OsTexts {
  warranty_text?: string;
  default_observations?: string;
  responsibility_term?: string;
  lgpd_policy?: string;
  received_message?: string;
  budget_message?: string;
  ready_message?: string;
  delivery_message?: string;
}

export interface PrintSettings {
  show_logo?: boolean;
  show_qrcode?: boolean;
  show_cnpj?: boolean;
  show_address?: boolean;
  show_phone?: boolean;
  custom_header?: string;
  custom_footer?: string;
  paper_size?: 'a4' | 'termica' | 'etiqueta';
}

export interface FinanceSettings {
  monthly_goal?: number;
  yearly_goal?: number;
  default_commission?: number;
  pix_fee?: number;
  debit_fee?: number;
  credit_fee?: number;
  installment_interest?: number;
  enable_pix?: boolean;
  enable_cash?: boolean;
  enable_card?: boolean;
  enable_transfer?: boolean;
  enable_boleto?: boolean;
}

export interface WhatsappTemplates {
  received?: string;
  diagnosis?: string;
  approval?: string;
  awaiting_part?: string;
  service_started?: string;
  service_completed?: string;
  ready?: string;
  delivery?: string;
  warranty?: string;
}

export interface WhatsappSettings {
  primary_number?: string;
  templates?: WhatsappTemplates;
}

export interface PreferencesSettings {
  theme?: 'dark' | 'light' | 'system';
  language?: string;
  timezone?: string;
  currency_format?: string;
  date_format?: string;
  os_start_number?: number;
  sale_start_number?: number;
  label_start_number?: number;
  default_warranty_days?: number;
  default_budget_days?: number;
  default_delivery_days?: number;
  max_contact_attempts?: number;
}

export interface FutureIntegration {
  enabled?: boolean;
  config?: Record<string, unknown>;
}

export interface FutureIntegrations {
  n8n?: FutureIntegration;
  openai?: FutureIntegration;
  whatsapp_business?: FutureIntegration;
  nfse?: FutureIntegration;
  nfce?: FutureIntegration;
  mercado_livre?: FutureIntegration;
  shopee?: FutureIntegration;
  google_drive?: FutureIntegration;
  onedrive?: FutureIntegration;
  dropbox?: FutureIntegration;
}

export interface BackupEntry {
  timestamp?: string;
  type?: 'manual' | 'auto' | 'export' | 'import';
  status?: 'success' | 'failed' | 'pending';
  size?: string;
}

export interface CompanySettings {
  id: string;
  owner_id: string;

  company_name: string;
  fantasy_name: string;
  slogan: string;
  logo_url: string | null;
  signature_url: string | null;
  stamp_url: string | null;
  cnpj: string;
  state_registration: string;
  phone: string;
  whatsapp_number: string;
  email: string;
  website: string;
  instagram: string;
  facebook: string;
  tiktok: string;
  linkedin: string;

  address: string;
  address_number: string;
  district: string;
  city: string;
  state: string;
  zip_code: string;
  latitude: number | null;
  longitude: number | null;

  business_hours: Record<string, unknown>;
  service_days: string[];
  system_colors: Record<string, unknown>;

  bank_data: BankData;
  warranty: WarrantySettings;
  os_texts: OsTexts;
  print: PrintSettings;
  finance: FinanceSettings;
  whatsapp: WhatsappSettings;
  preferences: PreferencesSettings;
  future_integrations: FutureIntegrations;
  backup_history: BackupEntry[];

  updated_by: string | null;
  updated_by_email: string | null;
  created_at: string;
  updated_at: string;
}

export interface SettingsAuditLog {
  id: string;
  owner_id: string;
  user_id: string | null;
  user_email: string | null;
  tab: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

// =========================
// Sprint 6 — Comercial
// =========================

export interface Supplier {
  id: string;
  owner_id: string;
  name: string;
  company: string | null;
  cnpj: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  website: string | null;
  notes: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export type DeviceState = 'novo' | 'seminovo' | 'usado' | 'recondicionado';
export type ConditionGrade = 'excelente' | 'muito_bom' | 'bom' | 'regular';
export type DeviceSaleStatus = 'disponivel' | 'reservado' | 'vendido';

export interface DeviceForSale {
  id: string;
  owner_id: string;
  brand: string | null;
  model: string | null;
  color: string | null;
  imei: string | null;
  serial_number: string | null;
  storage: string | null;
  ram: string | null;
  processor: string | null;
  device_state: DeviceState;
  condition_grade: ConditionGrade;
  supplier_id: string | null;
  purchase_cost: number;
  additional_costs: number;
  suggested_price: number;
  sale_price: number;
  profit: number;
  margin: number;
  warranty_months: number;
  status: DeviceSaleStatus;
  observations: string | null;
  label_code: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeviceChecklistItem {
  id: string;
  owner_id: string;
  device_for_sale_id: string;
  label: string;
  status: 'sim' | 'nao';
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type DevicePhotoCategory =
  | 'frente'
  | 'traseira'
  | 'laterais'
  | 'tela_ligada'
  | 'imei'
  | 'outros';

export interface DevicePhoto {
  id: string;
  owner_id: string;
  device_for_sale_id: string;
  storage_path: string;
  file_url: string | null;
  category: DevicePhotoCategory;
  file_size: number | null;
  mime_type: string | null;
  created_at: string;
}

export type SaleType = 'aparelho' | 'pdv';
export type PaymentMethod =
  | 'dinheiro'
  | 'pix'
  | 'debito'
  | 'credito'
  | 'transferencia'
  | 'boleto';
export type SaleStatus = 'concluida' | 'cancelada';

export interface Sale {
  id: string;
  owner_id: string;
  number: string;
  client_id: string | null;
  device_for_sale_id: string | null;
  sale_type: SaleType;
  payment_method: PaymentMethod | null;
  installments: number;
  discount: number;
  total: number;
  amount_received: number;
  change: number;
  observations: string | null;
  status: SaleStatus;
  sold_at: string;
  sold_by: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SaleItem {
  id: string;
  owner_id: string;
  sale_id: string;
  inventory_item_id: string | null;
  device_for_sale_id: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  created_at: string;
}

export type MovementType = 'entrada' | 'saida';
export type EntryReason =
  | 'compra'
  | 'inventario'
  | 'garantia'
  | 'devolucao'
  | 'transferencia'
  | 'ajuste';
export type ExitReason =
  | 'venda'
  | 'venda_rapida'
  | 'ordem_servico'
  | 'garantia'
  | 'uso_interno'
  | 'descarte'
  | 'peca_defeituosa'
  | 'brinde'
  | 'perda'
  | 'roubo_furto'
  | 'transferencia'
  | 'ajuste';

export interface InventoryMovement {
  id: string;
  owner_id: string;
  inventory_item_id: string;
  movement_type: MovementType;
  entry_reason: EntryReason | null;
  exit_reason: ExitReason | null;
  quantity: number;
  unit_cost: number;
  observation: string | null;
  service_order_id: string | null;
  sale_id: string | null;
  supplier_id: string | null;
  user_id: string | null;
  created_at: string;
}

export interface Purchase {
  id: string;
  owner_id: string;
  supplier_id: string | null;
  invoice_number: string | null;
  freight: number;
  total: number;
  observations: string | null;
  status: 'concluida' | 'cancelada';
  purchased_at: string;
  purchased_by: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PurchaseItem {
  id: string;
  owner_id: string;
  purchase_id: string;
  inventory_item_id: string | null;
  description: string;
  quantity: number;
  unit_cost: number;
  total_price: number;
  created_at: string;
}

// =========================
// Sprint 7 — OS Finalization
// =========================

export type SignatureType = 'cliente' | 'tecnico';

export interface OsSignature {
  id: string;
  owner_id: string;
  service_order_id: string;
  signature_type: SignatureType;
  signature_data: string;
  signed_by: string | null;
  signed_at: string;
  created_at: string;
}

export interface ChecklistTemplate {
  id: string;
  owner_id: string;
  name: string;
  manufacturer: string | null;
  items: string[];
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface BackupRecord {
  id: string;
  owner_id: string;
  backup_type: 'manual' | 'automatico';
  format: 'json';
  file_name: string | null;
  file_size: number | null;
  record_count: number | null;
  status: 'sucesso' | 'falha';
  notes: string | null;
  created_at: string;
}

// =========================
// Sprint 8 — Client Experience
// =========================

export interface OsApproval {
  id: string;
  owner_id: string | null;
  service_order_id: string;
  decision: 'aprovado' | 'rejeitado';
  approved_by_name: string | null;
  signature_data: string | null;
  ip_address: string | null;
  approved_at: string;
  created_at: string;
}

export interface WarrantyReturn {
  id: string;
  owner_id: string;
  service_order_id: string;
  return_reason: string;
  return_date: string;
  resolved_at: string | null;
  resolution_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OsFavorite {
  id: string;
  owner_id: string;
  service_order_id: string;
  created_at: string;
}

export interface OsView {
  id: string;
  service_order_id: string;
  ip_address: string | null;
  user_agent: string | null;
  viewed_at: string;
}

export interface OsAccessLog {
  id: string;
  service_order_id: string | null;
  lookup_method: 'os_number' | 'cpf_phone' | null;
  lookup_value: string | null;
  ip_address: string | null;
  user_agent: string | null;
  success: boolean;
  accessed_at: string;
}

// =========================
// Sprint 9 — ERP Financeiro
// =========================

export type CashRegisterStatus = 'aberto' | 'fechado' | 'cancelado';

export interface CashRegister {
  id: string;
  owner_id: string;
  opening_balance: number;
  closing_balance: number | null;
  total_revenue: number;
  total_expense: number;
  difference: number;
  payment_method_id: string | null;
  status: CashRegisterStatus;
  opened_at: string;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type CashMovementType = 'entrada' | 'saida' | 'sangria' | 'suprimento';

export interface CashMovement {
  id: string;
  owner_id: string;
  cash_register_id: string;
  movement_type: CashMovementType;
  amount: number;
  description: string | null;
  payment_method: string | null;
  created_at: string;
}

export type PaymentStatus = 'pendente' | 'pago' | 'cancelado';

export interface Expense {
  id: string;
  owner_id: string;
  description: string;
  category: string | null;
  amount: number;
  supplier_id: string | null;
  payment_method_id: string | null;
  payment_status: PaymentStatus;
  due_date: string | null;
  paid_at: string | null;
  document_number: string | null;
  installments: number;
  notes: string | null;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Revenue {
  id: string;
  owner_id: string;
  description: string;
  category: string | null;
  amount: number;
  client_id: string | null;
  service_order_id: string | null;
  payment_method_id: string | null;
  payment_status: PaymentStatus;
  due_date: string | null;
  paid_at: string | null;
  document_number: string | null;
  installments: number;
  notes: string | null;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpenseAttachment {
  id: string;
  owner_id: string;
  expense_id: string;
  file_name: string;
  file_url: string | null;
  storage_path: string | null;
  file_size: number | null;
  mime_type: string | null;
  created_at: string;
}

export type CommissionType = 'fixa' | 'percentual' | 'variavel';
export type CommissionStatus = 'pendente' | 'paga' | 'cancelada';

export interface Commission {
  id: string;
  owner_id: string;
  user_email: string;
  commission_type: CommissionType;
  commission_value: number;
  service_order_id: string | null;
  sale_id: string | null;
  amount: number;
  status: CommissionStatus;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export type GoalType = 'diaria' | 'semanal' | 'mensal' | 'anual';

export interface Goal {
  id: string;
  owner_id: string;
  goal_type: GoalType;
  target_amount: number;
  target_count: number | null;
  period_start: string;
  period_end: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}
