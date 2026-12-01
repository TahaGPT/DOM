-- F6.3: the phone now counts its own kilometres (garage reading + rides recorded on the phone), so the server no longer
-- adds ride distance to bikes.odometer_km. That column stays what the rider typed in the garage.
drop trigger if exists activities_advance_odometer on public.activities;
drop function if exists public.advance_odometer();
