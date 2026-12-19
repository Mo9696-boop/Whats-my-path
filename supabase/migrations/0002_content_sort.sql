-- Content order is meaningful: career scoring uses a stable sort, so ties keep the seed order,
-- and categories/profile types are displayed in seed order. Persist it explicitly.
alter table careers       add column sort int not null default 0;
alter table categories    add column sort int not null default 0;
alter table profile_types add column sort int not null default 0;
