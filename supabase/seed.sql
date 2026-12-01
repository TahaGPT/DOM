-- Local sample places (F5.1). source = 'seed': never shown as real data, never loaded on the hosted project.
-- Positions are approximate, around Islamabad and the Murree road; names are made up on purpose.
insert into public.pois (category, name, phone, address, opening_hours, location, source, source_id, emergency)
select v.category, v.name, v.phone, v.address, v.hours, extensions.st_setsrid(extensions.st_makepoint(v.lng, v.lat), 4326)::extensions.geography, 'seed', v.sid, v.emergency
from (values
  ('fuel','Sample Petrol Pump F-7',null,'Jinnah Super, F-7','24/7',73.0551,33.7215,'f7-fuel',false),
  ('fuel','Sample Petrol Pump Blue Area',null,'Blue Area','Mo-Su 06:00-23:00',73.0845,33.7090,'blue-fuel',false),
  ('fuel','Sample Petrol Pump Murree Road',null,'Murree Road, Rawalpindi','24/7',73.0795,33.6420,'murree-fuel',false),
  ('fuel','Sample Petrol Pump Barakahu',null,'Barakahu','Mo-Su 07:00-22:00',73.1690,33.7260,'barakahu-fuel',false),
  ('fuel','Sample Petrol Pump Bhara Kahu Bypass',null,'Bypass','22:00-02:00',73.1850,33.7400,'bypass-fuel',false),
  ('ev','Sample EV Charger Centaurus',null,'F-8 Markaz','Mo-Su 09:00-23:00',73.0388,33.7080,'centaurus-ev',false),
  ('ev','Sample EV Charger Giga Mall',null,'DHA Phase 2',null,73.1290,33.5240,'giga-ev',false),
  ('mechanic','Sample Moto Workshop G-9','+923001110001','G-9 Markaz','Mo-Sa 09:00-19:00',73.0310,33.6870,'g9-mech',false),
  ('mechanic','Sample Bike Garage Saddar','+923001110002','Saddar, Rawalpindi','Mo-Sa 10:00-20:00',73.0560,33.5950,'saddar-mech',false),
  ('mechanic','Sample Bike Garage Murree',null,'Murree Mall Road','Mo-Su 09:00-18:00',73.3890,33.9070,'murree-mech',false),
  ('tyre','Sample Puncture Shop I-8','+923001110003','I-8 Markaz','24/7',73.0750,33.6670,'i8-tyre',false),
  ('tyre','Sample Tyre Shop Rawat','+923001110004','GT Road, Rawat','Mo-Su 08:00-22:00',73.1900,33.4930,'rawat-tyre',false),
  ('tyre','Sample Puncture Shop Tret','+923001110005','Tret Chowk',null,73.2380,33.8360,'tret-tyre',false),
  ('hospital','Sample Emergency Hospital Shifa Road','+92519999001','H-8','24/7',73.0640,33.6780,'shifa-hosp',true),
  ('hospital','Sample Clinic Sector F-6','+92519999002','F-6 Markaz','Mo-Sa 09:00-21:00',73.0780,33.7270,'f6-clinic',false),
  ('hospital','Sample Emergency Hospital Murree','+92519999003','Murree','24/7',73.3960,33.9080,'murree-hosp',true),
  ('police','Sample Police Station Margalla','+92519999004','Margalla Road','24/7',73.0540,33.7290,'margalla-police',false)
) as v(category, name, phone, address, hours, lng, lat, sid, emergency)
on conflict (source, source_id) do nothing;
