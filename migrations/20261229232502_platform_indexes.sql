create index follows_username_idx on public.follows (username);
create index notifications_report_idx on public.notifications (report_id);
create index reactions_user_idx on public.reactions (user_id);
create index reports_signature_idx on public.reports (signature) where signature is not null;
create index submissions_user_idx on public.submissions (user_id, created_at desc);
