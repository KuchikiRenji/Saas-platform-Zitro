-- =====================================================
-- Zitro AI - Initial Database Schema
-- =====================================================
-- This migration creates all tables, enums, functions, and policies
-- for the Zitro AI video editing platform

-- =====================================================
-- 1. CREATE ENUMS
-- =====================================================

-- Job status enum
DO $$ BEGIN
    CREATE TYPE job_status AS ENUM ('pending', 'processing', 'completed', 'failed', 'canceled');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Job type enum
DO $$ BEGIN
    CREATE TYPE job_type AS ENUM (
        'transcription',
        'voice_clone',
        'text_to_speech',
        'script_generation',
        'image_generation',
        'video_export',
        'media_processing',
        'background_removal',
        'vocal_separation'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Media type enum
DO $$ BEGIN
    CREATE TYPE media_type AS ENUM ('video', 'audio', 'image', 'document');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Project type enum
DO $$ BEGIN
    CREATE TYPE project_type AS ENUM (
        'video_ranking',
        'split_screen',
        'story_video',
        'text_story',
        'reddit_video',
        'auto_clip',
        'voice_clone',
        'custom_edit'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Subscription status enum
DO $$ BEGIN
    CREATE TYPE subscription_status AS ENUM (
        'active',
        'canceled',
        'past_due',
        'trialing',
        'paused',
        'incomplete'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Transaction type enum
DO $$ BEGIN
    CREATE TYPE transaction_type AS ENUM ('credit', 'debit', 'reset', 'bonus', 'refund');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Content type enum
DO $$ BEGIN
    CREATE TYPE content_type AS ENUM (
        'transcript',
        'script',
        'voice_audio',
        'generated_image',
        'exported_video',
        'subtitles'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Voice status enum
DO $$ BEGIN
    CREATE TYPE voice_status AS ENUM ('pending', 'processing', 'ready', 'failed');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- =====================================================
-- 2. CREATE TABLES
-- =====================================================

-- Users Profile Table
CREATE TABLE IF NOT EXISTS users_profile (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    avatar_url TEXT,
    display_name TEXT,
    locale TEXT,
    is_admin BOOLEAN DEFAULT false,
    email TEXT,
    full_name TEXT,
    square_customer_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Projects Table
CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type project_type NOT NULL,
    description TEXT,
    data JSONB DEFAULT '{}',
    thumbnail_url TEXT,
    duration_seconds INTEGER,
    is_template BOOLEAN DEFAULT false,
    is_public BOOLEAN DEFAULT false,
    export_count INTEGER DEFAULT 0,
    last_exported_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Processing Jobs Table
CREATE TABLE IF NOT EXISTS processing_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    type job_type NOT NULL,
    status job_status DEFAULT 'pending',
    input_data JSONB DEFAULT '{}',
    output_data JSONB,
    progress INTEGER,
    credits_charged INTEGER,
    error TEXT,
    external_job_id TEXT,
    webhook_url TEXT,
    priority INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Media Files Table
CREATE TABLE IF NOT EXISTS media_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    bucket TEXT NOT NULL,
    path TEXT NOT NULL,
    filename TEXT NOT NULL,
    original_filename TEXT,
    mime_type TEXT NOT NULL,
    media_type media_type NOT NULL,
    size_bytes BIGINT NOT NULL,
    width INTEGER,
    height INTEGER,
    duration_seconds INTEGER,
    is_processed BOOLEAN DEFAULT false,
    metadata JSONB,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Credits Table
CREATE TABLE IF NOT EXISTS user_credits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    balance INTEGER DEFAULT 0,
    lifetime_earned INTEGER DEFAULT 0,
    lifetime_spent INTEGER DEFAULT 0,
    last_reset_at TIMESTAMPTZ,
    next_reset_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Credit Transactions Table
CREATE TABLE IF NOT EXISTS credit_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    type transaction_type NOT NULL,
    amount INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    description TEXT,
    feature TEXT,
    job_id UUID REFERENCES processing_jobs(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Subscription Plans Table
CREATE TABLE IF NOT EXISTS subscription_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    credits_monthly INTEGER NOT NULL,
    storage_limit_gb INTEGER NOT NULL,
    max_video_duration_minutes INTEGER,
    max_export_quality TEXT,
    price_monthly INTEGER,
    stripe_price_id TEXT,
    square_plan_id_monthly TEXT,
    square_plan_id_annual TEXT,
    features JSONB,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Subscriptions Table
CREATE TABLE IF NOT EXISTS user_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES subscription_plans(id),
    status subscription_status DEFAULT 'incomplete',
    stripe_customer_id TEXT,
    stripe_subscription_id TEXT,
    square_customer_id TEXT,
    square_subscription_id TEXT,
    billing_interval TEXT,
    current_period_start TIMESTAMPTZ,
    current_period_end TIMESTAMPTZ,
    cancel_at_period_end BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Generated Content Table
CREATE TABLE IF NOT EXISTS generated_content (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    type content_type NOT NULL,
    title TEXT,
    content TEXT,
    language TEXT,
    media_file_id UUID REFERENCES media_files(id),
    job_id UUID REFERENCES processing_jobs(id),
    metadata JSONB,
    is_favorite BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Voice Profiles Table
CREATE TABLE IF NOT EXISTS voice_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    provider TEXT,
    model_id TEXT,
    status voice_status DEFAULT 'pending',
    sample_file_id UUID REFERENCES media_files(id),
    sample_duration_seconds INTEGER,
    settings JSONB,
    usage_count INTEGER DEFAULT 0,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Purchases Table (for one-time payments)
CREATE TABLE IF NOT EXISTS purchases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    amount_cents INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'CAD',
    square_payment_id TEXT,
    status TEXT NOT NULL,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Credit Packs Table
CREATE TABLE IF NOT EXISTS credit_packs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    credits INTEGER NOT NULL,
    price_cad_cents INTEGER NOT NULL,
    is_active BOOLEAN DEFAULT true,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Purchase Items Table
CREATE TABLE IF NOT EXISTS purchase_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_id UUID NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    item_type TEXT NOT NULL, -- 'credit_pack' or 'digital_product'
    item_ref_id UUID NOT NULL,
    amount_cents INTEGER NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Digital Products Table
CREATE TABLE IF NOT EXISTS digital_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT,
    download_url TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Email Events Table
CREATE TABLE IF NOT EXISTS email_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    purchase_id UUID REFERENCES purchases(id) ON DELETE SET NULL,
    to_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    template_name TEXT,
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'sent', 'failed'
    error_message TEXT,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Analytics Events Table
CREATE TABLE IF NOT EXISTS analytics_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    event_name TEXT NOT NULL,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Stock Media Cache Table
CREATE TABLE IF NOT EXISTS stock_media_cache (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cache_key TEXT NOT NULL UNIQUE,
    provider TEXT NOT NULL, -- 'pexels' or 'unsplash'
    query TEXT NOT NULL,
    orientation TEXT,
    page INTEGER NOT NULL,
    per_page INTEGER NOT NULL,
    payload JSONB NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Cost Rates Table (for admin cost tracking)
CREATE TABLE IF NOT EXISTS cost_rates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_type job_type NOT NULL UNIQUE,
    unit_cost NUMERIC(10, 4) NOT NULL, -- Cost in USD per job
    description TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 3. CREATE INDEXES
-- =====================================================

-- Projects indexes
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_type ON projects(type);
CREATE INDEX IF NOT EXISTS idx_projects_updated_at ON projects(updated_at DESC);

-- Processing jobs indexes
CREATE INDEX IF NOT EXISTS idx_processing_jobs_user_id ON processing_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_processing_jobs_type ON processing_jobs(type);
CREATE INDEX IF NOT EXISTS idx_processing_jobs_status ON processing_jobs(status);
CREATE INDEX IF NOT EXISTS idx_processing_jobs_created_at ON processing_jobs(created_at DESC);

-- Media files indexes
CREATE INDEX IF NOT EXISTS idx_media_files_user_id ON media_files(user_id);
CREATE INDEX IF NOT EXISTS idx_media_files_bucket_path ON media_files(bucket, path);
CREATE INDEX IF NOT EXISTS idx_media_files_expires_at ON media_files(expires_at) WHERE expires_at IS NOT NULL;

-- Credit transactions indexes
CREATE INDEX IF NOT EXISTS idx_credit_transactions_user_id ON credit_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_credit_transactions_created_at ON credit_transactions(created_at DESC);

-- Generated content indexes
CREATE INDEX IF NOT EXISTS idx_generated_content_user_id ON generated_content(user_id);
CREATE INDEX IF NOT EXISTS idx_generated_content_type ON generated_content(type);
CREATE INDEX IF NOT EXISTS idx_generated_content_job_id ON generated_content(job_id);

-- User subscriptions indexes
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user_id ON user_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_status ON user_subscriptions(status);

-- Purchases indexes
CREATE INDEX IF NOT EXISTS idx_purchases_user_id ON purchases(user_id);
CREATE INDEX IF NOT EXISTS idx_purchases_status ON purchases(status);
CREATE INDEX IF NOT EXISTS idx_purchases_square_payment_id ON purchases(square_payment_id);

-- Stock media cache indexes
CREATE INDEX IF NOT EXISTS idx_stock_media_cache_expires_at ON stock_media_cache(expires_at);
CREATE INDEX IF NOT EXISTS idx_stock_media_cache_key ON stock_media_cache(cache_key);

-- Analytics events indexes
CREATE INDEX IF NOT EXISTS idx_analytics_events_user_id ON analytics_events(user_id);
CREATE INDEX IF NOT EXISTS idx_analytics_events_event_name ON analytics_events(event_name);
CREATE INDEX IF NOT EXISTS idx_analytics_events_created_at ON analytics_events(created_at DESC);

-- =====================================================
-- 4. CREATE DATABASE FUNCTIONS
-- =====================================================

-- Function: Add credits to user account
CREATE OR REPLACE FUNCTION add_credits(
    p_user_id UUID,
    p_amount INTEGER,
    p_reason TEXT,
    p_type transaction_type DEFAULT 'credit'
)
RETURNS TABLE(success BOOLEAN, new_balance INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_current_balance INTEGER;
    v_new_balance INTEGER;
BEGIN
    -- Get or create user credits record
    INSERT INTO user_credits (user_id, balance, lifetime_earned)
    VALUES (p_user_id, 0, 0)
    ON CONFLICT (user_id) DO NOTHING;

    -- Get current balance
    SELECT balance, lifetime_earned INTO v_current_balance
    FROM user_credits
    WHERE user_id = p_user_id;

    -- Calculate new balance
    v_new_balance := COALESCE(v_current_balance, 0) + p_amount;

    -- Update user credits
    UPDATE user_credits
    SET 
        balance = v_new_balance,
        lifetime_earned = lifetime_earned + p_amount,
        updated_at = NOW()
    WHERE user_id = p_user_id;

    -- Record transaction
    INSERT INTO credit_transactions (
        user_id,
        type,
        amount,
        balance_after,
        description
    ) VALUES (
        p_user_id,
        p_type,
        p_amount,
        v_new_balance,
        p_reason
    );

    RETURN QUERY SELECT true, v_new_balance;
END;
$$;

-- Function: Consume credits from user account
CREATE OR REPLACE FUNCTION consume_credits(
    p_user_id UUID,
    p_amount INTEGER,
    p_feature TEXT,
    p_description TEXT DEFAULT NULL,
    p_job_id UUID DEFAULT NULL
)
RETURNS TABLE(success BOOLEAN, new_balance INTEGER, error_message TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_current_balance INTEGER;
    v_new_balance INTEGER;
    v_error_message TEXT;
BEGIN
    -- Get current balance
    SELECT balance INTO v_current_balance
    FROM user_credits
    WHERE user_id = p_user_id;

    -- Check if user has enough credits
    IF v_current_balance IS NULL THEN
        -- Create user credits record if it doesn't exist
        INSERT INTO user_credits (user_id, balance)
        VALUES (p_user_id, 0)
        ON CONFLICT (user_id) DO NOTHING;
        v_current_balance := 0;
    END IF;

    IF v_current_balance < p_amount THEN
        v_error_message := 'Insufficient credits. Required: ' || p_amount || ', Available: ' || v_current_balance;
        RETURN QUERY SELECT false, v_current_balance, v_error_message;
        RETURN;
    END IF;

    -- Calculate new balance
    v_new_balance := v_current_balance - p_amount;

    -- Update user credits
    UPDATE user_credits
    SET 
        balance = v_new_balance,
        lifetime_spent = lifetime_spent + p_amount,
        updated_at = NOW()
    WHERE user_id = p_user_id;

    -- Record transaction
    INSERT INTO credit_transactions (
        user_id,
        type,
        amount,
        balance_after,
        description,
        feature,
        job_id
    ) VALUES (
        p_user_id,
        'debit',
        -p_amount,
        v_new_balance,
        COALESCE(p_description, 'Used for ' || p_feature),
        p_feature,
        p_job_id
    );

    RETURN QUERY SELECT true, v_new_balance, NULL::TEXT;
END;
$$;

-- Function: Check storage limit
CREATE OR REPLACE FUNCTION check_storage_limit(p_user_id UUID)
RETURNS TABLE(
    can_upload BOOLEAN,
    limit_bytes BIGINT,
    used_bytes BIGINT,
    used_percentage NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_storage_limit_gb INTEGER;
    v_storage_limit_bytes BIGINT;
    v_used_bytes BIGINT;
    v_used_percentage NUMERIC;
BEGIN
    -- Get user's storage limit from subscription
    SELECT COALESCE(sp.storage_limit_gb, 10) INTO v_storage_limit_gb
    FROM user_subscriptions us
    LEFT JOIN subscription_plans sp ON us.plan_id = sp.id
    WHERE us.user_id = p_user_id AND us.status = 'active'
    LIMIT 1;

    -- Default to 10GB if no subscription
    IF v_storage_limit_gb IS NULL THEN
        v_storage_limit_gb := 10;
    END IF;

    v_storage_limit_bytes := v_storage_limit_gb * 1024 * 1024 * 1024;

    -- Calculate used storage
    SELECT COALESCE(SUM(size_bytes), 0) INTO v_used_bytes
    FROM media_files
    WHERE user_id = p_user_id
    AND (expires_at IS NULL OR expires_at > NOW());

    -- Calculate percentage
    v_used_percentage := (v_used_bytes::NUMERIC / NULLIF(v_storage_limit_bytes, 0)) * 100;

    RETURN QUERY SELECT 
        v_used_bytes < v_storage_limit_bytes,
        v_storage_limit_bytes,
        v_used_bytes,
        v_used_percentage;
END;
$$;

-- Function: Get user stats
CREATE OR REPLACE FUNCTION get_user_stats(p_user_id UUID)
RETURNS TABLE(
    credits_balance INTEGER,
    credits_next_reset TIMESTAMPTZ,
    exports_count INTEGER,
    plan_name TEXT,
    projects_count INTEGER,
    storage_limit_bytes BIGINT,
    storage_used_bytes BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COALESCE(uc.balance, 0)::INTEGER,
        uc.next_reset_at,
        (SELECT COUNT(*)::INTEGER FROM processing_jobs 
         WHERE user_id = p_user_id AND type = 'video_export' AND status = 'completed'),
        COALESCE(sp.name, 'Free')::TEXT,
        (SELECT COUNT(*)::INTEGER FROM projects WHERE user_id = p_user_id),
        (COALESCE(sp.storage_limit_gb, 10) * 1024 * 1024 * 1024)::BIGINT,
        COALESCE((SELECT SUM(size_bytes) FROM media_files 
                  WHERE user_id = p_user_id AND (expires_at IS NULL OR expires_at > NOW())), 0)::BIGINT
    FROM user_credits uc
    LEFT JOIN user_subscriptions us ON us.user_id = p_user_id AND us.status = 'active'
    LEFT JOIN subscription_plans sp ON us.plan_id = sp.id
    WHERE uc.user_id = p_user_id
    LIMIT 1;
END;
$$;

-- Function: Reset monthly credits (for cron job)
CREATE OR REPLACE FUNCTION reset_monthly_credits()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_reset_count INTEGER;
    v_next_reset TIMESTAMPTZ;
BEGIN
    v_next_reset := NOW() + INTERVAL '1 month';

    -- Reset credits for users with active subscriptions
    UPDATE user_credits uc
    SET 
        balance = sp.credits_monthly,
        last_reset_at = NOW(),
        next_reset_at = v_next_reset,
        updated_at = NOW()
    FROM user_subscriptions us
    JOIN subscription_plans sp ON us.plan_id = sp.id
    WHERE us.user_id = uc.user_id
    AND us.status = 'active'
    AND (uc.next_reset_at IS NULL OR uc.next_reset_at <= NOW());

    GET DIAGNOSTICS v_reset_count = ROW_COUNT;

    RETURN v_reset_count;
END;
$$;

-- =====================================================
-- 5. CREATE ROW LEVEL SECURITY (RLS) POLICIES
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE users_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE processing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE generated_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE voice_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_events ENABLE ROW LEVEL SECURITY;

-- Users Profile Policies
CREATE POLICY "Users can view own profile"
    ON users_profile FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
    ON users_profile FOR UPDATE
    USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
    ON users_profile FOR INSERT
    WITH CHECK (auth.uid() = id);

-- Projects Policies
CREATE POLICY "Users can view own projects"
    ON projects FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can view public projects"
    ON projects FOR SELECT
    USING (is_public = true);

CREATE POLICY "Users can create own projects"
    ON projects FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects"
    ON projects FOR UPDATE
    USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own projects"
    ON projects FOR DELETE
    USING (auth.uid() = user_id);

-- Processing Jobs Policies
CREATE POLICY "Users can view own jobs"
    ON processing_jobs FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can create own jobs"
    ON processing_jobs FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own jobs"
    ON processing_jobs FOR UPDATE
    USING (auth.uid() = user_id);

-- Media Files Policies
CREATE POLICY "Users can view own media files"
    ON media_files FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own media files"
    ON media_files FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own media files"
    ON media_files FOR UPDATE
    USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own media files"
    ON media_files FOR DELETE
    USING (auth.uid() = user_id);

-- User Credits Policies
CREATE POLICY "Users can view own credits"
    ON user_credits FOR SELECT
    USING (auth.uid() = user_id);

-- Credit Transactions Policies
CREATE POLICY "Users can view own transactions"
    ON credit_transactions FOR SELECT
    USING (auth.uid() = user_id);

-- User Subscriptions Policies
CREATE POLICY "Users can view own subscriptions"
    ON user_subscriptions FOR SELECT
    USING (auth.uid() = user_id);

-- Generated Content Policies
CREATE POLICY "Users can view own content"
    ON generated_content FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can create own content"
    ON generated_content FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own content"
    ON generated_content FOR UPDATE
    USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own content"
    ON generated_content FOR DELETE
    USING (auth.uid() = user_id);

-- Voice Profiles Policies
CREATE POLICY "Users can view own voice profiles"
    ON voice_profiles FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can create own voice profiles"
    ON voice_profiles FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own voice profiles"
    ON voice_profiles FOR UPDATE
    USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own voice profiles"
    ON voice_profiles FOR DELETE
    USING (auth.uid() = user_id);

-- Purchases Policies
CREATE POLICY "Users can view own purchases"
    ON purchases FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can create own purchases"
    ON purchases FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Purchase Items Policies (users can view items for their purchases)
CREATE POLICY "Users can view own purchase items"
    ON purchase_items FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM purchases
            WHERE purchases.id = purchase_items.purchase_id
            AND purchases.user_id = auth.uid()
        )
    );

-- Email Events Policies
CREATE POLICY "Users can view own email events"
    ON email_events FOR SELECT
    USING (auth.uid() = user_id);

-- Analytics Events Policies
CREATE POLICY "Users can insert own analytics events"
    ON analytics_events FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Subscription Plans (public read)
CREATE POLICY "Anyone can view active subscription plans"
    ON subscription_plans FOR SELECT
    USING (is_active = true);

-- Credit Packs (public read)
CREATE POLICY "Anyone can view active credit packs"
    ON credit_packs FOR SELECT
    USING (is_active = true);

-- =====================================================
-- 6. CREATE STORAGE BUCKETS
-- =====================================================

-- Create exports bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'exports',
    'exports',
    false,
    52428800, -- 50MB
    ARRAY['video/mp4', 'video/webm', 'video/quicktime']
)
ON CONFLICT (id) DO NOTHING;

-- Create media bucket (for user uploads)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES (
    'media',
    'media',
    false,
    524288000 -- 500MB
)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for exports bucket
CREATE POLICY "Users can upload to own exports folder"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'exports' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can view own exports"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'exports' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can delete own exports"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'exports' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );

-- Storage policies for media bucket
CREATE POLICY "Users can upload to own media folder"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'media' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can view own media"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'media' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can update own media"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'media' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can delete own media"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'media' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );

-- =====================================================
-- 7. CREATE TRIGGERS
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at triggers
CREATE TRIGGER update_users_profile_updated_at
    BEFORE UPDATE ON users_profile
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_projects_updated_at
    BEFORE UPDATE ON projects
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_processing_jobs_updated_at
    BEFORE UPDATE ON processing_jobs
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_credits_updated_at
    BEFORE UPDATE ON user_credits
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_subscriptions_updated_at
    BEFORE UPDATE ON user_subscriptions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_voice_profiles_updated_at
    BEFORE UPDATE ON voice_profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- 8. INSERT DEFAULT DATA
-- =====================================================

-- Insert default subscription plans
INSERT INTO subscription_plans (id, name, credits_monthly, storage_limit_gb, max_video_duration_minutes, max_export_quality, price_monthly, is_active)
VALUES 
    (
        gen_random_uuid(),
        'Free',
        100,
        5,
        5,
        '720p',
        0,
        true
    ),
    (
        gen_random_uuid(),
        'Pro',
        1000,
        50,
        30,
        '1080p',
        1999, -- $19.99 in cents
        true
    ),
    (
        gen_random_uuid(),
        'Premium',
        5000,
        200,
        120,
        '4k',
        4999, -- $49.99 in cents
        true
    )
ON CONFLICT DO NOTHING;

-- Insert default credit packs
INSERT INTO credit_packs (id, name, credits, price_cad_cents, is_active, description)
VALUES 
    (
        gen_random_uuid(),
        'Starter Pack',
        500,
        999, -- $9.99 CAD
        true,
        'Perfect for getting started'
    ),
    (
        gen_random_uuid(),
        'Creator Pack',
        2000,
        2999, -- $29.99 CAD
        true,
        'Great for regular creators'
    ),
    (
        gen_random_uuid(),
        'Pro Pack',
        5000,
        6999, -- $69.99 CAD
        true,
        'Best value for power users'
    )
ON CONFLICT DO NOTHING;

-- Insert default cost rates (for admin dashboard)
INSERT INTO cost_rates (job_type, unit_cost, description)
VALUES 
    ('transcription', 0.006, 'OpenAI Whisper API cost per minute'),
    ('text_to_speech', 0.015, 'ElevenLabs/OpenAI TTS cost per 1000 characters'),
    ('script_generation', 0.002, 'OpenAI GPT-4o-mini cost per request'),
    ('image_generation', 0.040, 'OpenAI DALL-E cost per image'),
    ('video_export', 0.000, 'Client-side processing, no server cost'),
    ('voice_clone', 0.100, 'ElevenLabs voice cloning cost'),
    ('background_removal', 0.000, 'Client-side processing'),
    ('vocal_separation', 0.000, 'Client-side processing')
ON CONFLICT (job_type) DO UPDATE SET
    unit_cost = EXCLUDED.unit_cost,
    description = EXCLUDED.description,
    updated_at = NOW();

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================

