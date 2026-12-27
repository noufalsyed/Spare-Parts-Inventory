begin;
create table profiles(id uuid primary key references auth.users, username text unique not null, full_name text not null, employee text unique not null, role text not null check(role in ('admin','store')), active boolean default true not null, created timestamptz default now());
create table directory(id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('Site','Brand','Rack')), name text not null check(trim(name)<>''), client text, location text, active boolean default true not null, unique(kind,name));
create table products(id uuid primary key default gen_random_uuid(), part text not null check(trim(part)<>''), item text not null check(trim(item)<>''), brand uuid not null references directory, rack uuid references directory, unit text not null check(unit in ('pcs','kg','m','L')), minimum numeric check(minimum>=0), maximum numeric, reorder numeric, details jsonb, active boolean default true, creator uuid default auth.uid(), created timestamptz default now(), updated timestamptz default now());
create unique index part_key on products(lower(trim(part)));
create table batches(id uuid primary key, actor uuid not null references profiles, action text not null, created timestamptz default now(), site uuid references directory, site_name text, job text, remarks text, filename text);
create table originals(product uuid primary key references products,batch uuid references batches, source jsonb not null);
create table balances(product uuid primary key references products, stock numeric check(stock>=0), d365 numeric, reference date);
create table requests(id uuid primary key default gen_random_uuid(), product uuid references products, qty numeric not null check(qty>0), received numeric default 0 check(received between 0 and qty), cancelled boolean default false, batch uuid references batches, details jsonb);
create table proposals(id uuid primary key default gen_random_uuid(), product uuid references products, batch uuid references batches, kind text, qty numeric, reason text not null check(trim(reason)<>''), original uuid references batches, decision uuid references batches, status text default 'Pending');
create table ledger(id uuid primary key default gen_random_uuid(), batch uuid not null references batches, product uuid not null references products, kind text not null, qty numeric not null, prior numeric, closing numeric not null check(closing>=0), day date not null, request uuid references requests, details jsonb, unique(batch,product));
create index ledger_day on ledger(day,product);
create index ledger_product on ledger(product);
create table reconciliation(id uuid primary key default gen_random_uuid(), batch uuid references batches, product uuid references products, previous numeric, current_qty numeric, physical numeric, day date);
create table settings(id int primary key check(id=1), company text, logo text, heading text, minimum numeric check(minimum>=0));
insert into settings values(1,'Jubail Workshop','','Spare parts inventory',null);
create table periods(month date primary key,locked boolean, reason text);
create table audit(id bigint generated always as identity primary key, created timestamptz default now(),actor uuid default auth.uid(), entity text,before_row jsonb, after_row jsonb);
create function access_role() returns text language sql stable security definer set search_path=public,pg_temp as $$ select role from profiles where id=auth.uid() and active $$;
create function record_change() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
insert into audit(entity,before_row,after_row) values(tg_table_name,to_jsonb(old),to_jsonb(new));
return new;
end $$;
do $$
declare t text;
begin
foreach t in array array['profiles','directory','products','batches','originals','balances','requests','proposals','ledger','reconciliation','settings','periods','audit'] loop
execute format('alter table %I enable row level security',t);
execute format('revoke all on %I from public,anon,authenticated',t);
execute format('grant select on %I to authenticated',t);
execute format('create policy admins on %I for select to authenticated using ((select access_role())=''admin'')',t);
if t<>'audit' then execute format('create trigger changes after insert or update or delete on %I for each row execute function record_change()',t); end if;
if t in ('directory','products','balances','settings') then execute format('create policy staff on %I for select to authenticated using ((select access_role())=''store'')',t); end if;
if exists(select from pg_publication where pubname='supabase_realtime') then execute format('alter publication supabase_realtime add table %I',t);end if;
end loop;
end $$;
create policy self on profiles for select to authenticated using(id=auth.uid());
create policy own on batches for select to authenticated using(actor=auth.uid() and access_role()='store');
create policy own on ledger for select to authenticated using(exists(select from batches where id=batch));
create policy own on proposals for select to authenticated using(exists(select from batches where id=batch));
create function post(token uuid, op text, lines jsonb, info jsonb default '{}') returns uuid
language plpgsql security definer set search_path=public,pg_temp set timezone='Asia/Riyadh' as $$
declare
r text:=access_role(); x jsonb; p uuid; s uuid; b uuid; loc uuid; q numeric; oldq numeric; newq numeric; k text; d date; req uuid; orig uuid; a proposals%rowtype; u text; site_text text; job_text text; remarks_text text; 
begin
if op not in ('Site','Brand','Rack','Settings','Period','Cancel','Approve','Reject','Propose','Product','Migration','Edit','D365','Request','Receive','Issue') then raise exception 'Unknown action';end if;
if r is null or op is null or (r<>'admin' and op not in ('Issue','Propose')) then raise exception 'Access denied';end if;
if coalesce(jsonb_array_length(lines),0) not between 1 and 3000 then raise exception 'Invalid batch'; end if;
-- Serialize workshop writes, including period changes and retries.
perform pg_advisory_xact_lock(82615);
if exists(select from batches where id=token and actor=auth.uid() and action=op) then return token;end if;
-- Site name, job ref / SRN# and remarks are optional free text. Empty or
-- whitespace-only values are stored as null; entered values are stored
-- exactly as typed in site_name/job/remarks. A matching active site-master
-- record is linked in site when one exists, but is never required.
site_text:=case when coalesce(trim(info->>'site'),'')='' then null else info->>'site' end;
job_text:=case when coalesce(trim(info->>'job'),'')='' then null else info->>'job' end;
remarks_text:=case when coalesce(trim(info->>'remarks'),'')='' then null else info->>'remarks' end;
if site_text is not null then
select id into s from directory where kind='Site' and active and lower(trim(name))=lower(trim(site_text)) limit 1;
end if;
insert into batches(id,actor,action,site,site_name,job,remarks,filename) values(token,auth.uid(),op,s,site_text,job_text,remarks_text,info->>'filename');
for x in select value from jsonb_array_elements(lines) loop
d:=current_date; req:=null; orig:=null; k:=op;
if op in ('Site','Brand','Rack') then
insert into directory values(coalesce((x->>'id')::uuid,gen_random_uuid()),op,x->>'name',x->>'client',x->>'location',coalesce((x->>'active')::boolean,true))
on conflict(id) do update set name=excluded.name,client=excluded.client,location=excluded.location,active=excluded.active where directory.kind=op;
continue;
elsif op='Settings' then
update settings set company=x->>'company',logo=x->>'logo',heading=x->>'heading',minimum=nullif(x->>'minimum','')::numeric;continue;
elsif op='Period' then
if x->>'locked'='false' and coalesce(trim(x->>'reason'),'')='' then raise exception 'Reason required';end if;
insert into periods values(((x->>'month')||'-01')::date,(x->>'locked')::boolean,x->>'reason') on conflict(month) do update set locked=excluded.locked,reason=excluded.reason;continue;
elsif op='Cancel' then
update requests set cancelled=true where id=(x->>'id')::uuid and received<qty and not cancelled;
if not found then raise exception 'Request closed';end if;continue;
elsif op in ('Approve','Reject') then
update proposals set decision=token,status=op where id=(x->>'id')::uuid and status='Pending' returning * into a;
if not found then raise exception 'Already processed';end if;
if op='Reject' then continue;end if;
if a.kind='New site' then insert into directory(kind,name) values('Site',a.reason);continue;end if;
p:=a.product;q:=a.qty;k:=a.kind;orig:=a.original;
elsif op='Propose' and x->>'kind'='New site' then
insert into proposals(batch,kind,reason) values(token,'New site',x->>'reason');continue;
else
q:=nullif(x->>'qty','')::numeric;
if op in ('Product','Migration','Edit') then
insert into directory(kind,name) values('Brand',x->>'brand') on conflict do nothing;
select id into b from directory where kind='Brand' and name=x->>'brand' and active;
loc:=null;
if coalesce(x->>'rack','')<>'' then
insert into directory(kind,name) values('Rack',x->>'rack') on conflict do nothing;
select id into strict loc from directory where kind='Rack' and name=x->>'rack' and active;
end if;
if op='Edit' then
update products set part=x->>'part',item=x->>'item',brand=b,rack=loc,details=x-'source',minimum=nullif(x->>'minimum','')::numeric,maximum=nullif(x->>'maximum','')::numeric,reorder=nullif(x->>'reorder','')::numeric,active=(x->>'active')::boolean,updated=now() where id=(x->>'id')::uuid;
if not found then raise exception 'Unknown product';end if;continue;
end if;
insert into products(part,item,brand,rack,unit,minimum,maximum,reorder,details) values(x->>'part',x->>'item',b,loc,coalesce(x->>'unit','pcs'),nullif(x->>'minimum','')::numeric,nullif(x->>'maximum','')::numeric,nullif(x->>'reorder','')::numeric,x-'source') returning id into p;
insert into balances(product) values(p);
if op='Migration' then
insert into originals values(p,token,x->'source');
update balances set d365=nullif(x->>'d365','')::numeric,reference=(x->>'reference')::date where product=p;
end if;
k:='Opening';
else
select id into p from products where lower(trim(part))=lower(trim(x->>'part')) and active;
end if;
end if;
select unit into strict u from products where id=p and active;
select stock into oldq from balances where product=p for update;
if op='D365' then
d:=(x->>'day')::date;
if d is null or q is null or q::text in ('NaN','Infinity','-Infinity') then raise exception 'Date and quantity required';end if;
insert into reconciliation(batch,product,previous,current_qty,physical,day) select token,p,d365,q,stock,d from balances where product=p;
update balances set reference=d,d365=q where product=p;continue;
end if;
if k='Opening' and q is null then continue;end if;
if q is null or q::text in ('NaN','Infinity','-Infinity') or q<0 or (q=0 and k<>'Opening') or (u='pcs' and trunc(q)<>q) then raise exception 'Invalid quantity for %',u;end if;
if op='Request' then insert into requests(product,qty,batch,details) values(p,q,token,x);continue;end if;
if op='Propose' then
if coalesce(x->>'kind','') not in ('Return','Damage','Issued damage','Loss','Increase','Decrease','Reverse issue') then raise exception 'Invalid correction';end if;
orig:=nullif(x->>'original','')::uuid;
if x->>'kind' in ('Return','Issued damage','Reverse issue') and not exists(select from ledger l join batches h on h.id=l.batch where l.batch=orig and l.product=p and l.kind='Issue' and (r='admin' or h.actor=auth.uid())) then raise exception 'Matching issue reference required';end if;
insert into proposals(product,batch,kind,qty,reason,original) values(p,token,x->>'kind',q,x->>'reason',orig);continue;
end if;
if k in ('Return','Issued damage','Reverse issue') and (select sum(qty) from proposals where original=orig and product=p and status='Approve' and kind in ('Return','Issued damage','Reverse issue')) > (select qty from ledger where batch=orig and product=p) then raise exception 'Exceeds original issue';end if;
if k in ('Receive','Opening') then d:=coalesce(nullif(x->>'day','')::date,current_date);end if;
if d>current_date or exists(select from periods where locked and month>=date_trunc('month',d)::date) or exists(select from ledger where product=p and day>d) then raise exception 'Future, locked or out-of-order date';end if;
if k='Receive' then
req:=nullif(x->>'request','')::uuid;
if req is not null then
update requests set received=received+q where id=req and product=p and not cancelled;
if not found then raise exception 'Invalid request';end if;end if;
end if;
if oldq is null and k not in ('Opening','Increase') then raise exception 'Approve initial count first';end if;
newq:=case when k='Opening' then q when k in ('Receive','Return','Increase','Reverse issue') then coalesce(oldq,0)+q when k in ('Issue','Damage','Loss','Decrease') then oldq-q when k='Issued damage' then oldq end;
if newq is null or newq<0 then raise exception 'Invalid movement or insufficient stock';end if;
update balances set stock=newq where product=p;
insert into ledger(batch,product,kind,qty,prior,closing,day,request,details) select token,p,k,q,oldq,newq,d,req,x||jsonb_build_object('part',part,'item',item,'brand',brand,'rack',rack,'unit',unit) from products where id=p;
end loop;
return token;
end $$;
revoke all on function post(uuid,text,jsonb,jsonb) from public,anon;
grant execute on function post(uuid,text,jsonb,jsonb) to authenticated;
commit;
