# Long data tasks

Before a long data task, such as rebuilding the whole game database, rebuilding after a schema change,
importing a new data source, or a review across many builds or reports:

- Tell the player it will take a while and roughly why.
- Suggest they switch the session to a higher effort level first, since the work spans many steps and
  checks. Then continue at the level they choose.
- Refreshing one dataset with `poe2_data_status` or `refresh: true` takes seconds and needs neither.
