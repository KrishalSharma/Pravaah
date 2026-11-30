-- Earlier prototype builds copied a shared browser-local attempt list into every
-- account that signed in on the same device. Those rows were never safe to keep.
-- Genuine cloud sessions always have conversation messages; the unsafe imports do not.
delete from public.practice_sessions as session
where session.title like 'Imported %'
  and not exists (
    select 1
    from public.practice_messages as message
    where message.session_id = session.id
  );
