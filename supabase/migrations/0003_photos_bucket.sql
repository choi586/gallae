-- 사진 저장소(비공개). Supabase에만 storage 스키마가 있으므로 있을 때만 만든다.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict (id) do nothing;
  end if;
end $$;
