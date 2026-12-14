-- Enable RLS on all tenant-scoped tables
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Helper: check if current user is a member of a given tenant
CREATE OR REPLACE FUNCTION is_tenant_member(tid UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM tenant_members
    WHERE tenant_id = tid AND user_id = auth.uid()
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Tenants: public can view active tenants; members can view/update their own
CREATE POLICY "Public can view active tenants"
  ON tenants FOR SELECT
  USING (status IN ('active', 'trial'));

CREATE POLICY "Owners can update their tenant"
  ON tenants FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM tenant_members
    WHERE tenant_id = tenants.id AND user_id = auth.uid() AND role = 'owner'
  ));

-- Resources: public can view active resources; tenant members can manage
CREATE POLICY "Public can view active resources"
  ON resources FOR SELECT
  USING (is_active = true);

CREATE POLICY "Tenant members can manage resources"
  ON resources FOR ALL
  USING (is_tenant_member(tenant_id));

-- Bookings: customers see their own; tenant members see their tenant's
CREATE POLICY "Customers can view own bookings"
  ON bookings FOR SELECT
  USING (customer_id = auth.uid());

CREATE POLICY "Tenant members can manage tenant bookings"
  ON bookings FOR ALL
  USING (is_tenant_member(tenant_id));

-- POS Orders, Inventory, Audit Logs: strictly tenant members only
CREATE POLICY "Tenant members can manage pos_orders"
  ON pos_orders FOR ALL
  USING (is_tenant_member(tenant_id));

CREATE POLICY "Tenant members can manage inventory"
  ON inventory_items FOR ALL
  USING (is_tenant_member(tenant_id));

CREATE POLICY "Tenant members can view audit_logs"
  ON audit_logs FOR SELECT
  USING (is_tenant_member(tenant_id));
