-- La fecha de cada pago de préstamo es el día en que se subió el comprobante, no el día en que un
-- administrador lo aprobó: así la demora en revisar no genera mora.
create or replace function aprobar_pago_prestamo(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  pg pagos_prestamo;
  saldo bigint;
  pagado_el date;
begin
  if not es_admin() then
    return 'Solo los administradores pueden aprobar pagos.';
  end if;

  select * into pg from pagos_prestamo where id = p_id for update;
  if not found then return 'El pago ya no existe.'; end if;
  if pg.estado <> 'pendiente' then return 'Este pago ya fue revisado.'; end if;
  pagado_el := (pg.creado_en at time zone 'America/Bogota')::date;

  select coalesce(sum(case tipo when 'desembolso' then monto when 'abono_capital' then -monto else 0 end), 0)
    into saldo from movimientos_prestamo where prestamo_id = pg.prestamo_id;
  if pg.monto_capital > saldo then
    return 'El abono a capital supera el saldo actual del préstamo.';
  end if;

  if pg.monto_interes > 0 then
    insert into movimientos_prestamo (prestamo_id, tipo, monto, fecha, registrado_por)
    values (pg.prestamo_id, 'interes', pg.monto_interes, pagado_el, auth.uid());
  end if;
  if pg.monto_4x1000 > 0 then
    insert into movimientos_prestamo (prestamo_id, tipo, monto, fecha, registrado_por)
    values (pg.prestamo_id, 'reembolso_4x1000', pg.monto_4x1000, pagado_el, auth.uid());
  end if;
  if pg.monto_mora > 0 then
    insert into movimientos_prestamo (prestamo_id, tipo, monto, fecha, registrado_por)
    values (pg.prestamo_id, 'interes_mora', pg.monto_mora, pagado_el, auth.uid());
  end if;
  if pg.monto_capital > 0 then
    insert into movimientos_prestamo (prestamo_id, tipo, monto, fecha, registrado_por)
    values (pg.prestamo_id, 'abono_capital', pg.monto_capital, pagado_el, auth.uid());
    if pg.monto_capital = saldo then
      update prestamos set estado = 'pagado' where id = pg.prestamo_id;
    end if;
  end if;

  update pagos_prestamo set estado = 'aprobado', revisado_por = auth.uid(), revisado_en = now() where id = p_id;
  return 'ok';
end $$;
