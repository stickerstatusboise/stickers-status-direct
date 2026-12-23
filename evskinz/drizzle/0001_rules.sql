-- Rules the database enforces on its own, whatever the app code does.

-- 1. Approved template versions are frozen: past orders must always point at the exact shape that was cut.
CREATE FUNCTION evs_lock_template_version() RETURNS trigger AS $$
BEGIN
  IF OLD.status <> 'draft' THEN
    IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Template version is approved and cannot be deleted'; END IF;
    IF NEW.geometry IS DISTINCT FROM OLD.geometry OR NEW.version <> OLD.version OR NEW.template_id <> OLD.template_id
       OR NEW.source_file_id IS DISTINCT FROM OLD.source_file_id OR NEW.status = 'draft' THEN
      RAISE EXCEPTION 'Template version is approved and locked. Create a new version instead.';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER template_versions_lock BEFORE UPDATE OR DELETE ON template_versions FOR EACH ROW EXECUTE FUNCTION evs_lock_template_version();
--> statement-breakpoint

-- 2. Approved proofs are locked: they can't change, and no newer proof can be added for that item.
CREATE FUNCTION evs_lock_approved_proof() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF EXISTS (SELECT 1 FROM proofs WHERE order_item_id = NEW.order_item_id AND status = 'approved') THEN
      RAISE EXCEPTION 'This item already has an approved proof';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.status = 'approved' THEN RAISE EXCEPTION 'Proof v% is approved and locked', OLD.version; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER proofs_lock BEFORE INSERT OR UPDATE ON proofs FOR EACH ROW EXECUTE FUNCTION evs_lock_approved_proof();
--> statement-breakpoint

-- 3. Emails are stored lowercase so sign-in and order lookup match. Money can't go below zero.
ALTER TABLE customers ADD CONSTRAINT customers_email_lowercase CHECK (email = lower(email));
--> statement-breakpoint
ALTER TABLE orders ADD CONSTRAINT orders_refund_range CHECK (refunded_cents >= 0 AND refunded_cents <= total_cents);
--> statement-breakpoint
ALTER TABLE cart_items ADD CONSTRAINT cart_items_qty_range CHECK (qty BETWEEN 1 AND 50);
--> statement-breakpoint
ALTER TABLE reviews ADD CONSTRAINT reviews_rating_range CHECK (rating BETWEEN 1 AND 5);
--> statement-breakpoint

-- 4. Nobody reaches these tables straight from a browser. Row-level security is on with no policies, so Supabase's
--    public API (anon / authenticated keys) sees nothing. The server connects as the owner and checks access in code.
ALTER TABLE addresses ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE ai_credits ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE ai_generations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE bundles ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE cart_items ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE carts ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE checkouts ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE collections ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE design_collections ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE design_requests ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE design_templates ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE design_variants ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE designs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE discount_codes ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE email_log ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE favorites ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE files ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE fitments ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE gallery_items ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE internal_notes ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE locations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE manufacturers ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE materials ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE models ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE order_events ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE product_kits ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE product_photos ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE products ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE proofs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE refunds ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE saved_vehicles ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE shipping_rates ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE studio_designs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE subscribers ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE template_versions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE templates ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE trims ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
