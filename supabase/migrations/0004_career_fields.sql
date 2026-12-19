-- Research fields each career is open to (field option ids: life_sci, medicine, chemistry, physics,
-- cs_data, env_sci, social, math), or '{any}' when it is open to every discipline. Scoring gives a
-- bonus when the user's field is listed and a penalty when the career is specific to other fields.
alter table careers add column fields text[] not null default '{any}';
