export type VerificationStatus =
  | 'pending'
  | 'community_confirmed'
  | 'verified'
  | 'flagged'
  | 'rejected';

export type PriceSource = 'community' | 'official' | 'demo';

export type UnitType = 'kg' | 'g' | 'l' | 'ml' | 'unidad' | 'pack';
export type NormalizedUnit = 'kg' | 'l' | 'unidad';
export type UserRole = 'user' | 'moderator' | 'admin';

export type ReputationTier =
  | 'Usuario nuevo'
  | 'Colaborador'
  | 'Colaborador confiable'
  | 'Verificador comunitario';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  avatar_url?: string | null;
  location: string;
  reputation: number;
  role: UserRole;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string;
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  description?: string | null;
  barcode?: string | null;
  category_id: string;
  image_url?: string | null;
  unit_type: UnitType;
  quantity: number;
  normalized_unit: NormalizedUnit;
  is_demo: boolean;
  created_at: string;
}

export interface Store {
  id: string;
  name: string;
  logo_url?: string | null;
  address: string;
  city: string;
  category: string;
  hours?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  phone?: string | null;
  is_demo: boolean;
  created_at: string;
}

export interface PriceEntry {
  id: string;
  product_id: string;
  store_id: string;
  user_id?: string | null;
  author_name?: string;
  author_reputation?: number;
  price: number;
  image_url?: string | null;
  notes?: string | null;
  reported_at: string;
  verification_status: VerificationStatus;
  source: PriceSource;
  confirmations_valid?: number;
  confirmations_invalid?: number;
  created_at: string;
}

export interface Offer {
  id: string;
  product_id: string;
  store_id: string;
  previous_price?: number | null;
  current_price: number;
  discount_percentage?: number | null;
  valid_until?: string | null;
  source: 'community' | 'verified' | 'demo';
  created_at: string;
}

export interface ShoppingListItem {
  id: string;
  shopping_list_id: string;
  product_id: string;
  quantity: number;
  notes?: string | null;
  purchased: boolean;
}

export interface ShoppingList {
  id: string;
  user_id: string;
  name: string;
  items: ShoppingListItem[];
  created_at: string;
  updated_at: string;
}

export interface PriceReport {
  id: string;
  price_id: string;
  user_id: string;
  reason: string;
  status: 'open' | 'reviewed' | 'dismissed';
  created_at: string;
}

export interface AdminAuditLog {
  id: string;
  admin_id: string;
  action: string;
  target_table: string;
  target_id?: string;
  details?: Record<string, unknown>;
  created_at: string;
}

export interface ProductWithBestPrice extends Product {
  category?: Category;
  bestPrice?: PriceEntry;
  bestStore?: Store;
  highestPrice?: number;
  storeCount: number;
  unitPrice?: number;
}
