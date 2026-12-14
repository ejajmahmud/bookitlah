-- Atomic booking RPC: prevents double-booking at the database level
CREATE OR REPLACE FUNCTION create_booking(
  p_tenant_id UUID,
  p_resource_id UUID,
  p_customer_id UUID,
  p_customer_phone TEXT,
  p_customer_name TEXT,
  p_start_at TIMESTAMPTZ,
  p_end_at TIMESTAMPTZ,
  p_source TEXT,
  p_total_myr NUMERIC,
  p_deposit_myr NUMERIC DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_booking_id UUID;
BEGIN
  INSERT INTO bookings (
    tenant_id, resource_id, customer_id, customer_phone, customer_name,
    time_range, status, source, total_myr, deposit_myr
  )
  VALUES (
    p_tenant_id, p_resource_id, p_customer_id, p_customer_phone, p_customer_name,
    tstzrange(p_start_at, p_end_at, '[)'), 'pending', p_source, p_total_myr, p_deposit_myr
  )
  RETURNING id INTO v_booking_id;

  RETURN jsonb_build_object('ok', true, 'booking_id', v_booking_id);
EXCEPTION
  WHEN exclusion_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'SLOT_CONFLICT');
END;
$$;
