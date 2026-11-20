export type ListingCondition = 'new' | 'like-new' | 'used';
export type ListingStatus = 'draft' | 'active' | 'sold' | 'expired' | 'archived';
export type ModerationStatus = 'pending' | 'approved' | 'rejected';
export type OfferStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn' | 'expired';
export type ReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';
export type AdminRole = 'superadmin' | 'admin' | 'moderator';

export interface Category {
  id: string;
  slug: string;
  name: string;
  name_hi: string | null;
  icon: string | null;
  parent_id: string | null;
  created_at: string;
}

export interface Listing {
  id: string;
  user_id: string;
  category_id: string | null;
  title: string;
  description: string;
  price: number;
  is_negotiable: boolean;
  condition: ListingCondition;
  city: string;
  state: string;
  status: ListingStatus;
  image_urls: string[];
  views: number;
  is_featured: boolean;
  featured_until: string | null;
  moderation_status: ModerationStatus;
  moderation_note: string | null;
  rejected_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  name: string;
  avatar_url: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  verified: boolean;
  is_banned: boolean;
  banned_at: string | null;
  banned_reason: string | null;
  created_at: string;
}

export interface Favorite {
  id: string;
  user_id: string;
  listing_id: string;
  created_at: string;
}

export interface Conversation {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  last_message_at: string;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface Offer {
  id: string;
  listing_id: string;
  buyer_id: string;
  amount: number;
  status: OfferStatus;
  created_at: string;
  responded_at: string | null;
}

export interface Report {
  id: string;
  reporter_id: string;
  target_listing_id: string | null;
  target_user_id: string | null;
  reason: string;
  detail: string;
  status: ReportStatus;
  created_at: string;
  resolved_at: string | null;
  resolver_id: string | null;
}

export interface Review {
  id: string;
  reviewer_id: string;
  seller_id: string;
  listing_id: string;
  rating: number;
  body: string;
  created_at: string;
}

export interface Admin {
  id: string;
  role: AdminRole;
  created_at: string;
}

export interface ListingWithCategory extends Listing {
  category?: Pick<Category, 'id' | 'name' | 'slug' | 'name_hi'> | null;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  detail: Record<string, unknown> | null;
  created_at: string;
  actor?: { name: string } | null;
}

export interface AppSetting {
  key: string;
  value: Record<string, unknown>;
  updated_at: string;
  updated_by: string | null;
}

export interface Coupon {
  id: string;
  code: string;
  kind: 'percent' | 'flat';
  value: number;
  max_uses: number;
  uses: number;
  valid_from: string;
  valid_until: string | null;
  active: boolean;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  user_id: string;
  subject: string;
  body: string;
  status: 'open' | 'pending' | 'resolved' | 'closed';
  priority: 'low' | 'normal' | 'high';
  created_at: string;
  resolved_at: string | null;
  resolver_id: string | null;
  user?: { name: string } | null;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  image_url: string | null;
  link_url: string | null;
  position: 'hero' | 'top' | 'mid' | 'footer';
  active: boolean;
  sort_order: number;
  created_at: string;
}
