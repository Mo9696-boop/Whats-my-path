-- Highest education rank (0 master's student … 4 postdoc) for which a career is a sensible target.
-- Technician roles have max_stage 1: a PhD candidate or holder loses points for them (overqualified).
alter table careers add column max_stage int not null default 4 check (max_stage between 0 and 4);
