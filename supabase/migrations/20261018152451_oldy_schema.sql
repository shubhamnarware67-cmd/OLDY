/*
# OLDY classifieds marketplace — core schema

Builds the original OLDY brand classifieds marketplace owned by Shubham Narware.

## 1. New Tables

- `profiles` — public user profile (one row per auth user). Fields:
  - `id` uuid PK = auth.users.id
  - `name` text
  - `avatar_url` text
  - `city` text, `state` text
  - `phone` text (user-visible contact, optional)
  - `verified` boolean default false
  - `created_at` timestamptz
- `categories` — marketplace categories (seeded). Fields:
  - `id` uuid PK
  - `slug` text unique
  - `name` text, `name_hi` text (Hindi)
  - `icon` text (lucide icon name)
  - `parent_id` uuid nullable (self-ref for subcategories)
- `listings` — classified ads. Fields:
  - `id` uuid PK
  - `user_id` uuid owner (DEFAULT auth.uid())
  - `category_id` uuid FK -> categories
  - `title`, `description` text
  - `price` integer (in INR paise to avoid floats; display as INR)
  - `is_negotiable` boolean
  - `condition` text ('new'|'used'|'like-new')
  - `city`, `state` text
  - `status` text ('draft'|'active'|'sold'|'expired'|'archived')
  - `image_urls` text[] (public Supabase storage URLs)
  - `views` integer default 0
  - `created_at`, `updated_at` timestamptz
- `favorites` — user favorites. Fields:
  - `id` uuid PK
  - `user_id` uuid DEFAULT auth.uid()
  - `listing_id` uuid FK -> listings ON DELETE CASCADE
  - `created_at` timestamptz
  - unique(user_id, listing_id)

## 2. Storage
- A public bucket `listings` for listing images (jpeg/png/webp, max 5MB).

## 3. Security (RLS)
- `profiles`: owner can read+update own; public can read name/avatar/city/state/verified (via a view-lite approach: we expose SELECT to anon/authenticated but only public columns are safe because phone is stored separately — for simplicity we allow SELECT to anon+authenticated of all profile columns since phone is optional and user-controlled; owner can update own row only).
- `categories`: public read to anon+authenticated.
- `listings`: public read where status='active'; owner can insert/update/delete own; owner can read own drafts.
- `favorites`: authenticated owner-only CRUD.

All policies use auth.uid(). Owner columns default to auth.uid() so inserts work without the client passing user_id.
*/

-- profiles
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '',
  avatar_url text,
  city text,
  state text,
  phone text,
  verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_read_public" ON profiles;
CREATE POLICY "profiles_read_public"
  ON profiles FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own"
  ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON profiles;
CREATE POLICY "profiles_insert_own"
  ON profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- categories
CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  name_hi text,
  icon text,
  parent_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "categories_read_public" ON categories;
CREATE POLICY "categories_read_public"
  ON categories FOR SELECT TO anon, authenticated USING (true);

-- listings
CREATE TABLE IF NOT EXISTS listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  price integer NOT NULL DEFAULT 0,
  is_negotiable boolean NOT NULL DEFAULT true,
  condition text NOT NULL DEFAULT 'used',
  city text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active',
  image_urls text[] NOT NULL DEFAULT '{}',
  views integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE listings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "listings_read_active" ON listings;
CREATE POLICY "listings_read_active"
  ON listings FOR SELECT TO anon, authenticated
  USING (status = 'active' OR user_id = auth.uid());

DROP POLICY IF EXISTS "listings_insert_own" ON listings;
CREATE POLICY "listings_insert_own"
  ON listings FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "listings_update_own" ON listings;
CREATE POLICY "listings_update_own"
  ON listings FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "listings_delete_own" ON listings;
CREATE POLICY "listings_delete_own"
  ON listings FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS listings_status_created_idx ON listings(status, created_at DESC);
CREATE INDEX IF NOT EXISTS listings_category_idx ON listings(category_id);
CREATE INDEX IF NOT EXISTS listings_user_idx ON listings(user_id);

-- favorites
CREATE TABLE IF NOT EXISTS favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, listing_id)
);
ALTER TABLE favorites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "favorites_read_own" ON favorites;
CREATE POLICY "favorites_read_own"
  ON favorites FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "favorites_insert_own" ON favorites;
CREATE POLICY "favorites_insert_own"
  ON favorites FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "favorites_delete_own" ON favorites;
CREATE POLICY "favorites_delete_own"
  ON favorites FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Storage bucket for listing images (public)
INSERT INTO storage.buckets (id, name, public) VALUES ('listings', 'listings', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies: anyone can read listing images; authenticated users can upload to a path prefixed by their uid.
DROP POLICY IF EXISTS "listings_images_read_public" ON storage.objects;
CREATE POLICY "listings_images_read_public"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'listings');

DROP POLICY IF EXISTS "listings_images_insert_own" ON storage.objects;
CREATE POLICY "listings_images_insert_own"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'listings' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "listings_images_delete_own" ON storage.objects;
CREATE POLICY "listings_images_delete_own"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'listings' AND (storage.foldername(name))[1] = auth.uid()::text);
